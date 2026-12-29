# Phase plans

How a phase plan is written and how an executor works from it. A phase plan is `pN-plan.md` in the repository root ([Conventions](../README.md#conventions)). Executors are often weaker models than the one that wrote the plan, so the plan takes every decision for them, and nothing else.

## What a plan holds

1. **Goal and scope:** what the phase delivers, a link to its item in [phases.md](../spec/phases.md), what it leaves out.
2. **What was checked:** a short list of the code and the facts the decisions rest on, with the commit the plan was written against.
3. **Decisions** (D1…): everything an executor would otherwise have to choose.
4. **Design brief**, when the phase has screens: the data and states of each screen for the design session ([design workflow](../design/workflow.md)). Once the session is approved, a pull request removes the brief and links the approved cards of the workbench from the cards of the pull requests that build them.
5. **Rules of the phase:** only the rules of this phase that `AGENTS.md` and this guide do not already hold.
6. **Maintainer's manual steps** (M1…): what the maintainer does, and which pull request each step blocks. A step done gets "Done on <date>" under its heading.
7. **Pull requests:** a table of their dependencies and a card for each.
8. **Risks:** a short list, each with what the plan does about it.

A plan holds no status table: GitHub shows which pull requests are open and merged. Nor does it keep a history of its changes: git does.

## Decisions

A decision is in the plan when an executor would otherwise have to choose: a name, a type, a file, a key, a constant, an algorithm, an edge case, the order of steps.

- It states the choice, its names, types, constants and edge cases, and its reason in a line.
- It links the spec, an ADR or the code instead of restating them. A fact the spec already holds is not a decision of the plan.
- It holds no alternatives or measurements: those go to a research note or the pull request description.
- When it changes, its text is edited in place, never annotated ("_PR n: …_").
- What a decision changes in the spec is written into the spec by the pull request that builds it, as its card says.

## Pull request cards

A card is about 20 lines at most, so that it fits on one screen:

- **Branch** and **depends on:** the pull requests and manual steps it waits for.
- **Goal:** one or two sentences, and the decisions it builds (D-numbers).
- **Done when:** the checks that prove it, the acceptance items of [phases.md](../spec/phases.md) it closes with the test that proves each, and what to check on the preview URL. A card that builds or changes a screen has `pnpm run design:build` here, with the new states in `screens.spec.ts`: CI does not run it, so a scenario that a pull request breaks is otherwise found when the phase closes.
- **Spec:** the spec items it changes; the ADR it writes, if any.
- **Size:** about how many changed lines with tests.

A card holds no lists of files, contracts or test cases beyond what the decisions say. A pull request is at most about 900 changed lines with tests: a size one executor session holds.

## The closing pull request

The last pull request of a phase leaves the documents as the next phase needs them. Its card names what is particular to the phase; this list holds for every phase:

- **Acceptance:** every item of the phase in [phases.md](../spec/phases.md) is checked, and the description names the test or the check that proves it.
- **History:** the figures of the phase are a new column of [budgets.md](../history/budgets.md); how it closed and how the figures were measured is its own `docs/history/pN.md`, with a row in the [index](../history/README.md). The entry of the phase moves from phases.md to the end of that `pN.md`, under "Scope and acceptance", and its row in the table of phases.md says "Closed" and links it. [quality.md](../spec/quality.md) holds no measured figures.
- **ADRs:** the Status line and the index row of every ADR the phase amended or replaced.
- **Open items:** the O-items the phase answered move to "Resolved items" of [open-items.md](../spec/open-items.md).
- **Superseded decisions:** the A-items the phase replaced move from [decisions.md](../spec/decisions.md) to "Superseded decisions" at the end of its `pN.md`, and the list in decisions.md names them.
- **Planned items:** what the phase built is no longer called "planned" anywhere (`git grep -i planned`).
- **The design system:** `pnpm run design:build` passes with every screen and state the phase added. After the merge the artifact is rebuilt from `main`, with the maintainer's yes ([Publishing](../design/workflow.md#the-build-from-the-app)), and the workbench of the phase is deleted.
- **`README.md`:** the features, when the phase added or removed one; its status only links phases.md. `docs/architecture/` already describes the code; check that no pull request of the phase missed it.
- **The plan** moves to `docs/archive/` with a note at its top and a row in the [index of the archive](../archive/README.md), and the references to it in the code and the documents follow: `docs:check` fails on the old path. An acceptance note in `docs/research/` gets its row in [that index](../research/README.md).

## Instructions for executors

One executor takes one pull request. `AGENTS.md` holds the rules of every change; these add what working from a plan needs.

1. **Read first:** the plan's goal, rules of the phase and risks; your card; the decisions it names and the ones they link; the spec items and ADRs they cite. For a screen, the approved card of the workbench and the [design texts](../design/README.md). Check that every pull request yours depends on is merged and every manual step it waits for is done; if not, stop and tell the maintainer what is missing.
2. **Make no decision the plan does not hold.** Names, types, files, keys and constants are copied as written. How a screen looks is the approved card's. What the plan and the card leave open is not filled by taste: ask the maintainer and wait.
3. **Deviations.** Where the code and the plan disagree, the code wins. When a decision cannot be built as written (an API that does not exist or behaves otherwise, a name that clashes, a rule that contradicts another):
   - build the smallest change that keeps the decision's intent;
   - write it in the pull request description under "Deviations from the plan", with the reason and what you checked;
   - edit the decision's text in the plan in the same pull request, and any later card it affects.

   **Stop and ask instead** when the deviation would change a rule or a constant of the model, the log or the sync format, behaviour the spec defines or the approved card draws, or another pull request's scope, or when a figure would pass a budget of [quality.md](../spec/quality.md) (a cost of the model or the home included, although until P14 CI only warns). The budget is the only line: a plan sets none inside it.

4. **Stay in scope.** Build what your card lists and name in the description anything else you had to touch. A pull request that grows well past its card's size stops and proposes a split to the maintainer instead of cutting scope.
5. **Branches.** Cut the branch from fresh `origin/main`. When two pull requests of the plan change one file, the second to merge rebases on `main` and keeps both sides.
6. **Budgets.** When the change touches `apps/web`, run `pnpm run build && pnpm run budget` before and after and write the figures in the description.
7. **Tests.** Run the e2e files you touched on Chromium, and `pnpm run e2e:latency` when the hot path or `packages/model` changed (CI is the gate). Sign-in is hidden on previews ([backend.md](../spec/backend.md)): check what needs it locally with `pnpm run dev` and `pnpm run dev:api`.
8. **The description** fills in `.github/pull_request_template.md`: what changed and why, the deviations from the plan, anything outside the scope, what to check on the preview URL, the acceptance items closed with their tests, and the budget figures before and after.
