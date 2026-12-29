# ADR 133: An ADR Only for a Decision That Is Hard to Reverse or Binds Later Work; Smaller Decisions Live Beside What They Change

- **Context:**
  - [Decision logs](../README.md#decision-logs) made every new decision about code, architecture or process an ADR. By 2026-12-04 there are 132 of them in five weeks, about four a working day.
  - About half are not architectural. They set a rule of the app or the model (ADR 131: when a recall counts; ADR 132: which kana a typed error names), export a design session (ADR 108, 114, 119), plan a phase (ADR 116, 130) or record an implementation detail (ADR 016, 021, 129). The spec already holds each such rule, and the pull request holds the work.
  - Each of them is one more document to keep in step: the ADR, its Status line, the spec item that links it, often an A-item. Pull requests that only bring logs back into agreement follow. The index of 132 equal rows does not say which ten to read to understand the system.
  - On 2026-12-04 the maintainer agreed to a threshold for new ADRs, with the existing ones kept as they are and the index split in two.
- **Decision:**
  1. **The threshold.** A decision is an ADR when it meets at least one test of [When to write an ADR](README.md#when-to-write-an-adr): it is hard to reverse (stored or synced data, the origin, public URLs), changes the structure (stack, runtime dependency, packages, chunks), sets a constraint every later change must keep (a budget, a gate, an invariant), makes an external commitment (licence, provider, personal data), changes the process or changes what the product is.
  2. **Below the threshold, a decision lives beside what it changes:** a rule of the app or the model in the spec, with its reason in a sentence or two; a design decision in the design log, cited by the spec; the scope of a phase in the phase plan or [Phases](../spec/phases.md); an implementation choice in the pull request description and, where the code needs it, a comment. Measurements a later decision may need go into a research note. A rule change that needs a run of `packages/sim` still runs it, with the figures in the pull request.
  3. **In doubt, no ADR.** A rule in the spec can still be raised to an ADR when later work comes to depend on it; an ADR cannot be taken back.
  4. **ADRs 001–132 stay** as they are, under the append-only rule. When a change below the threshold amends a rule one of them set, its Status line points to the spec section that now holds the rule, as it would name a newer ADR.
  5. **The index has two tables.** "Decisions" lists the ADRs that meet the threshold, superseded ones included, and takes every new row. "Earlier decisions below the threshold" lists the rest of 001–132 and takes no new rows. Both have a Kind column.
- **Justification:**
  - An ADR earns its upkeep when it explains a choice that is expensive to change or that later work must respect; a reader then reads all of them. A rule that a pull request can change at the cost of a test is better read where it is applied, next to its reason.
  - The spec wins over every log, so the rule already has to be there; the reason beside it is one sentence more, not a second document to keep in step.
  - Moving or rewriting 70 old files would break links that the spec, the A-items and the code hold, risk losing the nuance of their reasons, and break the append-only log. Splitting the index gives the same reading order at no risk.
  - The split was checked against the documents: the rules of the in-force ADRs in the second table are in the spec ([Engine](../spec/engine.md), [Frontend](../spec/frontend.md), [Learning](../spec/learning.md), [Content](../spec/content.md)), their designs in the design log and their implementation choices in the code and `docs/architecture/`. None of them is the only place a rule in force is written.
- **Rejected alternatives:**
  - _A second, light ADR series ("decision records")._ It keeps the cost: a file, a number, an index row and a link from the spec for every rule.
  - _A-items for every decision below the threshold._ `decisions.md` is already 80 KB, and the reason belongs next to the rule it explains.
  - _Move the old ADRs below the threshold to `archive/`._ Broken links and a rewritten history for no gain in reading.
  - _Keep one table with a Kind column only._ The reader still scans 132 rows to find the ones that matter.
- **Consequences:**
  - [adr/README.md](README.md): "When to write an ADR" with the tests and where else a decision goes; the index in two tables with a Kind column.
  - [docs/README.md](../README.md#decision-logs): the rules of the decision logs follow the threshold, for design decisions too; [docs/design/workflow.md](../design/workflow.md), step 8: an export pull request has an ADR only when a decision meets it.
  - `AGENTS.md`: the line on ADRs names the threshold.
- **Status:** In force; point 2 amended by [ADR 142](142-the-design-system-is-built-from-the-app.md): the log of design decisions is closed, and a design rule lives in the design texts or the spec.
