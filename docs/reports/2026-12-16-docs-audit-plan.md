# Documentation audit and plan, 2026-12-16

An independent audit of the documentation and of how it is kept: what is wrong, why, what to change and in what order. Written against `main` at 172f759 (P16 PRs 1–6 merged). It fixes nothing. The maintainer answered its questions on 2026-12-16 (§7), and §4–§6 follow those answers. §1–§3 stay as written, with the line numbers of 172f759; §4–§6 are the working plan and are kept current until its last step (§8 lists the changes).

## 1. Criteria

- **Discrepancy:** a maintained document states something that the code, a configuration, a script or a check run contradicts.
- **Contradiction:** two maintained documents, or two parts of one, say different things.
- **Gap:** a rule with no check, a required document or index that does not exist, a fact with no single source.
- **Rule–practice gap:** a rule the repository broadly does not follow. The rule is then as suspect as the practice.

Maintained means everything except `docs/archive/`, the bodies of ADRs (append-only; their Status lines and the index are maintained), dated research notes and reports, and the export in `docs/design/source/`. Those were checked for links only.

Severity:

- **High:** misleads about what is checked or required, so an executor acts wrongly: runs the wrong check, trusts a gate that does not exist.
- **Medium:** a wrong or stale fact in a maintained document, or a cause that keeps producing such facts.
- **Low:** navigation, naming, consistency; nobody acts wrongly because of it.

## 2. What was checked

- `pnpm run docs:check`, and `pnpm run build && pnpm run budget` on 172f759.
- A script compared the 137 ADR files with the rows of the [ADR index](../adr/README.md): numbers, links, Status.
- The constants of [Learning](../spec/learning.md) against `packages/model/src/constants.ts`; the D1 schema of [Backend](../spec/backend.md) against `apps/api/migrations/` applied to SQLite; the "Accepted input" table of [Input engine rules](../spec/engine.md) against `golden.test.ts`; the routes against `_redirects`; `NOTICE.md` against the brand and font files; every repository path named in a tracked file.
- The hooks, `deploy.yml`, `ci-scope.mjs` and the scripts of every `package.json` against `README.md`, `AGENTS.md`, [quality.md](../spec/quality.md) and [quality-gates.md](../architecture/quality-gates.md).

**What holds** and needs no change: every relative link and anchor; one index row per ADR, numbered without gaps; the constants, the D1 schema, the budget limits and the accepted-input table match the code; routes, redirects and the `NOTICE.md` lists match the files; every archived plan carries its "Archived" note; the spec changes in the pull request that changes behaviour (P16 PRs 2–6 all did).

## 3. Findings

### High

**F1. The verification gates are described wrongly.**

- `docs/architecture/quality-gates.md:22`: `pnpm run e2e` runs the latency test too. `apps/web/package.json` runs `playwright test` and the sync configuration only; the latency test is `e2e:latency`, outside `verify`.
- `docs/spec/quality.md:80` puts "Lighthouse CI" into `verify`. Nothing runs Lighthouse (no `@lhci/cli`, no step in `deploy.yml`), and line 81 of the same file says it comes in P14.
- `docs/spec/quality.md:18,24–25` name `check-budget.mjs` and `@lhci/cli` in CI as the checks of the kana sound file and of Lighthouse. Neither exists (`BUDGETS`, `apps/web/scripts/check-budget.mjs:7`).
- `docs:check` runs in `verify:quick` and in CI but is missing from `docs/spec/quality.md:80`, `README.md:109`, `README.md:187` and the steps of `quality-gates.md`.
- Cause: the steps of `verify` are restated in four documents besides `package.json`, and planned checks are written in the present tense.

**F2. The rule for descriptive documents contradicts itself and the practice.**

- `docs/README.md:10` and `AGENTS.md:86`: `README.md` and `docs/architecture/` describe the code after the latest finished phase. `AGENTS.md:86` and `docs/architecture/README.md:5` also: update them in the pull request that changes the code.
- Practice: P16 PRs #328, #331 and #332 updated `architecture/model.md`, `pages.md` and `layout.md`, which now name P16, while `docs/architecture/README.md:5` says "after phase P12"; none of the P16 code PRs (#327–#332) touched `README.md`.
- Result: `README.md:22` says a new kana comes "when fewer than five are being learned"; since #329, `docs/spec/learning.md:15` allows up to 7. A reader cannot tell which state a document describes.

