# Budgets and quality

The baseline budgets are retained and extended with latency and lazy-chunk budgets. The column "Checked by" names the check of each budget: `verify` runs the size budgets and the render test, and CI jobs of their own the latency test. Exceeding a budget fails CI, with two exceptions: the costs of the model and the home are a warning of the CI job until P14 ([ADR 135](../adr/135-the-budgets-are-the-only-lines-and-cost-tests-report-until-p14.md)), and a budget marked "planned" has no check yet. A budget is the only line: a phase plan sets no limit inside it.

## Budgets

| Item                                                                          | Budget                      | Checked by                                                        |
| ----------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| HTML                                                                          | ≤ 5 KB                      | `check-budget.mjs`                                                |
| Initial JS (gzip)                                                             | ≤ 35 KB                     | `check-budget.mjs`                                                |
| Initial CSS (gzip)                                                            | ≤ 10 KB                     | `check-budget.mjs`                                                |
| Noto Sans JP (kana only)                                                      | ≤ 45 KB                     | `check-budget.mjs`                                                |
| JetBrains Mono                                                                | ≤ 45 KB                     | `check-budget.mjs`                                                |
| Golos Text                                                                    | ≤ 45 KB                     | `check-budget.mjs`                                                |
| Total first load                                                              | ≤ 160 KB                    | `check-budget.mjs`                                                |
| Lazy route chunk (gzip)                                                       | ≤ 25 KB                     | `check-budget.mjs`                                                |
| Content chunk (gzip; never in the first load)                                 | ≤ 40 KB                     | `check-budget.mjs`                                                |
| Kana sound file (never in the first load)                                     | ≤ 10 KB                     | `check-budget.mjs`                                                |
| Keystroke work (handler + style + layout) of recall, p95 at 4× CPU throttling | ≤ 8 ms                      | Playwright latency test                                           |
| Keystroke → next frame of recall, p95 at 4× CPU throttling                    | ≤ 2 frames (33 ms at 60 Hz) | Playwright latency test                                           |
| Keystroke work of recall, worst keystroke, 4× CPU throttling                  | ≤ 25 ms                     | Playwright latency test                                           |
| Keystroke → next frame of recall, worst keystroke, 4×                         | ≤ 50 ms                     | Playwright latency test                                           |
| Component renders per keystroke                                               | 0; ≤ 1 on a finished answer | Vitest render test                                                |
| Lighthouse Performance, mobile profile                                        | ≥ 95, median of 3 runs      | planned (P14): `@lhci/cli` on the production build, in CI         |
| Lighthouse SEO, mobile profile (ADR 130)                                      | ≥ 95, median of 3 runs      | planned (P14): `@lhci/cli` on the production build, in CI         |
| Fold of 40,000 answers (both tracks, statistics on) at 4× CPU throttling      | ≤ 100 ms                    | `e2e/model-cost.spec.ts`, standard runner (ADR 125), report (135) |
| Forecast of the next row at the same slowdown                                 | ≤ 200 ms                    | `e2e/model-cost.spec.ts`, standard runner (ADR 125), report (135) |
| Home: forecast, "since the last session" and words after store is ready, 4×   | ≤ 300 ms                    | `e2e/home-cost.spec.ts`, standard runner (ADR 125), report (135)  |

What each phase measured when it closed is in [the history of the budgets](../history/budgets.md); `pnpm run budget` prints the sizes of the current build.

Latency depends on the machine: the same build measures roughly twice as slow on a slower developer machine, where the worst-keystroke ceilings can fail; the keystroke gate is defined by the CI run (ADR 048, ADR 052). CI runners differ about twofold themselves, by their CPU, so the model's and the home's costs are measured on a standard runner instead: next to a frozen reference workload, whose time on the standard runner is known ([ADR 125](../adr/125-cost-budgets-on-a-reference-runner.md)); their numbers are comparable on any machine.

Sign-in and sync do not count toward the initial budget: the sync client and account screens are lazy-loaded. `check-budget.mjs` proves it for the sync engine: it fails when the chunk of `src/features/sync/index.ts` is missing from the manifest, is the initial chunk, or is a static import of a route chunk (ADR 088). It does the same for the kana details dialog (`src/features/kana-details/ui/kana-details-dialog.tsx`, P8, [ADR 111](../adr/111-progress-and-kana-details.md)): its chunk and its dictionary part are idle-prefetched and never in the first load or a static import of a route. So are the word card (`src/features/word-card/ui/word-card-dialog.tsx`, P12) and the two `mnemonics` parts (P11), and the code of the sentences of a reading (`src/pages/learn/ui/session-sentences.tsx`, P15), which no idle prefetch asks for. The initial chunk keeps only the user's keys, the bootstrap that checks the session and starts the engine, `requestSync`, and the sign-in link and notice (ADR 090).

