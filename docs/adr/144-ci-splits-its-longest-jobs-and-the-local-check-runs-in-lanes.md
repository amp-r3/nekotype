# ADR 144: CI Splits Its Longest Jobs, and the Local Check Runs in Three Lanes

- **Context:** On 2027-01-01 the maintainer asked for shorter checks, locally and in CI, at no cost and with no test removed.
  - **CI.** From mid-November to the end of December a full pull request run grew from 163 to 316 s (median), while the browser tests went from 31 to 97 and the unit tests from about 1,200 to 2,600. In the last 40 full runs `deploy` always waited for `e2e-web` (about 240 s). `checks`, `e2e-sync` and `latency` came right behind it at 160–200 s, so a faster `e2e-web` alone would have gained little. [ADR 098](098-parallel-ci-jobs.md) rejected shards because the sync tests were then the longest job.
  - **Local.** `verify:quick`, which the pre-push hook runs, took its seven steps one after another: 83 s on the maintainer's machine, of which ESLint is 26 s and the unit tests 31 s.
- **Decision:**
  1. **`checks` becomes two jobs.** `static` runs `verify:static`: types, lint, formatting, documents, build and size budget. `unit-1` runs the unit tests of `apps/web` and `unit-2` those of every other package: its filter excludes `apps/web` and the root, so a new package is in it.
  2. **`e2e-web` and `latency` run in two parts each,** a shard of Playwright apiece. When they are the longest jobs again, they get a part more.
  3. **The parts are jobs of their own, not a matrix,** and share their steps by a YAML alias. `deploy` needs each by its name. It sees only one result for a matrix, and GitHub has reported that result as a success while a part had failed ([runs](https://github.com/nisavid/pipelines/issues/103), [a re-run of one part](https://github.com/orgs/community/discussions/26822)): production would then get a tree that did not pass.
  4. **The latency tests still measure alone.** Each part has a runner of its own and one worker, and each test times the reference workload on the runner it is on ([ADR 125](125-cost-budgets-on-a-reference-runner.md)).
  5. **`deploy` also stops for a cancelled job.** ADR 098 said so, but the condition named only a failed one, and GitHub cancels a job that runs out of its `timeout-minutes`.
  6. **Locally `verify:quick` runs three lanes at once:** `lint`, `test`, and the other steps one after another (`verify:rest`). pnpm runs the scripts that match a pattern side by side, marks each line of output with its script and stops the others when one fails.
- **Justification:** Runners of a public repository are free, and of the 20 jobs that may run at once a run takes at most 8. The lanes are what 7.8 GB of memory and 16 threads carry: 39 s instead of 83, with about 1.5 GB left. More processes at once were slower, because ESLint with types is bound by memory.
- **Rejected alternatives:**
  - _Running only the tests of the changed files_ (`vitest --changed`): over the last 16 commits a median 64% of the test files of `apps/web` would still run, and [ADR 097](097-ci-scope-and-trees-verified-in-pull-requests.md) rejected filters by package.
  - _The unit tests of several packages at once_ on one runner: they share the cache of Vitest and failed on it (#17), and they compete for the CPU.
  - _Oxlint for the rules with types and TypeScript 7 for `typecheck`:_ `verify:quick` in 21 s, but two linters and two compilers to keep equal. Possible later.
- **Consequences:** `app/ci-scope.test.ts` checks that the jobs are the steps of `verify`, that no part of a split job is left out, and that `deploy` needs every other job. [Budgets and quality](../spec/quality.md#ci), [Verification gates](../architecture/quality-gates.md#what-ci-runs).
- **Status:** In force. Amends [ADR 098](098-parallel-ci-jobs.md): `checks` is three jobs, `e2e-web` and `latency` are two each, and a cancelled job stops the deployment.