### Medium

**F3. Most of the spec breaks the size rule, and nothing enforces it.**

- `docs/README.md:80`: a file past about 300 lines or 20 KB is split. `scripts/check-docs.mjs` only reports, and every push prints 58 warnings.
- 20 maintained files are over 20 KB: 10 of the 13 spec files (`decisions.md` 84 KB, `learning.md` 61 KB, `phases.md` 58 KB, `metrics.md` 38 KB), `README.md` 31 KB, `architecture/pages.md` 43 KB, the UX-audit report 67 KB. 38 paragraphs pass 1,000 characters, and table cells are not measured: one of `metrics.md:17` has 1,327.
- The limit counts Prettier's table padding: 46% of the bytes of `docs/adr/README.md`, 49% of `docs/spec/README.md`, 36% of `docs/README.md`.
- Cause: a warning that never fails is read by nobody, and the spec keeps its history (F5).

**F4. Measured and generated figures are copied by hand and go stale.**

- `README.md:16` (the badge) and `README.md:160–172` give the "figures of the current build": initial JS 33.27 KB, first load 102.08 KB, largest route chunk 19.82 KB. On 172f759 `pnpm run budget` gives 33.94, 102.78 and 21.41 KB (`session-runtime`).
- Copies of these figures, each of its own date, are in `quality-gates.md:12–19`, in the table of `quality.md` and in `p16-plan.md` §2.
- `README.md:32`: 1,072 hiragana and 825 katakana readings. `packages/content/build-report.json`: 1,070 and 825 words, 1,083 and 830 readings.
- `README.md:70` names three reports of the content build; `packages/content/src/build.ts:140–152` writes five, which `packages/content/README.md:31–35` lists.
- Cause: "a fact lives in one place" (`docs/README.md:81`) is not applied to figures a script computes.

**F5. The normative spec carries its history.**

- `docs/spec/quality.md`: a budget table with 11 "End of P…" columns and 10 notes on them. `phases.md`: a "Closed" paragraph with figures for each phase closed since P3. The spec README: revision lines.
- This history is most of the growth behind F3 and the third copy of the figures of F4.

**F6. The package map of the spec is out of date.**

- `docs/spec/architecture.md:3`: "two applications and three packages". There are three applications (`web`, `api`, `bench`) and five packages (`engine`, `model`, `content`, `shared`, `sim`). The tree omits `packages/sim` and `scripts/` and lists four of the eight folders of `docs/`.
- The dependency table (lines 28–38), which `AGENTS.md` cites for "which package may import which", has no row for `sim` (imports `engine`, `model`, `shared`) or `bench` (`model`, `shared`).
- The layer chain omits `widgets` (`docs/spec/architecture.md:8`, `docs/architecture/layout.md:45`), though `apps/web/src/widgets/kana-table` exists and `AGENTS.md` and `docs/spec/frontend.md:70` name it.

**F7. ADR 061 still ends with P7.**

- `AGENTS.md:77` and `docs/spec/storage-sync.md:31`: the rule holds until the P14 release tag (ADR 061). [ADR 061](../adr/061-schema-reset-before-release.md), lines 3 and 13: "until the P7 release tag"; its index row: "In force until release".
- [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md) moved the release rules to P14 (line 77), but neither its Status line nor 061's says so. The ADR README asks to update the Status of a replaced ADR, and says nothing of one amended by another ADR.

**F8. The spec's tables are tied to the code by hand only.**

- `AGENTS.md` asks to change the spec and its test together. The four tables checked in §2 match today, but nothing would notice if one changed alone.
- A unit test that read the spec would not run on a Markdown-only pull request: `apps/web/scripts/ci-scope.mjs:11` and the pre-push hook assume that no test reads a Markdown file. A check of documents belongs in `docs:check`, which runs on every push.

**F9. The design workflow depends on a tool interface the repository cannot check.**

