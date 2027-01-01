# ADR 145: The Checks Have a Time Budget, and a Red One Blocks the Merge

- **Context:** On 2027-01-01 the maintainer asked that the time of the checks stop growing. In the six weeks before, a full run of a pull request had grown by about 25 s a week, mostly by browser tests that played sessions in real time, and nothing said so until it had doubled ([ADR 144](144-ci-splits-its-longest-jobs-and-the-local-check-runs-in-lanes.md)). On the way a second fault was found: the ruleset of `main` requires `deploy` alone, `deploy` was skipped when a check before it failed, and [GitHub counts a skipped job as passed](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks). A pull request with failed tests could be merged. `main` runs the checks of such a tree again before it deploys ([ADR 097](097-ci-scope-and-trees-verified-in-pull-requests.md)), so the harm was a red `main` that holds back every later deployment, or a tree deployed because an unstable test passed the second time.
- **Decision:**
  1. **A browser test has 15 s, a sync test 20 s.** A whole session in real time does not fit.
  2. **A wait for a fixed time and a raised limit in a browser test stand in a list with their reason** (`ALLOWED` in `app/e2e-time.test.ts`). A call outside the list fails the unit tests, and so does an entry whose call is gone.
  3. **The checks of a pull request have 240 s,** from the start of `scope` to the end of `deploy`. Over it the run gets a warning, not a failure. `docs:check` keeps the number of the spec and of `deploy.yml` equal.
  4. **Anywhere but on `main`, `deploy` also starts when a check failed or was cancelled, and its first step fails.** Not in pull requests alone: a manual run on the branch of one reports on the same commit. On `main` the condition is what it was.
- **Justification:**
  - **15 and 20 s.** The longest browser test takes 7.2 s in CI, and in ten runs 99% of the times were within 1.56 of the median of their test: 11.2 s. A session in real time takes 20.8–27.3 s. The longest sync test took 10.2–14.9 s in eight runs, by the runner it got, and its session in real time takes 26.8 s.
  - **240 s.** A run takes 142–160 s by this measure and the runners of GitHub differ by about 12%, so growth at the old pace is reported after three or four weeks and noise is not.
  - **A warning.** The time of a run depends on the runner and its queue, which the author of a change cannot fix.
  - **The required check.** The ruleset stays as it is, and a job added or split later is covered, because `deploy` needs every job by its name.
- **Rejected alternatives:**
  - _A limit of 20 s_ is almost the shortest session in real time; _12 s_ leaves nothing for a slow runner.
  - _A budget of 200 s_ would warn in a week and a half; _300 s_ is close to the 316 s that started ADR 144.
  - _An ESLint rule_ against the waits: ESLint does not read `apps/web/e2e`, and it would not notice an exception nobody needs any more.
  - _The times of the GitHub API, or a comment in the pull request:_ both need more permissions in `deploy`, the job that holds the deployment token.
  - _A separate job `gate`, or every job required by its name:_ both change the ruleset by hand, and the second at every split of a job.
- **Consequences:** `app/ci-scope.test.ts` compares the whole condition of `deploy` and its first step. Half a session in real time still fits in 15 s: the rule to own the clock is in `AGENTS.md`. [Budgets and quality](../spec/quality.md#budgets), [Verification gates](../architecture/quality-gates.md#what-ci-runs).
- **Status:** In force. Amends [ADR 098](098-parallel-ci-jobs.md) and [ADR 144](144-ci-splits-its-longest-jobs-and-the-local-check-runs-in-lanes.md): anywhere but on `main` `deploy` starts, and fails, when a check did not pass.
