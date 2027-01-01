# Verification gates

Part of the [architecture description](README.md) of the current code.

Every commit and pull request must satisfy `pnpm run verify`, which CI also runs. The root script runs each step in every package that defines it (`pnpm -r --if-present`):

1. **`pnpm run typecheck` (`tsc --noEmit`)**: Maximum strictness TypeScript checks. Zero `any`, zero `as T`, zero `!`.
2. **`pnpm run lint`**: ESLint AST inspection in every package; in `apps/web` also Steiger FSD architectural boundaries and the import restrictions of the [workspace](layout.md).
3. **`pnpm run format:check` (`prettier --check .`)**: Formatting of the whole repository.
4. **`pnpm run docs:check` (`scripts/check-docs.mjs`)**: The tests of the check (`node --test`), then the documents: links, the indexes, the paths they name, the limits of their class, and the constants, budgets and D1 schema of the spec against the code. What fails: [The check](../README.md#the-check).
5. **`pnpm run test` (`vitest run`)**: Unit, integration, property and render-isolation tests. `packages/engine` runs with a v8 coverage threshold of 95% for statements, branches, functions and lines (the spec target; the package measures 100%).
6. **`pnpm run build` (`vite build`)**: Production client bundle into `apps/web/dist`, with the Vite manifest. Everything the entry loads statically is one chunk (Rolldown `codeSplitting` group with the `$initial` tag); the app's own modules are declared side-effect free in `apps/web/package.json`, so a barrel does not pull lazy-only modules into it; there is no `modulepreload` polyfill (ADR 067).
7. **`pnpm run budget` (`node scripts/check-budget.mjs`)**: Reads the manifest and enforces the size budgets (gzip unless stated; brotli is reported next to it). The limits are in [Budgets and quality](../spec/quality.md#budgets), the figures at the end of each phase in [the history](../history/budgets.md); the command prints the current ones. What it measures and what else fails it:
   - **Initial JS** is the entry and its static imports; **fonts** are `woff2`, read from `dist`, each file on its own; the **total first load** includes the SVG of the initial chunk, the logo.
   - **A content chunk** (the generated JSON in `entities/prompt/content/`: words, strokes, origin kanji) fails the check in the initial chunk or as a static import of a route chunk.
   - **A lazy part** fails it when its chunk is missing from the manifest, is in the initial chunk or is a static import of a route chunk: `src/features/sync/index.ts`, `src/features/kana-details/ui/kana-details-dialog.tsx`, `src/features/word-card/ui/word-card-dialog.tsx` (P12 PR 4), the `mnemonics` dictionary parts, the model and the session plan (`session-plan`, P9 PR 15). The session plan also fails as a static import of the model: the home would load it.
   - **The initial JS** fails it when it is more than one file, when a lazily imported module is folded into it, or when it lacks the Preact integration of `@preact/signals` (ADR 067).
   - **The latency probe** fails it when `dist` contains it.
8. **`pnpm run e2e`** runs two Playwright configurations, one after the other:
   - `playwright test`: Chromium and WebKit (iPhone 13 emulation) against the production bundle (`vite build` into `dist-e2e`, served by `vite preview` on a port of its own, 5273; ADR 045);
   - the sync tests (`playwright.sync.config.ts`, `e2e/sync/`): Chromium against `wrangler pages dev` with the real API, a local D1 and a fake OAuth provider, on port 5274 (ADR 091).

`pnpm run verify:quick` is steps 1–7 in three lanes at once ([ADR 144](../adr/144-ci-splits-its-longest-jobs-and-the-local-check-runs-in-lanes.md)): `lint`, `test`, and the other five one after another (`verify:rest`). pnpm marks each line of output with its lane, and a step that fails stops the other lanes. `pnpm run verify:static` is the same without the unit tests.

`apps/api` takes part in every step that applies to it: its tests run in the Workers runtime on a local D1 (`@cloudflare/vitest-plugin`, [ADR 083](../adr/083-api-package-and-pages-configuration.md)), so `pnpm test` needs no network and no Cloudflare account. In CI, the migrations are applied to the preview database before a preview deployment and to production before the production deployment, and the smoke test requests `/api/unknown` and `/api/me` on every deployment, and `/api/auth/google`: a redirect to Google on production (`--production`), a `404` on a preview.

## The latency test and the cost tests

`pnpm run e2e:latency` (`playwright.latency.config.ts`) is not part of `verify`: it runs in two CI jobs of its own ([when it runs](../spec/quality.md#latency-measurement)). It takes a probe build (`pnpm run build:probe`, `vite preview`) with 4× CPU throttling.

- **Keystrokes.** Over two learning sessions of recall, of words of 8 to 10 kana and of a fluency run each, it checks the p95 budgets and a ceiling on the worst keystroke (ADR 043, 048, 095). The test puts its own words in place of the shipped chunk (`e2e/lib/words.ts`, P9 PRs 17 and 20).
- **The model:** `model-cost.spec.ts` times the fold and the forecast.
- **The home:** `home-cost.spec.ts` (P8), with 40,000 answers and katakana selected, times the forecast, "since the last session" and the words the learner can read, the median of three loads.
- **The standard runner.** Both costs are scaled to it: the page also times `e2e/fixtures/reference-fold.js`, a frozen fold built by `scripts/build-reference-workload.mjs`, and `e2e/lib/reference.ts` scales the costs by it ([ADR 125](../adr/125-cost-budgets-on-a-reference-runner.md)).
- **A report until P14.** The two cost tests fail on nothing: a cost over its budget is a warning of the job (`COSTS_BLOCK`, [ADR 135](../adr/135-the-budgets-are-the-only-lines-and-cost-tests-report-until-p14.md)).

## What CI runs

CI does not run the same steps for every change ([ADR 097](../adr/097-ci-scope-and-trees-verified-in-pull-requests.md)).

- **The scope of a change.** A `scope` job (`apps/web/scripts/ci-scope.mjs`) reads the changed files: Markdown files only need `format:check` and `docs:check`; a change to `apps/api` alone skips the Chromium and WebKit tests; `apps/bench` and `packages/content` skip every browser test; any other path runs everything.
- **A tree verified once.** A pull request run that passes uploads the artifact `verified-<git tree hash>`. A push to `main` whose tree has that artifact (from a run of this repository, not expired) builds, deploys and smoke-tests without repeating the tests and the latency test. A push to `main` with any other tree runs everything, and `workflow_dispatch` too.
- **Markdown on `main`.** A push to `main` of Markdown files only starts no run at all (`paths-ignore: ['**.md']`, the same rule as `docsOnly`): it would deploy nothing, and as the newer run of the `pages-<ref>` concurrency group it would cancel the deployment of the push before it.
- **The jobs.** The steps in `deploy.yml` are the steps of `verify`, and `app/ci-scope.test.ts` keeps them equal to the scripts. They run as parallel jobs ([ADR 098](../adr/098-parallel-ci-jobs.md), [144](../adr/144-ci-splits-its-longest-jobs-and-the-local-check-runs-in-lanes.md)):
  - `static` (`verify:static`), `unit-1` (the unit tests of `apps/web`) and `unit-2` (those of the other packages), on the plain runner;
  - `e2e-web-1` and `-2` (a shard each), `e2e-sync`, `latency-1` and `-2` (a shard each), in the Playwright image, each building the bundle it tests;
  - `deploy`, which needs each of them by name and deploys when none failed or was cancelled. Anywhere but on `main` it also starts when one did, and its first step fails: `main` requires this job alone, and GitHub counts a skipped one as passed ([ADR 145](../adr/145-the-checks-have-a-time-budget-and-a-red-one-blocks-the-merge.md)).
- **The time of a run.** `scope` records when it starts, and the last step of `deploy` in a pull request warns when the run is over [its budget](../spec/quality.md#budgets). A second attempt is not measured.
- **The time of a browser test.** Each configuration sets [the limit of a test](../spec/quality.md#tests). `app/e2e-time.test.ts` reads the files of `e2e/` and compares the fixed waits (`waitForTimeout`, timers, a `delay` between keys) and the raised limits with its list of reasons.

Git hooks run the same checks earlier (`pre-commit`: no commit to `main`, Prettier and ESLint on staged files; `commit-msg`: the form of the message; `pre-push`: `verify:quick`, which is `verify` without the browser tests).

## End-to-end tests (`e2e/`)

- `@playwright/test` is a `devDependency` of `apps/web`, invoked via `pnpm run e2e` and run as the last step of `pnpm run verify`, locally and in CI (Chromium, and WebKit in mobile emulation; CI takes the browsers from the Playwright image, ADR 054).
- The tests in `apps/web/e2e/` cover browser-native behaviour: the input source on recall (layout and IME notices, keys that belong to the browser), a learning session by keyboard and by tap (`learn-session.spec.ts`), a word and its error over a phone's keyboard (`learn-words.spec.ts`), a fluency run (`fluency.spec.ts`), the placement test from the first visit (`placement.spec.ts`), a reading session that leaves the log as it was (`reading.spec.ts`), the word card from the summary and from the kana details, the home and `/progress`, `listen` of the kana details (`sound.spec.ts`), the tasks by ear (`listening.spec.ts`), routes and the lazy chunks, and the sync flows (`e2e/sync/`, the report dialog among them).