- `docs/design/workflow.md:52,61,68,69` names parameters (`files: { path: { artifact, path } }`, `root`, `asset: true`, `contentType`) that none of the artifact and design tools available to an agent on 2026-12-16 takes: `copy_file`, `upload_asset` and `publish_files` use `from_slug`, `from_path`, `as` and `files[].name`, `DesignSync` uses `localDir` and `mimeType`. It may describe another tool; this could not be verified from the repository.

### Low

**F10. Indexes are incomplete.**

- `docs/README.md:79`: every folder has a `README.md` index. `docs/research/` (21 files) and `docs/archive/` (9) have none, and the Contents table (lines 5–12) omits `research/` and `reports/`.
- Research is indexed only as 20 rows of "Where to find", one more with every note. The root README names three of the eight folders (`README.md:231–237`).

**F11. References name documents that moved or are no longer maintained.**

- 38 lines in 35 tracked files that are not Markdown, and `apps/bench/README.md`, cite `p5-plan.md`, `p6-plan.md` or `p7-plan.md` (`deploy.yml:302`, `apps/api/package.json:7`, `apps/api/src/routes/sync.ts:24`, `.dev.vars.example:3`, the migrations). Those plans are in `docs/archive/` and unmaintained; `docs:check` reads Markdown links only.
- 29 lines of the spec cite a decision of a phase plan by its number ("the P16 plan, D1"), a prefix the spec's own D-items use too. `README.md:36` cites "Plan 6.2" of the v1 plan without a link.

**F12. Phase-plan cards are twice the size the guide allows.**

- `docs/guides/phase-plans.md:30` and `docs/README.md:87`: a card is 5–10 lines. The cards of P16 have 9–18 (`p16-plan.md` §7), those of P12 10–19.

**F13. Stale sentences of process in the spec.**

- `docs/spec/quality.md:84`: "new architectural decisions are recorded as ADRs", without the threshold of [ADR 133](../adr/133-a-threshold-for-adrs.md).
- A19 (`docs/spec/decisions.md:25`), which `AGENTS.md:80` cites, credits phrases "on the training screen", removed in P6.

**F14. The obligations to update documents live only in `AGENTS.md` and the plan cards.**

- There is no pull request template or checklist: someone who opens a pull request without an agent sees none of them.

## 4. Solutions

