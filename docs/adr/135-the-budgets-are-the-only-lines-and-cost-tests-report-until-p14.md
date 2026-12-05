# ADR 135: The Budgets Are the Only Lines, and the Cost Tests of the Model and the Home Report Until P14

- **Context:**
  - Besides the budgets of [quality.md](../spec/quality.md), phase plans set lines inside them: the initial JS at 31.0 and then 31.5 KB against a budget of 35 KB ([ADR 121](121-the-sessions-lazy-parts.md), point 4), the session runtime at 20.0 KB and the model chunk at 12.0 KB against 25 KB. A pull request that passed a line stopped and asked, and P9's plan spent several questions and allowances on them.
  - The cost tests of the model and the home (`model-cost.spec.ts`, `home-cost.spec.ts`, [ADR 100](100-knowledge-model-fsrs-planner-and-answer-log.md) point 10, [ADR 113](113-lazy-home-panels-and-the-home-line.md)) block the deployment. Their numbers depend on the CPU a runner gets, so they are scaled against a frozen reference workload ([ADR 125](125-cost-budgets-on-a-reference-runner.md)); P9 PR 6 failed three times on a slow CPU before that. At the end of P9 the fold took 43.9 ms of 100, the forecast 22.8 of 200 and the home 105 of 300 ms.
  - Until the P14 release tag nobody but the maintainer uses production ([ADR 061](061-schema-reset-before-release.md)).
  - On 2026-12-05 the maintainer agreed to cut these gates as part of slimming the process.
- **Decision:**
  1. **The budget is the line.** A phase plan or an ADR sets no size or time limit inside a budget of quality.md. `check-budget.mjs` and the keystroke latency test stay as they are, and so do the structural checks of `check-budget.mjs` (one initial file, the lazy chunks that must stay out of the first load). A pull request reports its budget figures before and after ([phase plans](../guides/phase-plans.md)); a change of a budget itself is a change of quality.md with its reason.
  2. **Until P14 the cost tests report and block nothing.** They run as before, in the latency job, scaled to the standard runner, and print their costs. A cost over its budget, a raw median over twice its budget, or a runner outside the speed range is a warning of the job (an annotation and a GitHub workflow command), not a failure. One constant, `COSTS_BLOCK` in `apps/web/e2e/lib/reference.ts`, decides it.
  3. **P14 makes them gates again:** it sets `COSTS_BLOCK` to `true` and checks the costs among its acceptance items.
  4. The list of paths that runs the latency job on a pull request ([ADR 074](074-latency-gate-on-pull-requests-that-can-move-it.md), [075](075-narrower-latency-gate-paths.md)) does not change.
- **Justification:**
  - A line inside a budget is a second budget that changes each phase. It asks a question the budget already answers, and it made pull requests stop for tenths of a kilobyte with 3.5 KB of room left. The budgets were set for the first load and the keystroke, which is what the learner feels; the room under them is there to be used.
  - The costs are at a half or less of their budgets, and the scaling of ADR 125 still leaves a runner-dependent margin of a few percent. A blocking gate on them costs more in reruns and stopped pull requests than the slowdowns it would catch before release, when no learner but the maintainer is affected. As a report, a regression is still printed on every run that touches the model or the home, and P14 checks it before anyone else uses the app.
  - The reference workload and the standard runner stay, so the report means the same as the gate did and P14 needs no new calibration.
- **Rejected alternatives:**
  - _Removing the cost tests:_ a slowdown of the fold would go unseen until P14, and P14 would have to rebuild them.
  - _Keeping the lines, but only in plans:_ that is what they were; the cost was the stops, not where they were written.
  - _Moving the cost tests out of CI to a manual run:_ nobody would run it, and the latency job already builds the probe build they need.
- **Consequences:**
  - `apps/web/e2e/lib/reference.ts` (`COSTS_BLOCK`, `checkCost`, `checkKnownRunner` in place of `expectKnownRunner`), `model-cost.spec.ts`, `home-cost.spec.ts`.
  - [quality.md](../spec/quality.md) ("Budgets", "Latency measurement"), [phases.md](../spec/phases.md) (P14), [phase plans](../guides/phase-plans.md), [quality gates](../architecture/quality-gates.md).
  - ADR 121 point 4 is superseded; ADR 125 and ADR 113 get a Status line.
- **Status:** In force.