Nor do the kana sounds: one is loaded when the details of its kana open, and those of a session on idle or when it starts, while the switch of the sound is on. `check-budget.mjs` measures each sound file of the build by its size on the disk, and fails on one over its limit or in the initial chunk, and on a build without any.

`check-budget.mjs` also fails when chunks import each other statically in a cycle ([ADR 129](../adr/129-the-stream-mechanic-in-the-session-runtime.md)).

**`check-budget.mjs` changes**: check HTML; read fonts from `dist` instead of `src`; detect lazy chunks from the Vite manifest instead of a filename substring; report brotli alongside gzip.

## Latency measurement

The Event Timing API is not used: by default it reports only events longer than 16 ms and rounds durations to 8 ms. A test build exposes a probe that records two values per keystroke:

1. **Work:** `performance.now()` on handler entry, and again after all state updates followed by a forced style and layout read (`getBoundingClientRect()` on the romaji buffer of the recall task). The difference is the time the application spends on the keystroke and does not include waiting for a frame.
2. **Next frame:** the time from handler entry to a `MessageChannel` task posted from the next `requestAnimationFrame` callback. It includes the wait for the next frame, which alone ranges from 0 to one frame interval, hence the 2-frame budget.

The latency test plays its sessions twice: with the sound off, and with it on and the player of the page, within the same budgets (P10). The gate also watches the player and the loader of the sounds.

The model's cost has its own test in the same configuration: `model-cost.spec.ts` folds a synthetic log of 40,000 answers and forecasts the next katakana row under 4× throttling, two warm-ups and seven timed runs (P7, ADR 100); it runs in the same gate, which also watches `packages/model/`. The home's cost is `home-cost.spec.ts` (P8): with 40,000 answers and katakana selected, the forecast, "since the last session" and the words the learner can read (`home-words`, P12) must be on `/` within 300 ms of the moment the store is ready (the log read and folded, which `model-cost.spec.ts` bounds), the median of three loads at 4×; the probe build marks that moment (`nekotype:store-ready`).

Both costs hold on the standard runner ([ADR 125](../adr/125-cost-budgets-on-a-reference-runner.md)):

- **The reference.** A reference workload, `e2e/fixtures/reference-fold.js` (the fold of the model at commit 0bdb582, frozen), is timed one of two ways, each with its time at 4× on the standard runner: paired with the folds (66.5 ms) or in a browser context of its own (73.0 ms).
- **The model's cost.** The probe runs the reference before each fold; a cost on the standard runner is the median of each run's ratio to its reference run, × 66.5 ms.
- **The home's cost.** After the loads a browser context of its own times the reference; each median load is scaled by 73.0 ms ÷ the reference's median.
- **Guards.** A speed index (the reference over its nominal) outside 0.5–3 is a breach, and so is a raw median above twice its budget.
- **A report until P14** ([ADR 135](../adr/135-the-budgets-are-the-only-lines-and-cost-tests-report-until-p14.md)). A cost over its budget and a breached guard are a warning of the job (an annotation and a `::warning` workflow command), not a failure; `COSTS_BLOCK` in `e2e/lib/reference.ts` turns them into failures, and P14 sets it.

The Playwright test enables 4× CPU throttling via the Chrome DevTools Protocol and plays two learning sessions of 30 tasks on `/` (ADR 095, 104).

- **The log** is written explicitly: ten kana learned a month ago, so the first tasks are reviews and the rest introductions and learning steps, and, from P9, both rules introduced and a word chunk of 60 words of 8 to 10 of those kana in place of the shipped one, so a long word comes after every 5 kana tasks (the shipped hiragana chunk has six words that long).
- **The samples** are the keys of recall, introduction and word tasks (about 230 in two sessions; the test fails with fewer than 8 words).
- **Two checks:** the p95 of the samples against each budget, and the worst keystroke against a ceiling (work ≤ 25 ms, frame ≤ 50 ms). The ceiling exists because a redraw that happens about once in sixty keys never reaches the p95; it is not loosened to make a run pass (ADR 048).
- **The probe** is excluded from the production build.
- **When it runs.** In CI on a push to `main` and on a manual run, before anything is deployed, and a failure stops the workflow. A pull request runs it only when it changes a file that can move keystroke latency: the input source, the learning session and its screen, the prompts, the loading code, the engine and the test itself (`apps/web/scripts/latency-gate.mjs`, ADR 052, 074, 095).

## Tests

