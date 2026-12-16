# Documentation audit and plan, 2026-12-16

An independent audit of the documentation and of how it is kept: what is wrong, why, what to change and in what order. Written against `main` at 172f759 (P16 PRs 1–6 merged). It decides nothing and fixes nothing: the maintainer answers the questions of §7 before the steps of §6 start.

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
- 20 maintained files are over 20 KB: 10 of the 13 spec files (`decisions.md` 84 KB, `learning.md` 61 KB, `phases.md` 58 KB, `metrics.md` 38 KB), `README.md` 31 KB, `architecture/pages.md` 43 KB, the UX-audit report 67 KB. 38 paragraphs pass 1,000 characters.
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
- **F2.** One rule (Q1). Recommended: every descriptive document follows the code in the pull request that changes it, which is what P16 does; the scope line of `docs/architecture/README.md` says "the code on `main`". `README.md` keeps what the product is and links [Phases](../spec/phases.md) for the status, so it changes about once a phase. Change `AGENTS.md:86`, `docs/README.md:10`, `docs/architecture/README.md:5`.
- **F3.** A ratchet in `docs:check` (Q3): a committed list of the files over the limit with their size; a new file over the limit, or a listed file that grows, fails; a split removes the file from the list. Sizes are measured without the padding of table rows. Files are split after P16 (§6), so no open pull request conflicts.
- **F4.** No figure that a script computes is copied into a maintained document. `README.md` links [quality.md](../spec/quality.md) and `pnpm run budget` and keeps the badge without a figure; `quality-gates.md` keeps no measured figures; the word counts link `build-report.json`; the content section of `README.md` links `packages/content/README.md`.
- **F5.** The history leaves the spec (Q2). Recommended: a new folder `docs/history/` with `budgets.md` (the "End of P…" columns and their notes) and `phases.md` (the "Closed" paragraphs). `quality.md` keeps the budgets, `phases.md` keeps scope and acceptance.
- **F6.** Fix `docs/spec/architecture.md`: the counts, the tree, rows for `sim` and `bench`, `widgets` in the chain; the chain of `layout.md` too.
- **F7.** Change the Status line of ADR 061 (allowed: Status lines are maintained) to "until the P14 release tag, moved by ADR 099", and its row. The ADR README's step 3 also covers an ADR amended by a later one.
- **F8.** `docs:check` compares the spec with the code (§5, P1): constants, budget limits, D1 schema (`node:sqlite` of Node 24, no new dependency) and, after Q5, the accepted-input table.
- **F9.** `workflow.md` keeps the tool-independent steps; the parameters of a tool go into a note that names the tool and the date it was checked, and are checked at the start of the next design session.
- **F10.** Add `docs/research/README.md` and `docs/archive/README.md`; add `research/` and `reports/` to the Contents table; "Where to find" keeps one row per folder for research; the root README links `docs/README.md` only.
- **F11.** Code comments cite the spec section or the ADR that holds the rule; a plan is cited with its path, `docs/archive/p5-plan.md`. The migrations are applied files and stay as they are (an exception in the check). The spec cites the pull request (#329), which is permanent and links its plan, instead of a plan's D-number.
- **F12.** Q4. Recommended: the guide allows about 20 lines, what two phases needed; the goal stays "one card on one screen".
- **F13.** Fix `quality.md:84` to link the threshold; add "(since P6: on `/about`)" to A19.
- **F14.** `.github/pull_request_template.md` with a checklist: spec, `docs/architecture/`, `README.md`, ADR Status and index, the plan's decision text, the design export.

## 5. Prevention

- **P1. `docs:check` is the one gate for documents.** It already runs in `verify:quick`, in the pre-push hook and on Markdown-only pull requests, so checks of documents there keep the rule of `ci-scope.mjs:11`. It gains, as errors: index checks (P2), references (P3), the size ratchet (F3) and the facts of F8.
- **P2. Indexes are checked.** One row per ADR file; the Status keyword of a row (in force, amended, superseded) matches the file's Status line; each folder of `docs/` with more than one file has a `README.md`; every file of `research/`, `reports/` and `archive/` is linked from its index.
- **P3. References outside Markdown are checked.** A `pN-plan.md` named in a tracked file must exist at that path; a backticked repository path in a maintained document must exist, with an exception list for examples.
- **P4. Planned is not present.** A convention in `docs/README.md`: a check, a budget or a file that does not exist yet is written "planned (Pn)".
- **P5. The closing pull request of a phase sweeps the documents.** The guide lists it: history files, the Status of the ADRs the phase amended, the O-items it answered, the status line of `README.md`.
- **P6. The pull request template** of F14 makes the obligations visible to every author.
- **P7. One ADR records the process change** (threshold `process`, ADR 133): the freshness rule, the single source of figures, the history folder, the gate of P1.

## 6. Steps

Stage 1, now. Step 1 changes `quality.md`, `quality-gates.md` and `README.md`, which P16 PR 10 changes too ("End of P16"): it merges before PR 10 starts, or its fixes go into PR 10. P16 PR 7 changes another row of the ADR index.

1. `docs/fix-discrepancies`: F1, F6, F7, F13, and the figures of F4 in `README.md` and `quality-gates.md`. Markdown only, no ADR.
2. `docs/doc-rules` with the ADR of P7, after Q1–Q4: `AGENTS.md`, `docs/README.md` "Conventions", `phase-plans.md`, `docs/architecture/README.md`, the pull request template (F2, F12, F14, P4, P5).
3. `chore/docs-check`: P1–P3 and the ratchet, with tests (`node --test`, no new dependency). It changes a check of the hooks and CI, so it gets the advisor's review before the push.

Stage 2, after P16 PR 10 is merged:

4. `docs/indexes`: F10.
5. `docs/history`: F4 and F5.
6. `chore/plan-references`: F11 in code comments and metadata; the migrations stay.
7. `chore/docs-facts`: the facts of F8 in `docs:check`; the accepted-input table after Q5.
8. `docs/split-<file>`: one pull request per oversize file, largest first; each updates links, anchors and code comments that name the old path (`git grep docs/spec/<file>`), and shrinks the ratchet's list.

Done when the ratchet's list is empty and `docs:check` prints no warning.

## 7. Open questions

- **Q1. Freshness of descriptive documents.** (a) Follow the code in each pull request (recommended: the practice, and the spec does the same). (b) A snapshot at the end of each phase: `docs/architecture/` stops changing mid-phase and lags the spec.
- **Q2. Where the history goes.** (a) `docs/history/` (recommended). (b) A dated acceptance report per phase in `docs/reports/`, as P5–P9 had in `research/`. (c) It stays in the spec.
- **Q3. The size rule.** (a) The ratchet, measured without table padding (recommended). (b) A higher limit, such as 40 KB, that fails. (c) No size rule.
- **Q4. Card size.** (a) About 20 lines (recommended). (b) 5–10 lines, enforced at review.
- **Q5. The accepted-input table.** (a) Its rows move into a JSON file that the golden test reads and `docs:check` compares with the table. (b) It stays checked by review; it matches today.
- **Q6. The form of the work.** (a) Separate `docs/` and `chore/` pull requests (recommended: no product change). (b) A phase with a plan in the root and a row in [Phases](../spec/phases.md).
