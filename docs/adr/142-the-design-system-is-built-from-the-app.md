# ADR 142: The Design System Is Built From the App, and Only What the App Does Not Show Is Written by Hand

- **Context:**
  - Since [ADR 031](031-adopt-the-nekotype-design-system.md) the design system was a second app: components in React (`bundle.js`, `bundle.css`, `index.d.ts`), every screen drawn from them, and about 340 KB of texts, 195 KB of them a log of 266 decisions. The code was written after it in Preact.
  - The two were kept equal by hand. A change was drawn there, approved, exported into `docs/design/source/`, built in the code and compared with the export; each phase ended with a check of parity. The last ones found differences on both sides: sentences of the design behind its own decisions (P16), screens of the app behind the design (P15).
  - The texts retold the screens that the spec already describes. What held was spread over a guideline, a decision and the three later decisions that amended it.
  - On 2026-12-28 the maintainer asked for a design system that is made from the app, and for the texts not to pile up again.
- **Decision:**
  1. **The app is the source of how things look.** `pnpm run design:build` plays the app, keeps its screens and components as cards and compares each with the app. The hand-made twin is deleted.
  2. **By hand is written only what the app does not show:** the book of principles, a short guide per component (when to use it, what not to do), the tokens with their uses, the assets. What a screen does is in the spec.
  3. **A small change is made in the code first** and reviewed on the preview of its pull request. This reverses point 2 of [ADR 136](136-advisor-review-for-risky-changes-and-small-design-changes-in-the-design-system.md).
  4. **A new screen is drawn in a workbench,** as in [ADR 106](106-design-sessions-in-a-workbench-artifact.md): in rounds, "now" beside the variants, remarks in the chat, deleted after. "Now" is a snapshot of the app, and the approved card goes straight into the code. There is no transfer, no export and no check of parity: points 4 and 5 of ADR 106 and point 3 of ADR 136 end.
  5. **The artifact is rebuilt when a phase closes,** whole, by one command, with the maintainer's yes, because it is public.
  6. **The log of design decisions is closed** and archived. A rule changes in its place with its reason; the variants not taken stay in the pull request. This amends point 2 of [ADR 133](133-a-threshold-for-adrs.md), which sent a design decision to that log.
  7. **`docs:check` holds the size:** 15 KB for the book, 3 KB for a guide, 60 KB for all the texts of `docs/design/`, no Russian in a guide, no link and no number of a design decision in the texts.
- **Justification:** Two descriptions of one thing drift apart, and only a person can notice it. A picture made from the app cannot differ from it, and the build proves it for each card. The log had to be read whole to know which of its lines still held; a reason beside its rule is read with the rule. A limit that fails the check is what kept `AGENTS.md` short ([ADR 105](105-agents-md-in-100-lines-advisor-and-branch.md)).
- **Rejected alternatives:**
  - _Keep the twin and generate the comparison._ It finds the drift and leaves the double work.
  - _Render the components of the app in the artifact._ They need the stores, the router and the content of the app; a snapshot needs nothing, and it is the state a learner sees.
  - _Drop the artifact._ It is where a design session starts, and the one page that shows every state in both languages without playing the app.
  - _Build it in CI on every pull request._ A minute on every run, for a page that is read when a phase closes.
  - _Delete the log._ The code alone cites its numbers in about 160 files.
- **Consequences:**
  - `docs/design/` is rewritten; the rules of behaviour that stood only there moved into the spec ([Progress](../spec/progress.md), [the session](../spec/learning-session.md), [Content](../spec/content.md)).
  - `scripts/design-stand.mjs` is deleted; `scripts/docs-rules.mjs` checks `docs/design/source/` as any maintained text, with the limits above.
  - `AGENTS.md`, `REVIEW.md`, the template of a pull request and the [guide to phase plans](../guides/phase-plans.md) follow the new order.
- **Status:** In force. Amends [ADR 031](031-adopt-the-nekotype-design-system.md), [ADR 059](059-design-system-v10.md) (the reference is the app, `docs/design/source/` is no export), [ADR 106](106-design-sessions-in-a-workbench-artifact.md), [ADR 133](133-a-threshold-for-adrs.md) and [ADR 136](136-advisor-review-for-risky-changes-and-small-design-changes-in-the-design-system.md).