- **`packages/engine`:** line and branch coverage ≥ 95% (`@vitest/coverage-v8`); the golden table from [Input engine rules](engine.md); the baseline property tests; stream tests for prompt boundaries.
- **`apps/web`:** unit tests for logic; render-isolation tests for the hot path; Playwright e2e only for what needs a real browser (focus, composition, layout, the production bundle, WebKit); the rules of the session, the settings and the key classification are unit tests, and a case a unit test already covers is not repeated in e2e (ADR 052). The rules of learning are tested in `packages/model` (grades, the fold with convergence property tests, the planner); `pages/learn` checks with a seeded `Rng` and a fake `Clock` that its sessions respect the parts and never stall.
- **`apps/web` e2e** cover: layout and IME notices and the keys that belong to the browser, on recall; a learning session with recall and recognition; the progress page (the table, the kana details dialog and the word card it opens, the track switch); the sounds of a first session, its switch, a session with tasks by ear by the keyboard and by taps, and `listen` of the kana details by keyboard, with the audio of the page replaced (`e2e/lib/sound.ts`); routes, the redirect from `/stats`, the not-found screen and the lazy chunks; the bar that stays in place between a page that fits the window and one that scrolls, with the scrollbars headless Chromium hides; guest → sign-in (a fake OAuth provider on the real API and a local D1, `wrangler pages dev`, [ADR 091](../adr/091-sync-e2e-server-with-a-fake-oauth-provider.md)); a learning session answered offline → sync; two tabs syncing concurrently; two devices of one account, one of them offline for a while, converging. These four have a Playwright configuration of their own (`playwright.sync.config.ts`).
- **Time in e2e.** A test that plays a learning session owns the clock of its page (`ownClock` in `e2e/lib/clock.ts`) and jumps over the 0.4 s after each answer: in real time a session of 30 tasks takes a test about 25 s, nearly all of it waiting. The clock replaces `performance` and does not hurry the network, so a test that reads the resource timing stays in real time, and so do the latency test and one whole session on Chromium (`back.spec.ts`).
- **`apps/api`:** tests in the Workers runtime on a local D1 (`@cloudflare/vitest-plugin`, [ADR 083](../adr/083-api-package-and-pages-configuration.md)): OAuth callback (mocked), `seq` handling (≤ last, = last + 1, > last + 1), one row per batch and the pull of other devices' rows by page, the settings rule, statements and rows written per sync (counted by a wrapper around the D1 binding), a lost `version` update retried without a second row, the error table, request limits, the migrations, anonymous reports.
- **WebKit scope:** the `webkit-mobile` project runs only the tests tagged `@mobile` (`grep: /@mobile/`): the learning session by tap (a full session, recognition choices included) and the keyboard layout notices on recall. Everything else runs on Chromium. Tag a new test `@mobile` only when it depends on the phone or on the WebKit engine (ADR 053).
- **Device matrix:** Android Chrome with Gboard and iOS Safari, manual pass required for P14 (P7 before [ADR 093](../adr/093-learning-only-words-in-learning.md), P12 before [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md)). The P2 pass was deferred to that phase by the maintainer when P2 was closed (2026-11-06); it includes the open Gboard question of ADR 038 and the checks listed in ADR 051 and ADR 055. From P10 it also covers the kana sound played after a key press.

## CI

- **Contents.** `verify` holds the static checks (types, lint, formatting, the links of the documents), the unit tests with coverage thresholds, the build with its size budgets, and the e2e tests (Chromium, and WebKit in mobile emulation for the tests tagged `@mobile`). Its steps are the scripts of the root `package.json`, and [Verification gates](../architecture/quality-gates.md) says what each checks. The keystroke latency test runs next to it on `main`, by hand and on pull requests that change a file that can move it (ADR 052, 074). Lighthouse CI is planned (P14).
- **Where it runs.** The pre-push hook runs `verify:quick`, which is `verify` without the browser tests; CI is where e2e run (ADR 052). CI runs what a change can reach and does not repeat on `main` a tree that already passed every check in its pull request (ADR 097); a tree that did not pass runs everything. The static checks, the unit tests, the browser tests, the sync tests and the latency test run as parallel jobs, the longest of them split, and the deployment waits for all of them (ADR 098, 144). The e2e run against the production bundle (`vite build` served by `vite preview`), not the development server; the latency test has its own Playwright configuration (ADR 045).
- **Deployment.** CI runs a smoke test (`apps/web/scripts/smoke-deploy.mjs`) against a deployment before it reaches users: every route answers 200 with the application, `/stats` answers 301 to `/progress` (with and without the trailing slash), a missing asset, an unknown path and the retired `/learn` and `/type` answer 404, and the bundle loads. On `main` the build goes to the preview branch `release-candidate` first, and to production only after that smoke test passes; production is then smoke-tested again.
- **Decisions.** A decision that meets a test of [When to write an ADR](../adr/README.md#when-to-write-an-adr) is recorded as an ADR; any other lives beside what it changes ([ADR 133](../adr/133-a-threshold-for-adrs.md)).
