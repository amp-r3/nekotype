# ADR 138: How the Documentation Is Kept: Documents Follow the Code, a Computed Figure Has One Source, History Leaves the Spec, and `docs:check` Is the Gate

- **Context:** The [documentation audit](../reports/2026-12-16-docs-audit-plan.md) of 2026-12-16 found 14 problems, most with a common cause in the rules:
  - `README.md` and `docs/architecture/` described "the code after the latest finished phase" and were also to be updated in the pull request that changes the code. Both cannot hold, and a reader could not tell which state a document showed.
  - Figures that a script computes were copied into several documents and went stale.
  - The spec kept the history of the phases, which is most of its growth past the size rule. `docs:check` only warned about that rule, more than 50 times on every push, and nobody read it.
  - Planned checks were described in the present tense, as if they ran.

  The maintainer answered the audit's questions on 2026-12-16 (§7 there).

- **Decision:**
  1. **Documents follow the code.** `README.md` and `docs/architecture/` describe the code on `main`: the pull request that changes the code updates them, during a phase too.
  2. **One source for a computed figure.** A maintained document links the script or the generated file that holds the figure and does not copy it. The budgets themselves, which are requirements, stay in [quality.md](../spec/quality.md); the figures measured at the end of a phase are history.
  3. **History leaves the spec** for `docs/history/`, an append-only log: the figures of each phase and how it closed. The spec holds only what is required now.
  4. **Each class of document has its own limits:** maintained, history, log, dated, archived, generated. The table is in [Conventions](../README.md#classes-of-documents).
  5. **`docs:check` is the one gate for documents.** A rule about documents that a script can check is checked there, as an error and not as a warning. The size rule starts as a ratchet: a list of the files that break it now, which can only shrink, and which is removed with its last entry.
  6. **Planned is not present.** What does not exist yet is written "planned", with the phase that brings it.
- **Justification:**
  - Updating a description with its code is cheapest while the author still has the change in mind, and it is what P16 already did for `docs/architecture/`.
  - A copied figure is wrong from the next build on, and no review notices it.
  - A warning that never fails is not read. Failing on every old breach at once would stop all other work; a ratchet stops only new ones.
  - `docs:check` already runs in the pre-push hook and on pull requests that change only Markdown, where the unit tests do not run ([ADR 097](097-ci-scope-and-trees-verified-in-pull-requests.md)).
- **Rejected alternatives:**
  - _Descriptive documents updated once, when a phase closes._ For weeks they would describe code that is no longer there, and the closing pull request would have to reconstruct every change.
  - _Dropping the size rule._ A file an agent or a person cannot read in one go is searched instead of read, and contradictions inside it go unseen.
  - _The history kept in the archived phase plans._ They are not maintained, and the figures of one budget over all phases belong in one table.
- **Consequences:**
  - `AGENTS.md`, [Conventions](../README.md#conventions), [phase plans](../guides/phase-plans.md), [Adding a decision](README.md#adding-a-decision) and `.github/pull_request_template.md` state the rules.
  - The checks, the history folder, the ratchet and the splits are built by steps 3–10 of the [audit's plan](../reports/2026-12-16-docs-audit-plan.md#6-steps). Until then the rules hold by review.
- **Status:** In force.
