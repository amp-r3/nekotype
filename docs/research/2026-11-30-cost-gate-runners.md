# The Speed of CI Runners and the Cost Gates

Measured on 2026-11-30 for [ADR 125](../adr/125-cost-budgets-on-a-reference-runner.md). The latency gate failed on P9 PR 6 (#259) three times: the fold of 40,000 answers took 143.5, 114.4 and 115.4 ms at 4× against a budget of 100 ms. The question was how much of that is the pull request and how much the machine.

## The history of the gate

The logs of the 54 latency jobs from 2026-11-22 to 2026-11-30 (every run of `deploy.yml` with the job), grouped by the log the gate folded, which changed with the code:

| Log (events) | Runs | Fold, raw | CV of the fold | CV of fold ÷ forecast | CV of fold ÷ build time |
| ------------ | ---- | --------- | -------------- | --------------------- | ----------------------- |
| P7 (43,746)  | 14   | 47–88 ms  | 21.5%          | 8.5%                  | 11.4%                   |
| P8 (44,086)  | 9    | 45–86 ms  | 19.5%          | 7.5%                  | 16.6%                   |
| P9 (54,384)  | 7    | 50–96 ms  | 19.8%          | 6.4%                  | 12.2%                   |

- On one log the fold varies about twofold from run to run. The runners where `vite build` took 4.2 s or more (2.7–3.6 s on the others) gave the slowest folds: on the log of P9 main's fold took 95.5 ms on one of them, 64.0 ms on the median of the others.
- The fold divided by the forecast, measured in the same page, varies three times less, although the code of both changed within each group. The build time, measured in another process on another load, removes less.
- The slow runners came from several regions (westus, eastus, eastus2, northcentralus) and from the runner image of the fast ones. The logs do not print the CPU.
- `main` had not run the gate since 2026-11-25: a push of a tree verified in its pull request skips it ([ADR 097](../adr/097-ci-scope-and-trees-verified-in-pull-requests.md)).

## The runners of 2026-11-30

**Method.** A branch of `main` at 0bdb582, never merged (`ci/latency-baseline`), ran only the latency job, as five jobs per run, by `workflow_dispatch`: runs 46386984746 and 46387592462, ten runners. Each job printed its CPU and ran the three files of the gate unchanged. Then, in one page at 4×, `zz-calibration.spec.ts` interleaved, for two warm-up rounds and nine timed ones:

- the reference: main's fold and synthetic log, bundled apart from the application (the file that became `e2e/fixtures/reference-fold.js`);
- a generic CPU load (a `Map` of string keys, small objects, `exp` and `**`);
- the fold of PR #259 on its log with words and on the log of P7;
- the probe of the build: main's fold and forecast, as the gate measures them.

| CPU              | Build | Gate: fold | Home   | Reference | Speed index | Fold ÷ reference | On the standard runner: main | PR #259, log with words |
| ---------------- | ----- | ---------- | ------ | --------- | ----------- | ---------------- | ---------------------------- | ----------------------- |
| AMD EPYC 7763    | 4.0 s | 101.1 ms   | 210 ms | 108.5 ms  | 1.70        | 0.997            | 63.7 ms                      | 63.1 ms                 |
| AMD EPYC 9V74    | 3.0 s | 81.4 ms    | 201 ms | 77.8 ms   | 1.22        | 0.987            | 63.0 ms                      | 61.3 ms                 |
| AMD EPYC 9V74    | 2.8 s | 84.3 ms    | 169 ms | 74.0 ms   | 1.16        | 1.007            | 64.3 ms                      | 65.7 ms                 |
| AMD EPYC 9V74    | 2.8 s | 80.0 ms    | 171 ms | 74.7 ms   | 1.17        | 1.018            | 65.0 ms                      | 65.7 ms                 |
| AMD EPYC 9V74    | 2.8 s | 75.7 ms    | 164 ms | 78.3 ms   | 1.23        | 0.990            | 63.2 ms                      | 61.8 ms                 |
| Intel Xeon 6975P | 2.7 s | 66.2 ms    | 161 ms | 66.1 ms   | 1.04        | 0.979            | 62.5 ms                      | 61.4 ms                 |
| AMD EPYC 9V45    | 2.7 s | 53.9 ms    | 142 ms | 55.4 ms   | 0.87        | 1.009            | 64.4 ms                      | 63.3 ms                 |
| AMD EPYC 9V45    | 2.7 s | 51.2 ms    | 127 ms | 53.1 ms   | 0.83        | 1.034            | 66.0 ms                      | 66.0 ms                 |
| AMD EPYC 9V45    | 2.5 s | 52.7 ms    | 117 ms | 51.7 ms   | 0.81        | 0.998            | 63.7 ms                      | 65.2 ms                 |
| AMD EPYC 9V45    | 2.6 s | 61.8 ms    | 171 ms | 57.4 ms   | 0.90        | 1.061            | 67.7 ms                      | 64.9 ms                 |

The columns:

- **Gate: fold** and **Home** come from the gate's own files: the median of `model-cost.spec.ts` and the forecast of `home-cost.spec.ts`.
- **Reference** is the median of the reference's nine runs. The **speed index** is the reference over the nominal of 63.9 ms.
- **Fold ÷ reference** is the median of the nine ratios of main's fold to the reference run before it.
- **On the standard runner** is a ratio × 63.9 ms.

Results:

- **Main fails the gate on the EPYC 7763:** 101.1 ms, and passes on the other nine (51–84 ms). The three failures of #259 had build times of 4.3–4.5 s, those of this machine.
- **The CPU decides the speed.** The runners are four CPUs, and within one CPU the speed index varies by less than 0.1. The raw fold has a CV of 22% (51–101 ms).
- **Paired with the reference, the spread is gone.** Fold ÷ reference has a CV of 2.3% (0.979–1.061, max/min 1.08). The forecast ÷ reference has 3.8%, PR #259's fold ÷ reference 2.8%. The generic load does worse: fold ÷ load 5.6%, max/min 1.18, and its ratio depends on the CPU (0.88 on the EPYC 7763, 0.91 on the Xeon, 0.78–0.80 on the EPYC 9V74).
- **The nominal of this procedure.** The reference takes 0.998 of main's fold (the median of the ten ratios). The standard runner is one on which main's fold of this log took 64.0 ms, the median of the runs of 2026-11-25 to 2026-11-28 outside the slow runners (49.6–79.9 ms, six runs). So the reference takes 63.9 ms there when timed this way. The gates time it in other ways, with nominals of their own (below).
- **PR #259.** On the standard runner, its fold of the log with words is 61–66 ms, about main's on the log of P7. On the log of P7 its fold is 1.085 of main's.
- **The throttling** of 4× slows the reference 4.1–4.8 times; the most on the EPYC 7763.
- **Keystrokes are far from their lines on every CPU:** work p95 2.0–3.1 ms (budget 8), the worst 5.6 ms (ceiling 25), frame p95 15.6–18.2 ms (33.3), the worst 22.1 ms (50).

## The reference bundle

A first build of the reference without `"use strict"` and without the packages' `sideEffects: false` was about a fifth slower than main's fold in a local run (fold ÷ reference 0.77). The bundle that was measured on CI has both, and `build-reference-workload.mjs` builds that bundle; its output differs from the measured one only in how it sets `window.__nekotypeReference`.

## The reference in a busy page

The first run of the gate with the reference (#260, run 46391182723, one runner of speed index 1.26 by the model's cost) timed it in three pages of the same runner:

- in the model's cost page, paired with the folds: 80.2 ms (index 1.26);
- in the home's page after three loads of a log of 40,000 answers: 89.9 ms (1.41);
- in the latency test's page after two learning sessions: 137.7 ms (2.15).

A fold has more to collect where the page holds more live objects. So a test that is not paired with the reference times it in a page of its own, at the same throttling, as the nominal was measured.

## The nominals of the gates' procedures

The reference's time depends on the procedure, so the nominal measured above does not hold for the gates. The gates time the reference two ways:

- **paired:** right before each fold of the model probe, two warm-ups and seven runs;
- **apart:** in a browser context of its own, two warm-ups and five runs.

A branch of #260 (`ci/latency-calibration`, never merged) ran the gate unchanged, with both nominals at 63.9 ms, on ten more runners (runs 46405641967 and 46406103653). The table gives medians:

- **Fold** is main's fold, raw.
- **Paired** is the paired reference; **fold ÷ paired** is the median of the seven ratios.
- **Home** and **Latency** are the reference timed apart in those two tests.

| CPU              | Fold     | Paired   | Fold ÷ paired | Home     | Latency  | Home forecast, raw |
| ---------------- | -------- | -------- | ------------- | -------- | -------- | ------------------ |
| AMD EPYC 9V74    | 105.5 ms | 109.7 ms | 0.959         | 123.7 ms | 114.6 ms | 235 ms             |
| AMD EPYC 9V74    | 73.6 ms  | 79.2 ms  | 0.961         | 85.4 ms  | 85.8 ms  | 177 ms             |
| AMD EPYC 9V74    | 77.6 ms  | 82.5 ms  | 0.964         | 98.1 ms  | 88.5 ms  | 160 ms             |
| AMD EPYC 9V74    | 78.2 ms  | 81.6 ms  | 0.937         | 84.5 ms  | 83.7 ms  | 171 ms             |
| AMD EPYC 9V74    | 77.5 ms  | 79.1 ms  | 0.986         | 90.7 ms  | 89.0 ms  | 169 ms             |
| AMD EPYC 7763    | 115.2 ms | 114.5 ms | 0.997         | 142.9 ms | 124.9 ms | 268 ms             |
| AMD EPYC 7763    | 115.5 ms | 116.8 ms | 1.081         | 119.5 ms | 113.4 ms | 209 ms             |
| AMD EPYC 7763    | 115.8 ms | 109.8 ms | 1.009         | 126.3 ms | 125.7 ms | 252 ms             |
| AMD EPYC 7763    | 105.9 ms | 114.1 ms | 0.931         | 143.8 ms | 120.9 ms | 213 ms             |
| Intel Xeon 6975P | 62.2 ms  | 67.0 ms  | 0.920         | 70.3 ms  | 71.7 ms  | 151 ms             |

Results:

- **Paired.** Fold ÷ paired has a median of 0.962 and a CV of 4.6%, against 21.2% for the raw fold. The nominal is 64.0 ÷ 0.962 = 66.5 ms. The first two runs of #260 gave 0.942 and 0.937.
- **Apart.** 64.0 × the reference ÷ main's fold has a median of 73.0 ms (home 74.6, latency 71.3) and a CV of 7.1%; the nominal is 73.0 ms.
- **The home on the standard runner.** With that nominal the home's forecast is 108–157 ms, a CV of 10.4% against 19.4% raw: three loads of a page are noisier than seven folds, and part of a load is not CPU work.
- **One EPYC 9V74 was as slow as the EPYC 7763** (fold 105.5 ms); the speed index follows the machine, not the CPU's name.
