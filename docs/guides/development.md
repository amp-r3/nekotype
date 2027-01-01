# Development

How to run Nekotype locally, check a change and work with the git hooks. The structure of the code is in [Repository layout](../architecture/layout.md).

## Setup

- **Node.js** 24 or higher.
- **pnpm** 10 or higher: the exact version is pinned in `packageManager`, and `corepack enable` picks it up.

```bash
pnpm install
pnpm run dev   # Vite on http://localhost:5173
```

Root scripts run in every package with `pnpm -r`; one package: `pnpm --filter @nekotype/web run <script>`.

## The API

The learning screen needs nothing else. To work on the API (`/api/*`), run a second server next to the first. Vite proxies `/api` to it, so the browser stays on `http://localhost:5173`:

```bash
pnpm run dev:api   # applies the migrations to a local D1, then `wrangler pages dev` on http://localhost:8788
```

`pnpm run db:migrate:local` applies the migrations on their own; the local database is in `.wrangler/` and is safe to delete. Signing in and sending reports locally need secrets: [Local secrets](deployment.md#local-secrets).

## The checks

What each step checks, and what CI runs for a change, is in [Verification gates](../architecture/quality-gates.md).

```bash
pnpm run verify         # what CI runs on a pull request
pnpm run verify:quick   # the same without e2e (what the pre-push hook runs), in three lanes at once
pnpm run verify:static  # verify:quick without the unit tests
```

One step at a time:

```bash
pnpm run typecheck    # tsc --noEmit
pnpm run lint         # eslint in every package, plus steiger in apps/web
pnpm run format:check # prettier --check .
pnpm run docs:check   # links, indexes and limits of the documents (docs/README.md, "The check")
pnpm test             # vitest run in every package (engine with a coverage threshold)
pnpm run build        # vite production build into apps/web/dist
pnpm run budget       # size budgets from the Vite manifest; prints the current figures
pnpm run e2e          # Playwright on the production bundle
pnpm run e2e:latency  # the keystroke latency test (about 1 min)
```

## Browser tests

The pre-push hook does not run the browser tests: run them yourself when a change touches browser behaviour.

```bash
pnpm --filter @nekotype/web exec playwright install --with-deps chromium webkit    # once: the browsers
pnpm run e2e                        # the Playwright suites against the production bundle, then the sync suite
pnpm run e2e:sync                   # only the sync suite (e2e/sync/): the real API, a local D1 and a fake OAuth provider (ADR 091)
(cd apps/web && pnpm exec playwright test -c playwright.sync.config.ts guest-sign-in)   # one sync file
```

- **WebKit** runs the `@mobile` tests in mobile emulation and needs its system libraries: `--with-deps` asks for `sudo` on Linux. Without them set `E2E_SKIP_WEBKIT=1` to run Chromium only; CI always runs both.
- **The latency test** measures at 4× CPU throttling of the machine it runs on, so a slower or busy machine can fail its ceilings: the CI run is the gate ([Latency measurement](../spec/quality.md#latency-measurement)).

## Git hooks

`pnpm install` runs the `prepare` script, which points Git at the versioned hooks in `.githooks/`.

| Hook         | Runs                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `pre-commit` | No commit to `main`; `prettier --check` and ESLint on staged files                                       |
| `commit-msg` | Conventional Commits subject in English, no AI attribution; `Merge`, `Revert` and `fixup!` subjects pass |
| `pre-push`   | `pnpm run verify:quick`; only `prettier --check` and `docs:check` if the push changes only `.md` files   |

In an emergency, `git commit --no-verify` and `git push --no-verify` skip the hooks.

## Run by hand

These are not part of CI, and their output is committed or shown to a person.

- **Content.** The words, the strokes, the sentences and the sounds the app loads are generated, never edited by hand: [packages/content/README.md](../../packages/content/README.md).
- **Fonts.** `pnpm --filter @nekotype/web run fonts` downloads the pinned sources into `apps/web/scripts/font-src/` (ignored by git), checks their SHA-256 and rewrites `glyphs.txt` and the `woff2` files in `apps/web/src/assets/fonts/` (ADR 034).
- **The design system** is built from the app ([Design workflow](../design/workflow.md#the-build-from-the-app)):

  ```bash
  pnpm run design:build                                        # plays the app, keeps its screens in apps/web/dist-design/project and compares the two (about 1 min)
  pnpm run design:workbench <session> "ScreenLesson: recall"   # puts states of that build on the page of a design session, .workbench/<session>/index.html
  ```
