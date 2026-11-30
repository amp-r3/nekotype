# ADR 125: The Cost Budgets of the Model and the Home Hold on a Standard Runner, Measured Against a Frozen Reference Workload

- **Status:** In force. Amends [ADR 100](100-knowledge-model-fsrs-planner-and-answer-log.md), point 10 ("Client cost"), and [ADR 113](113-lazy-home-panels-and-the-home-line.md): how their budgets are measured.
- **Context:** The fold of 40,000 answers must take at most 100 ms at 4× CPU throttling, the forecast at most 200 ms (ADR 100), and the home's forecast and "since the last session" must appear within 300 ms of a ready store (ADR 113). [Quality](../spec/quality.md) defined the machine as the CI runner. A GitHub runner, though, is one of several CPUs, and the gate's numbers depend on which one a job gets.
  - On 2026-11-30 ten runners of four CPUs folded the same log in 51–101 ms; `main` itself failed on an AMD EPYC 7763 ([research note](../research/2026-11-30-cost-gate-runners.md)).
  - P9 PR 6 (#259) failed three times on that CPU, while its own cost is about 8% of the fold.
  - The keystroke budgets were within their lines on every CPU.
- **Decision:**
  1. **A reference workload.** `apps/web/e2e/fixtures/reference-fold.js` is the fold of `@nekotype/model` and its synthetic log of 40,000 answers (54,384 events) at commit 0bdb582, frozen.
     - `apps/web/scripts/build-reference-workload.mjs` builds it from git, not from the working tree; it is never edited by hand.
     - A test adds it to the page, where `window.__nekotypeReference()` folds its own log.
  2. **The standard runner** is the one on which main's fold of that log took 64.0 ms at 4×: the median of the CI runs of 2026-11-25 to 2026-11-28 outside the slow runners, on which the budgets were accepted at the ends of P7 and P8.
     - On ten runners the reference took 0.998 of main's fold, so it takes `REF_NOMINAL_MS` = 63.9 ms there (`apps/web/e2e/lib/reference.ts`).
     - A runner's speed index is its reference time over the nominal: 0.81–1.70 on the ten runners.
  3. **The budgets hold on the standard runner.** A cost there is its time × the nominal ÷ the reference's time on the same runner.
     - `model-cost.spec.ts`: the probe runs the reference right before each fold, two warm-ups and seven timed runs. The fold and the forecast on the standard runner are the medians of the ratios of each run to its reference run, × the nominal: within 100 and 200 ms.
     - `home-cost.spec.ts`: after the three loads a page of its own times the reference at 4×, two warm-ups and five runs. Each block's median load, × the nominal ÷ the reference's median, stays within 300 ms.
     - A test that is not paired with the reference times it in a page of its own. In a page that holds the application with a long log, or two learning sessions, the reference ran 12–70% slower on the same runner, as its garbage collection has more to mark.
  4. **Guards.**
     - A speed index outside 0.5–3 fails the test: the CPU was not throttled, or the machine is not one the gate was calibrated on.
     - No raw median may pass twice its budget: a backstop for a slowdown that the reference shares, such as a browser that got slower at everything.
  5. **The keystroke budgets stay absolute.** `latency.spec.ts` prints the runner's speed index with its result, timed in a page of its own.
     - A frame includes the wait for the next frame, which the CPU does not change.
     - The ceilings of [ADR 048](048-worst-keystroke-latency-gate.md) are not loosened.
  6. **Printed:** every gate prints the raw runs, the reference's runs and the speed index; the model's cost also prints the first fold, before the code is warm, as a page load folds once.
  7. **A change of the reference** (another commit, another log or another bundler) is a new ADR with a nominal measured again on CI.
- **Justification:**
  - Paired with the reference, the fold varies by 2.3% across the ten runners against 22% raw. The forecast and #259's fold follow the reference as closely (3.8% and 2.8%).
  - The reference is the same kind of work as the costs it measures: maps of string keys, small objects, the FSRS formulas. A generic CPU load followed the fold less well (5.6%), with a ratio that depends on the CPU.
  - A frozen fold also keeps the anchor: the budgets mean on the standard runner what they meant when P7 and P8 accepted them, and no run of a pull request moves them.
  - A pair shares its moment, so a runner that slows down for a while slows both.
  - The CI history agreed before the measurement: the fold divided by the forecast of the same page varied three times less than the fold.
- **Rejected alternatives:**
  - _Repeating the measurement, or skipping it on a slow runner:_ a job keeps its runner, so a repeat measures the same CPU. Skipping leaves no gate when the slow CPU is all a day gives, as on 2026-11-29.
  - _A higher absolute budget:_ one that main passes on the slowest CPU would let a fold twice as slow pass on the fastest.
  - _Each pull request against its base, built and measured in the same job:_ it sees the change of one pull request, but has no anchor, so small regressions add up; it also builds twice.
  - _Counting instructions in Node:_ stable, but it is not the browser the budget is about, and hosted runners do not give access to the counters.
- **Consequences:**
  - The gate takes about 2 s longer.
  - A small part of the home's time, the load of its lazy chunk from the local server, does not scale with the CPU, so on a slow runner the home's time on the standard runner is slightly low.
  - #259 measures about 61–66 ms on the standard runner, against 114–144 ms raw on the EPYC 7763.
  - A local run of `pnpm run e2e:latency` now gives the model's and the home's costs on the standard runner, comparable with CI; the keystroke budgets still depend on the machine.
  - [Quality](../spec/quality.md), "Budgets", "Machines" and "Latency measurement", and the architecture notes of the gates and the model describe this.
  - `esbuild` 0.28.2, already in the lockfile, is a development dependency of `apps/web` for the reference's build.
