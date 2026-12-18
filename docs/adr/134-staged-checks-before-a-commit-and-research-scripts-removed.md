# ADR 134: Pre-commit Checks the Staged Files Only, and a Research Script Leaves the Simulator Once Its Decision Is Taken

- **Context:**
  - Since [ADR 023](023-local-git-hooks-complement-ci.md) `pre-commit` runs typecheck, lint and the unit tests of the whole workspace on every commit that stages a file other than Markdown. On 2026-12-04 that took about 2.3 minutes (typecheck 20 s, lint 44 s, tests 73 s). `pre-push` runs all of it again in `verify:quick`, with coverage, the build and the budgets, and CI runs it a third time. An agent commits several times per pull request, so most of the wait was the same checks on the same tree.
  - `packages/sim` held, next to the harness and the production policy, the scripts and candidate policies of the P7 and P9 research: the rule before P7, the FSRS-6 and FSRS-7 planners, the answer-time rules, the two-device merge and a table script for each note. That was about 4,800 of its 7,250 lines, tests included. Every decision they served was taken (ADR 100, 115–118, 127), but each commit still typechecked, linted and tested them, and a change to the model's API had to update them.
  - On 2026-12-04 the maintainer asked for both to be cut.
- **Decision:**
  1. **`pre-commit` checks the staged files only:** the line limit of `AGENTS.md`, Prettier, and ESLint on the staged code files of `apps/*` and `packages/*` under each package's config. Typecheck, the whole lint (Steiger included), the unit tests, the build and the budgets run once per push in `pre-push` (`verify:quick`, unchanged) and in CI.
  2. **A research script lives until its decision is taken.** The pull request that records the decision, or the next one, removes the scripts and policies that only the research used. The note names the commit its numbers come from. What stays in `packages/sim` is what a later change of the model runs: the reference learner, the harness, the production policy and the acceptance run (`p9`).
  3. This time, the research code of P7 and P9 goes. It is in the tree at `b016eb5` ([packages/sim/README.md](../../packages/sim/README.md)). A model constant is changed with a run of `p9`, which prints the lines of P7 next to those of P9, in place of `p7`.
- **Justification:**
  - A failure in another file comes from a change of types or of a shared rule. Typecheck and the tests in `pre-push` catch it before the code leaves the machine, so moving them out of `pre-commit` loses no protection: it only stops running the same checks before every commit. ESLint on the staged files keeps the most common failure, a lint error in the code just written, in the commit that made it.
  - `pre-push` stays as it is: the build and the budgets take about 3 s, and the whole lint is needed there because a changed type can break a rule in a file nobody staged.
  - A research script answers a question once. After that it is code to maintain with no reader. Git keeps it whole at a named commit, which is all that reproducing a note needs.
  - The output of `p9` (`SEEDS=3 DAYS=10 SLOW_SEEDS=2`) is byte-for-byte the same before and after the removal.
- **Rejected alternatives:**
  - _Typecheck in `pre-commit`, tests in `pre-push`._ Typecheck covers the whole workspace (20 s) and runs again in `pre-push` anyway.
  - _`lint-staged` or `husky`._ A new dependency for what a few lines of the hook already do.
  - _Lighter `pre-push`, CI as the only full check._ A push whose CI fails costs more than 3 minutes before it.
  - _Keep the research scripts out of typecheck and lint._ They would rot without anyone noticing and fail the first time someone tried to reproduce a note.
- **Consequences:**
  - `.githooks/pre-commit`; `README.md` ("Git Hooks", the `packages/sim` row); [docs/architecture/quality-gates.md](../architecture/quality-gates.md); [docs/architecture/model.md](../architecture/model.md).
  - `packages/sim`: the scripts `sim`, `sensitivity`, `part3`, `part4`, `part5`, `p7`, `answer-time`, `p9-words`, `p9-tasks`, `p9-planner` and the dev dependency `ts-fsrs` are gone; `run.ts` loses the forward play of a research planner. The forecast of the production model stays. `packages/model/src/constants.ts` names `p9`.
  - [ADR 023](023-local-git-hooks-complement-ci.md) gets a Status line.
- **Status:** In force; `pre-commit` also rejects a commit to `main`, and the line limit of `AGENTS.md` moved to `docs:check`.
