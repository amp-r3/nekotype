# AGENTS.md

Rules for AI coding agents in this repository; `CLAUDE.md` is a symlink to this file. It holds only what the code and the tools do not show: what ESLint, Steiger, TypeScript, the tests or `pnpm run budget` already enforce is not repeated here. `docs:check` rejects it over 100 lines (ADR 105); details go into `docs/`.

## Project

Nekotype is a keyboard-first web app for learning Japanese from zero, starting with kana; production is <https://nekotype.pages.dev>.
The spec in `docs/spec/` wins over every other document. Start at `docs/README.md`: it maps each question to the file that answers it.

## Commands

Root scripts run in every package; one package: `pnpm --filter @nekotype/web run <script>`. All scripts are in `docs/guides/development.md`; the ones with a catch:

```bash
pnpm run dev:api      # API on :8788 with a local D1; `pnpm run dev` (Vite) proxies /api to it
pnpm run format       # Prettier --write; pre-commit rejects unformatted staged files
pnpm run docs:check   # links, indexes, paths, size limits, facts of the spec (docs/README.md, "The check")
pnpm run e2e          # not in pre-push: run it when a change touches the browser (focus, IME, layout)
pnpm run e2e:latency  # about 1 min; CI is the gate: a slower machine can fail the ceilings locally
```

One unit test file: `cd <package> && pnpm exec vitest run src/path/file.test.ts`. One e2e file: `cd apps/web && pnpm exec playwright test e2e/<file>.spec.ts --project=chromium`.

## Git workflow

- Never commit or push to main: every push to it deploys to production.
- Never merge a PR: only the maintainer merges after review, because merging deploys to production.
- Work in the current branch. If it is `main` or its PR is already merged, create a branch from `origin/main`, one per logical change (`pN-...`, `fix/...`, `docs/...`).
- Conventional Commits in English (`feat(scope): ...`), without AI attribution in commits or PR descriptions. The `commit-msg` hook checks commits only, so PR descriptions are up to you.
- Hooks in `.githooks/` run checks automatically (`pre-commit`, `commit-msg`, `pre-push` with `pnpm run verify:quick`). Do not run `verify:quick` by hand or bypass hooks with `--no-verify`; if a hook fails, fix the cause.
- Before pushing a risky change (`packages/engine`, `packages/model`, the sync, the IndexedDB or D1 schema, CI, hooks, budgets), run one review round in a fresh context: `/code-review`, or a subagent that gets the diff and `REVIEW.md`. The session that wrote the code does not review it: it repeats its own assumptions. Fix the Important findings, then push.
- When the task is done, commit, push and open a PR without asking (a risky change: after its fresh review). The description fills in `.github/pull_request_template.md` (`gh pr create --body` does not insert it): what changed, why, anything touched outside the task's scope, the documents and what to check on the preview URL.

## Advisor

When an `advisor` tool is available, it helps to plan and to get unstuck; it does not review the result (ADR 105, ADR 136):

- Call it before the first edit of a complex task: several packages, a changed contract or schema, or several architectures with no obvious choice. Not on small or routine edits.
- Call it when an error repeats or before you change the approach.
- If its advice contradicts what you saw in the code or the test output, do not switch silently: describe the conflict and ask it again; if that does not settle it, ask the maintainer.

## Code

- When a lint, type or budget check fails, fix the cause instead of loosening its config: the strictness is deliberate. Narrow `unknown` with the type guards of `@nekotype/shared/runtime`; merge a slice with a single consumer into that consumer (ADR 015).
- Export store state as `ReadonlySignal` and change it through exported actions (ADR 020): the type test covers only the stores it lists.
- Inject time, timers and randomness (`Clock`, `Scheduler`, `Rng`), so that tests are deterministic; lint checks this only in `packages/model`.
- Take user-visible strings, `aria-label` included, from `shared/i18n` in `.ts` files too: lint sees only `.tsx`. Kana row names are romaji in every language (ADR 044).
- The accepted-input table in `docs/spec/engine.md` is normative: change it and its golden tests together, because nothing compares them.
- The kana table format (`ime[]` + `learner[]` spellings per entry) is shared by the engine, the content build and the font subset: a change to it touches all three.
- Add a runtime dependency only for a clear need: it counts against the JS budget.

## Hot path

A keystroke of a recall task renders no component (at most one when it finishes the answer) and writes nothing to IndexedDB, so that typing stays instant: update the DOM through signals as text nodes, `useSignalEffect` and refs (`docs/spec/frontend.md`).

## Testing

- Write an e2e test only for what needs a real browser (focus, IME, layout, the production bundle): they are slow, and a unit test covers the rest. A test that plays a session calls `ownClock` (`e2e/lib/clock.ts`).
- Before adding a test, break the behaviour on purpose: if a test already fails, add none. Test a rule once, at its lowest layer; the screen tests only what it adds. Write no test for a constant, a removed feature, or what types, lint or `docs:check` already report.
- A test that something does not happen first waits for the moment by which it would have happened.
- Fix the code, not the test, unless the spec has changed the behaviour the test encodes; then cite the spec item in the commit message.

## Data and deployment

- Never hand-edit generated files: the next build or export overwrites the edit. They are `apps/web/src/entities/prompt/content/` and `packages/content/audit-*.md` (the content pipeline), and `apps/web/e2e/fixtures/reference-fold.js` (its script).
- Keep the production origin (ADR 025): the users' local data is bound to it (A6).
- Until the P14 release tag only the maintainer uses production (ADR 061): a change to an IndexedDB store or to the format of its records raises `SCHEMA_VERSION`, which resets the local data, and no migration is written. A test notices changed stores, not a changed record format. From P14 every schema change needs a migration and a test (`docs/spec/storage-sync.md`).
- Do not persist the raw keystroke log: an event holds the outcome and the time, never the keys (`docs/spec/metrics.md`).
- Free tiers only (Pages Functions, D1): check the limits in `docs/spec/backend.md` before adding server work.
- Tatoeba sentences keep per-sentence author credit: their licence requires it (A19).
- List a new brand file or font in `NOTICE.md`: its licence differs from that of the code (ADR 064).

## Decisions and docs

- Write an ADR only for a decision that meets the threshold in `docs/adr/README.md` (ADR 133); in doubt, no ADR. Any other decision lives beside what it changes: a rule in the spec with its reason, alternatives and figures in the PR. Old ADRs are not rewritten: they get a Status line.
- When behaviour defined in `docs/spec/` changes, update the spec in the same PR. `README.md` and `docs/architecture/` describe the code on `main`: update them in the PR that changes that code (ADR 138).
- In maintained documents, link a figure that a script computes instead of copying it, and write what does not exist yet as "planned (Pn)". Size limits and the classes of documents: `docs/README.md`, "Conventions".
- Design (`docs/design/workflow.md`): the app is the source, and the design system is built from it. A small change (no new screen, no choice between variants) goes straight into the code and is reviewed on the preview; a new screen is drawn in a workbench artifact first. A new state is added to `apps/web/design/screens.spec.ts` in the same PR. The design texts hold only what the app does not show.

## Communication

- The maintainer writes in Russian: reply in Russian. Code, comments, documentation and commit messages are in English.
- If a requirement is ambiguous or contradicts the spec, ask before implementing.