- **F1.** `package.json` stays the only list of steps. `quality-gates.md` describes what each step checks and links the scripts; its item 7 loses the latency test. `quality.md` "Contents" lists the gates that run; the Lighthouse and sound rows say "planned (P14)" and "planned (P10)" under "Checked by". `README.md` links `quality-gates.md` instead of listing the steps.
- **F2.** Every descriptive document follows the code in the pull request that changes it (Q1), as P16 does for `docs/architecture/`, whose scope line says "the code on `main`". `README.md` keeps what the product is and links [Phases](../spec/phases.md) for the status, so it changes about once a phase. Change `AGENTS.md` ("Decisions and docs"), `docs/README.md:10`, `docs/architecture/README.md:5`.
- **F3.** A ratchet in `docs:check` (Q3, §5, P8). Measured without table padding, 10 maintained files are over 20 KB, not 13; the history (F5) takes `quality.md` under the limit, and the cut of `README.md` (F2) most likely `README.md`, which leaves 8 to split.
- **F4.** No figure that a script computes is copied into a maintained document. `README.md` links [quality.md](../spec/quality.md) and `pnpm run budget` and keeps the badge without a figure; `quality-gates.md` keeps no measured figures; the word counts link `build-report.json`; the content section of `README.md` links `packages/content/README.md`.
- **F5.** The history leaves the spec for `docs/history/` (Q2), an append-only log held to the limits (§5, P9): `budgets.md` holds the figures, a column per phase and no notes; `pN.md`, one per closed phase, its "Closed" paragraph and the notes on its figures. `quality.md` keeps the budgets; `phases.md` keeps scope, acceptance and a one-line "Closed" that links `pN.md`.
- **F6.** Fix `docs/spec/architecture.md`: the counts, the tree, rows for `sim` and `bench`, `widgets` in the chain; the chain of `layout.md` too.
- **F7.** Change the Status line of ADR 061 (allowed: Status lines are maintained) to "until the P14 release tag, moved by ADR 099", and its row. The ADR README's step 3 also covers an ADR amended by a later one.
- **F8.** `docs:check` compares the spec with the code (§5, P1): constants, budget limits, D1 schema (`node:sqlite` of Node 24, no new dependency). The accepted-input table stays checked by review (Q5).
- **F9.** `workflow.md` keeps the tool-independent steps; the parameters of a tool go into a note that names the tool and the date it was checked, and are checked at the start of the next design session.
- **F10.** Add `docs/research/README.md` and `docs/archive/README.md`; add `research/` and `reports/` to the Contents table; "Where to find" keeps one row per folder for research; the root README links `docs/README.md` only.
- **F11.** Code comments cite the spec section or the ADR that holds the rule; a plan is cited with its path, `docs/archive/p5-plan.md`. The migrations are applied files and stay as they are (an exception in the check). The spec cites the pull request (#329), which is permanent and links its plan, instead of a plan's D-number.
- **F12.** The guide allows about 20 lines a card (Q4), what two phases needed; the goal stays "one card on one screen".
- **F13.** Fix `quality.md:84` to link the threshold; add "(since P6: on `/about`)" to A19.
- **F14.** `.github/pull_request_template.md` with a checklist: spec, `docs/architecture/`, `README.md`, ADR Status and index, the plan's decision text, the design export.

## 5. Prevention

- **P1. `docs:check` is the one gate for documents.** Since #335 it also holds the 100-line limit of `AGENTS.md`. It already runs in `verify:quick`, in the pre-push hook and on Markdown-only pull requests, so checks of documents there keep the rule of `ci-scope.mjs:11`. It gains, as errors: index checks (P2), references (P3), the ratchet (P8) and the facts of F8. From step 8 of §6 it prints no warnings.
- **P2. Indexes are checked.** One row per ADR file; the Status keyword of a row (in force, amended, superseded) matches the file's Status line; each folder of `docs/` with more than one file has a `README.md`; every file of `research/`, `reports/` and `archive/` is linked from its index.
- **P3. References outside Markdown are checked.** A `pN-plan.md` named in a tracked file must exist at that path; a backticked repository path in a maintained document must exist, with an exception list for examples.
- **P4. Planned is not present.** A convention in `docs/README.md`: a check, a budget or a file that does not exist yet is written "planned (Pn)".
- **P5. The closing pull request of a phase sweeps the documents.** The guide lists it: history files, the Status of the ADRs the phase amended, the O-items it answered, the status line of `README.md`.
- **P6. The pull request template** of F14 makes the obligations visible to every author.
- **P7. One ADR records the process change** (threshold `process`, ADR 133): the freshness rule, the single source of figures, the classes of P9 with the history folder, the gate of P1 with its ratchet.
- **P8. The ratchet, and how its debt ends.**
  - `scripts/docs-debt.json` lists, for each file that breaks a rule when the ratchet starts, its size and its number of long blocks. A file not on the list that breaks a rule fails. A listed file that grows or gains a long block fails. An entry higher than what the file now measures fails too, naming the figure to write, so the list only shrinks.
  - A long block is a paragraph or a list item, its lines joined so that a hard wrap hides nothing, or a table cell, of more than 1,000 characters. The separator row of a table is not a cell.
  - Each entry has the step that removes it, so none stays. Step 1 splits the 8 long blocks of files that stay whole (`quality-gates.md:22,26`, `entities.md:15`, `design/README.md:15`, `architecture/README.md:7`, `engine.md:84`, `storage-sync.md:31`, `quality.md:67`) before the ratchet starts. `quality.md:35` and `phases.md:159` leave with the history, the 2 blocks of `README.md` with its cut, and the other 25 and the cell of `metrics.md:17` with the split of their file. The long paragraph of a research note is a dated document's (P9).
  - It starts after P16 PR 10: P16 PRs 7–9 add text to `learning.md`, `metrics.md` and `frontend.md`, and it would stop them. Until then `docs:check` reports as it does today.
  - The last split removes the list and the code that reads it: every rule is then a plain error.
- **P9. What each class of document is held to.** The text for "Conventions" in `docs/README.md`, written by step 2:
  - Maintained, every Markdown file not named below: links, at most 20 KB measured without table padding (the rule drops "300 lines": bytes are what is measured), no long block (P8).
  - `docs/history/` is maintained, so held to those limits, and append-only: the closing pull request of a phase adds its column to `budgets.md` and writes its `pN.md`, and nothing there is rewritten; a wrong figure gets a dated correction line. Unlike `adr/` it needs no exemption: a `pN.md` is 1–3 KB, and `budgets.md` is about 3.2 KB and grows by about 0.25 KB a phase. Should it reach the limit, the next phases start a second table.
  - Logs, `docs/adr/` with its index: links only; a record changes only in its Status line.
  - Dated, `docs/research/` and `docs/reports/`: links only, never split or rewritten once merged (Q7).
  - `docs/archive/` and a phase plan `pN-plan.md` in the root: links only. `docs/design/source/`: not checked.

## 6. Steps

Stage 1, now. Step 1 changes `storage-sync.md`, which P16 PR 9 changes too, and `quality.md` and `docs/architecture/`, which PR 10 does: it merges before they start, or they rebase on it. Step 3 and step 4 change what the hooks and CI check, which is a risky change (`AGENTS.md`, "Git workflow"): each gets one review round in a fresh context (`/code-review`, or a subagent with the diff and `REVIEW.md`) before its push. P16 PR 7 changes another row of the ADR index.

1. `docs/fix-discrepancies`: F1, F6, F7 (the Status line and its row), F13, the figures of F4 in `README.md` and `quality-gates.md`, the stale sentence of F2 on new kana in `README.md`, what `docs/architecture/` missed of P16 PRs 3 and 4 (§8), and the 8 long blocks of P8. Markdown only. **Done** in the pull request of that branch.
2. `docs/doc-rules` with the ADR of P7: `AGENTS.md`, "Conventions" of `docs/README.md` (P4, P9), `phase-plans.md` (F12, P5), `docs/architecture/README.md` (F2), step 3 of "Adding a decision" in the ADR README (F7), the pull request template (F14). **Done** in the pull request of that branch, with [ADR 138](../adr/138-how-the-documentation-is-kept.md).
3. `chore/docs-check`: P2, P3, the classes of P9 and the blocks of P8; what breaks a rule today is still reported, not failed: sizes and blocks until step 4, missing indexes until step 5, old plan references until step 8; each of these steps makes its check an error. Tests with `node --test`, no new dependency. **Done** in the pull request of that branch.

Stage 2, after P16 PR 10 is merged. Steps 4–9 come before the next phase starts. The splits may run beside it, but a phase pull request that must add to a listed file waits for its split, so the spec files go first.

4. `chore/docs-ratchet`: P8 on, with `scripts/docs-debt.json`; from here `docs:check` prints no warning about sizes, and none at all after step 8. **Done** in the pull request of that branch.
5. `docs/indexes`: F10, and an index of `docs/reports/`, which P2 needs too. **Done** in the pull request of that branch.
6. `docs/history`: F5 with the folder's index, and the figures of F4 in the spec. **Done** in the pull request of that branch.
7. `docs/readme`: `README.md` cut down (F2, F4). **Done** in the pull request of that branch.
8. `chore/plan-references`: F11; the migrations stay. **Done** in the pull request of that branch.
9. `chore/docs-facts`: the facts of F8. **Done** in the pull request of that branch.
10. `docs/split-<file>`: the 8 files still over the limit, one pull request each, largest first: `learning.md`, `phases.md`, `pages.md`, `decisions.md`, `model.md`, `content.md`, `metrics.md`, `frontend.md`. Each updates the links, anchors and code comments that name the old path (`git grep docs/spec/<file>`) and lowers its entry of the list. **Done:** `learning.md`, `phases.md`, `pages.md`, `decisions.md`, `model.md`, `content.md`, `metrics.md`, `frontend.md`.

The last split removed the list (P8), so every step is done.

## 7. The maintainer's answers

Given on 2026-12-16.

- **Q1. Freshness of descriptive documents:** they follow the code in each pull request.
- **Q2. The history:** it moves to `docs/history/`; its form and its limits are in P9.
- **Q3. The size rule:** a ratchet, measured without table padding; long blocks are in it too (P8).
- **Q4. Card size:** about 20 lines.
- **Q5. The accepted-input table:** it stays checked by review; it matches today.
- **Q6. The form of the work:** separate `docs/` and `chore/` pull requests, no phase.
- **Q7. Dated documents:** `research/` and `reports/` are not split and are checked for links only.

## 8. Changes since the audit

2026-12-18, after #335 (the agent rules as hooks and checks) and #336 (the verify skill):

- **The review of a risky change** is made in a fresh context instead of by the advisor ([ADR 136](../adr/136-advisor-review-for-risky-changes-and-small-design-changes-in-the-design-system.md), Status). Steps 3 and 4 said "the advisor".
- **`AGENTS.md` was cut to 80 lines,** so the line numbers of F2, F7 and F13 in it are those of 172f759. It no longer points to `docs/spec/architecture.md` for the imports between packages, as F6 says: ESLint holds them. The rules that F2, F7, F8 and F13 cite stand, in other words or lines.
- **The overlap with P16** in §6 was too wide: PR 9 shares only `storage-sync.md` with step 1, and no card of P16 names the root `README.md`.
- **F2 missed a lag of `docs/architecture/`.** P16 PRs 3 and 4 (#329, #330) changed the planner, the forecast, the statistics and the start of a session without updating `model.md` and `entities.md`. Step 1 adds it.
- **Missing from §6** were the stale sentence of `README.md` that F2 names (now in step 1) and step 3 of the ADR README (F7, now in step 2).

2026-12-18, while writing step 2:

- **The order of the checks.** Step 3 was to fail on a missing index and on a moved plan reference, which steps 5 and 8 fix only later. Each check now reports until the step that clears its debt (§5 P1, §6).
- **Two indexes were missing from §6:** of `docs/reports/`, which has had two files since this audit, and of `docs/history/`.
- **A class was missing from P9:** the generated `packages/content/audit-*.md` are held to links only. The text in force is now [Conventions](../README.md#classes-of-documents), not P9.

2026-12-18, while writing step 3:

- **The Status of five ADRs disagreed with the index** (038, 062, 081, 086, 092); §2 compared them by hand. 086 and 092 had two Status lines. Fixed, and checked now.
- **A path in backticks may be shortened.** The documents write `model/log.ts` or `shared/runtime`, so the check of P3 accepts a path that ends any tracked path, and fails when nothing matches.

2026-12-19, while writing step 5:

- **The new indexes are maintained documents.** `docs:check` took every file of `research/`, `reports/` and `archive/` as dated or archived; their `README.md` changes with each new file, so it is now held to the limits of a maintained one. The index of `docs/adr/` stays a log.

2026-12-19, while writing step 6:

- **The closing of P12 had dropped the note on the P11 figures** from `quality.md`. It is back from git, in `docs/history/p11.md`.
- **P0 and P1 had no closing account.** Their files are put together from the pull requests and the CI history of `quality.md`, with the few figures recorded there.
- **Every file of `docs/history/` is linked from its index,** checked as in the other three folders, so that a closing pull request cannot forget the row.

2026-12-19, while writing step 7:

- **Deployment had no other home.** The pipeline, the one-time setup, the secrets and the manual deploy moved from `README.md` to [a guide](../guides/deployment.md), and `docs/guides/` got its index.
- **The status line of `README.md` names no phases,** only links them, so a closing pull request updates the features instead (P5 said the status line).

2026-12-19, while writing step 8:

- **F11 counted file names only.** About 340 lines of code comments and tests cite a decision of a plan without its file ("P9 plan, D20"), and some by a bare number ("D17"). `docs:check` does not see them, and step 8 leaves them: each is replaced when its code changes.
- **No warnings are left,** so `docs:check` lost its second list: every breach is an error.

2026-12-19, while writing step 9:

- **The facts matched,** except one the check could not read: `architecture/layout.md` gave the schema version of P8. The number is gone; the code holds it.
- **It compares every maintained document, not only Learning,** and every constant of `apps/` and `packages/`, because `docs/architecture/` states values too.
- **A value is compared only next to its constant's name,** in the forms that [The check](../README.md#the-check) lists. Six lines were rewritten into them. The spec still gives some values of the model in words only ("the last 10 gaps" for `GAPS_KEPT`). `learning.md` may not grow before its split, so the split of step 10 adds the names.

2026-12-19, while splitting `learning.md` (step 10):

- **It became five files.** `learning.md` keeps what the model decides and the headings that ADRs link to; the session, the tasks, the placement test and the home with the summary have a file each, all under 16 KB.
- **The constants of the model** that it gave in words only now have their names, so `docs:check` compares them.

2026-12-19, while splitting `phases.md` (step 10):

- **The closed phases left the spec.** `phases.md` keeps the order of the phases, a table of their status and the open ones (P10, P13–P15). The scope and the acceptance items of a closed phase are at the end of its `docs/history/pN.md`, not in `phases.md` as F5 said: they are history too, and a new file of the spec for them would need a name that each closed phase outgrows.
- **A closing pull request moves the entry of its phase** there, so that `phases.md` does not grow back ([the guide](../guides/phase-plans.md#the-closing-pull-request)).

2026-12-19, while splitting `architecture/pages.md` (step 10):

- **It became three files.** `pages.md` keeps every screen but the learning one, the dialogs and `shared/ui`; `learn-screens.md` has the home and what a session draws, `learn-session.md` the core of a session.
- **Older ADRs still link `pages.md`** for the learning screen. It starts with links to the other two; the text of the ADRs is not rewritten.

2026-12-19, while splitting `decisions.md` (step 10):

- **The O-items have a file of their own,** `open-items.md`, open ones first. `decisions.md` keeps the decisions in force and the heading "Open items", which older documents link.
- **The 18 superseded decisions left the spec** for the history of the phase that replaced them (P3, P6, P7), as the closed phases did; `decisions.md` lists their numbers. A closing pull request moves the next ones ([the guide](../guides/phase-plans.md#the-closing-pull-request)).

2026-12-19, while splitting `architecture/model.md` (step 10):

- **It became two files.** `model.md` keeps the package and the state (FSRS-6, the items, the grades, the fold, the statistics, the view); `model-plans.md` has what is computed from the state (the planner, the plans, the reason, the forecast) and the cost.
- **Two stale sentences were corrected:** the forecast copies the state with `foldFromState`, not with `clone({ stats: false })`, and the streaks of days are no longer "in a later pull request".

2026-12-19, while splitting `content.md` (step 10):

- **It became two files.** `content.md` keeps the sources, the strokes, the mnemonics, the chunks, the checks and the attribution; `content-selection.md` has the rules for words and phrases.
- **The limits of the pipeline** now stand beside the names of their constants, so `docs:check` compares them.
- **One stale list was corrected:** since P12 the home, a kana's details and a word's card load the word chunk too, and `origins` was not named.

2026-12-19, while splitting `metrics.md` (step 10):

- **It became two files.** `metrics.md` keeps the metrics, the grades and the data model; `progress.md` has the `/progress` screen, the kana details and the word card. `metrics.md` keeps the heading "Screens", which older documents name.
- **The values of the metrics** now stand beside the names of their constants, so `docs:check` compares them.
- **Stale or unclear sentences were corrected:** K also takes the typing intervals of words and runs; three right typed answers lift the weakness by confusions only, not the one by accuracy; the words by row stand under the statistics; `engine.md` and `vite.config.ts` named parts of `metrics.md` that are gone.

2026-12-19, while splitting `frontend.md` (step 10, the last):

- **It became two files.** `frontend.md` keeps the input, the keyboard, the hot path, the loading and how the interface is built; `navigation.md` has the routes, the profile, the navigation, "Back" and the sign-in notice.
- **The ratchet is gone:** `scripts/docs-debt.json` and the code that read it. The limits are plain errors for every maintained document.
- **Stale sentences were corrected:** the number keys go to 9 in "find the error"; Enter also acts on the test result and the end of reading; the kana details open from four places, not only from `/progress`; sign-out works offline once the session has expired; the notice line of `/` has five notices, not three; phrase credits are not on `/about` until phrases ship.
