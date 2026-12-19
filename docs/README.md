# Documentation

Start here. Each folder has its own `README.md` with an index.

| Folder                                        | Contents                                             | Status                                    |
| --------------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| [spec/](spec/README.md)                       | MVP specification, one file per area                 | Normative: wins over every other document |
| [design/](design/README.md)                   | Design system: tokens, components, assets            | Visual reference; the spec wins           |
| [adr/](adr/README.md)                         | Architecture decision records, one file per decision | Append-only log                           |
| [architecture/](architecture/README.md)       | Architecture of the current code                     | Describes the code on `main`              |
| [guides/](guides/phase-plans.md)              | How-to instructions                                  | Maintained with the process it describes  |
| [archive/](archive/v1-implementation-plan.md) | Historical documents                                 | Not maintained; kept for context          |

## Where to find

| Question                                                                                                           | Go to                                                                                                |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| What does the MVP include and what changes from v1?                                                                | [spec/README.md](spec/README.md)                                                                     |
| Which romaji inputs are accepted? How does the engine work?                                                        | [spec/engine.md](spec/engine.md)                                                                     |
| How are answer time and confidence computed?                                                                       | [spec/metrics.md](spec/metrics.md)                                                                   |
| Monorepo layout and dependency rules                                                                               | [spec/architecture.md](spec/architecture.md)                                                         |
| Input source, text stream, hot path, keyboard                                                                      | [spec/frontend.md](spec/frontend.md)                                                                 |
| Learning: unlocking, sessions, reviews, Leitner boxes                                                              | [spec/learning.md](spec/learning.md)                                                                 |
| Word and phrase sources, licences, attribution                                                                     | [spec/content.md](spec/content.md)                                                                   |
| IndexedDB, sync batches, merge rules                                                                               | [spec/storage-sync.md](spec/storage-sync.md)                                                         |
| API, D1 schema, auth, free-tier limits                                                                             | [spec/backend.md](spec/backend.md)                                                                   |
| Size and latency budgets, tests, CI                                                                                | [spec/quality.md](spec/quality.md)                                                                   |
| What is built in which phase, and acceptance criteria                                                              | [spec/phases.md](spec/phases.md)                                                                     |
| What comes after the MVP?                                                                                          | [spec/backlog.md](spec/backlog.md)                                                                   |
| What did a benchmark or investigation find? (P5 sync CPU)                                                          | [research/2026-11-16-p5-sync-cpu.md](research/2026-11-16-p5-sync-cpu.md)                             |
| What does the real `/api/sync` cost on Cloudflare? (P5 PR 5)                                                       | [research/2026-11-18-p5-sync-endpoint.md](research/2026-11-18-p5-sync-endpoint.md)                   |
| Which variants of the sync were measured after ADR 081?                                                            | [research/2026-11-16-p5-sync-variants.md](research/2026-11-16-p5-sync-variants.md)                   |
| Did P5 meet its sync limits on Cloudflare? (P5 PR 13)                                                              | [research/2026-11-19-p5-acceptance.md](research/2026-11-19-p5-acceptance.md)                         |
| What does sync format 3 cost on Cloudflare? (P7 PR 7)                                                              | [research/2026-11-23-p7-sync-endpoint.md](research/2026-11-23-p7-sync-endpoint.md)                   |
| Did P7 meet its acceptance criteria? (P7 PR 15)                                                                    | [research/2026-11-23-p7-acceptance.md](research/2026-11-23-p7-acceptance.md)                         |
| Did P8 meet its acceptance items? (P8 PR 6)                                                                        | [research/2026-11-25-p8-acceptance.md](research/2026-11-25-p8-acceptance.md)                         |
| Should the good/hard line of answer time adapt to the learner, and how?                                            | [research/2026-11-25-adaptive-answer-time.md](research/2026-11-25-adaptive-answer-time.md)           |
| How many words and phrases can a learner read, and when? (P9 research, part 1)                                     | [research/2026-11-27-p9-words-content.md](research/2026-11-27-p9-words-content.md)                   |
| How should the model count the task types of P9, words above all? (P9 research, part 2)                            | [research/2026-11-27-p9-task-types.md](research/2026-11-27-p9-task-types.md)                         |
| Where do words go in a session, when do they start, and how do the P9 task types mix? (P9 research, part 3)        | [research/2026-11-27-p9-planner.md](research/2026-11-27-p9-planner.md)                               |
| How fast are the CI runners, and how do the cost gates measure the same on each? (ADR 125)                         | [research/2026-11-30-cost-gate-runners.md](research/2026-11-30-cost-gate-runners.md)                 |
| Did P9 meet its acceptance items? (P9 PR 21)                                                                       | [research/2026-12-04-p9-acceptance.md](research/2026-12-04-p9-acceptance.md)                         |
| Where do the kana sounds come from? Commons, recordings and three synthesis engines compared (O6, P10)             | [research/2026-12-09-p10-sound-source.md](research/2026-12-09-p10-sound-source.md)                   |
| Which kana learning methods beyond recall have evidence?                                                           | [research/2026-11-21-kana-learning-methods.md](research/2026-11-21-kana-learning-methods.md)         |
| How do candidate knowledge models do on simulated learners? (P7)                                                   | [research/2026-11-21-p7-knowledge-model.md](research/2026-11-21-p7-knowledge-model.md)               |
| Which planner and memory model hold up across learners? (P7, part 2)                                               | [research/2026-11-21-p7-knowledge-model-part-2.md](research/2026-11-21-p7-knowledge-model-part-2.md) |
| How does the planner hold retention for slow learners, does fitting help, how accurate are forecasts? (P7, part 3) | [research/2026-11-21-p7-knowledge-model-part-3.md](research/2026-11-21-p7-knowledge-model-part-3.md) |
| How should forecasts, task types, katakana, credit to parts and the merge across devices work? (P7, part 4)        | [research/2026-11-21-p7-knowledge-model-part-4.md](research/2026-11-21-p7-knowledge-model-part-4.md) |
| Does FSRS-7 do better than FSRS-6 under the planner A4? (P7, part 5)                                               | [research/2026-11-21-p7-knowledge-model-part-5.md](research/2026-11-21-p7-knowledge-model-part-5.md) |
| What causes each finding of the UX audit of 2026-12-13?                                                            | [reports/2026-12-14-ux-audit-causes.md](reports/2026-12-14-ux-audit-causes.md)                       |
| What is wrong with the documentation and how it is kept, and what to change? (audit of 2026-12-16)                 | [reports/2026-12-16-docs-audit-plan.md](reports/2026-12-16-docs-audit-plan.md)                       |
| What does the interface look like? Tokens, components, logo                                                        | [design/README.md](design/README.md)                                                                 |
| How is the design changed? Design sessions, the workbench artifact, the export                                     | [design/workflow.md](design/workflow.md)                                                             |
| Why was something decided?                                                                                         | [spec/decisions.md](spec/decisions.md) (A-items), then [adr/](adr/README.md)                         |
| How the current code is structured                                                                                 | [architecture/README.md](architecture/README.md)                                                     |
| Licences of the code, brand and fonts                                                                              | [../NOTICE.md](../NOTICE.md), [../BRAND.md](../BRAND.md)                                             |
| Setup, scripts, git hooks, deployment                                                                              | [../README.md](../README.md)                                                                         |
| How is a phase plan written, and how does an executor work from it?                                                | [guides/phase-plans.md](guides/phase-plans.md)                                                       |
| Rules for AI agents                                                                                                | [../AGENTS.md](../AGENTS.md)                                                                         |

## Decision logs

Decisions are recorded in three places, by where they were made. Each has its own numbering; cite an item with its prefix or its log's name, so the numbers never clash.

| Log                                                           | Cited as                    | Holds                                                                                       |
| ------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------- |
| [spec/README.md](spec/README.md), "Changes from the baseline" | D1…                         | What the MVP changes in the v1 code                                                         |
| [spec/decisions.md](spec/decisions.md)                        | A1… (decisions), O1… (open) | Decisions taken while writing the spec, and questions still open                            |
| [adr/](adr/README.md)                                         | ADR 001…                    | Decisions taken during implementation that meet its threshold (ADR 133)                     |
| [design/source/decisions.md](design/source/decisions.md)      | design decision 1…          | How each design question was resolved; exported from the design artifact, never edited here |

- A new decision is an ADR only when it meets a test of [When to write an ADR](adr/README.md#when-to-write-an-adr): hard to reverse, a change of structure, a constraint on later work, an external commitment, the process or the product. When it changes a requirement, the spec changes in the same pull request and gets a one-line A-item that links the ADR (as A46 links [ADR 078](adr/078-user-stats-targeted-updates.md)); an open question becomes an O-item and moves to "Resolved items" when answered.
- Any other decision lives beside what it changes ([ADR 133](adr/133-a-threshold-for-adrs.md)). A rule of the app or the model is the spec item, with its reason in a sentence or two; the pull request description holds the alternatives and the figures.
- A design decision stays in the design log, and the spec cites it where it changes a requirement. It gets an ADR only when it meets the threshold, as [ADR 080](adr/080-design-system-clean-up.md) does for design decision 125.
- Where two logs disagree, the spec wins, then the newest ADR.

## Conventions

The reasons are in [ADR 138](adr/138-how-the-documentation-is-kept.md). "Planned (audit, step n)" below means a step of the [documentation audit's plan](reports/2026-12-16-docs-audit-plan.md#6-steps).

### Files and folders

- File and folder names are lowercase kebab-case. A folder with more than one file has a `README.md` index.
- One topic per file. A file that reaches the limit of its class is split, and the folder index is updated.
- New kinds of documents get their own folder, created when the first document appears:
  - `guides/` — how-to instructions (adding a kana row, running the content pipeline, releasing);
  - `research/` — investigations and benchmarks that informed a decision;
  - `reports/` — point-in-time reports, such as state audits. Name them `YYYY-MM-DD-topic.md`;
  - `history/` — planned (audit, step 6): how each phase closed and what it measured.
- When a document stops being maintained, move it to `archive/` and add a note at the top saying what replaced it.
- The working plan of a phase is `pN-plan.md` in the repository root, outside `docs/`. Contracts stay in the spec and the code, and the plan links them. Where it and the spec disagree, the spec wins. How it is written, worked from and closed: [guides/phase-plans.md](guides/phase-plans.md).

### Content

- **Link instead of copying:** a fact lives in one place. A figure that a script computes (a bundle size, a word count) is not copied into a maintained document: link the script or the generated file.
- **Documents follow the code.** The spec changes in the pull request that changes the behaviour; `README.md` and `architecture/` describe the code on `main` and change in the pull request that changes it.
- **Planned is not present.** A check, a budget or a file that does not exist yet is written "planned (Pn)", with the phase that brings it, never in the present tense alone.
- **The spec says what is required now.** How a phase closed and what it measured is history.

### Classes of documents

| Class      | Files                                                                            | Held to                                                                                      |
| ---------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Maintained | Every Markdown file not named below                                              | Links; at most 20 KB; no long block; paths in backticks exist                                |
| History    | `docs/history/`, planned (audit, step 6)                                         | The limits of a maintained file; append-only: a wrong figure gets a dated correction line    |
| Log        | `docs/adr/` with its index                                                       | Links; a record changes only in its Status line                                              |
| Dated      | `docs/research/`, `docs/reports/`                                                | Links; not split or rewritten once merged, except a plan inside a report until its last step |
| Archived   | `docs/archive/`; a phase plan in the root has the same limits while it is in use | Links                                                                                        |
| Generated  | `packages/content/audit-*.md`; `docs/design/source/`                             | Links; `docs/design/source/` is not checked at all                                           |

- The size is measured without the padding Prettier adds to tables.
- A long block is a paragraph, a list item or a table cell of more than 1,000 characters, its wrapped lines joined and the text of inline code not counted. Split it into a list.
- The closing pull request of a phase adds its column to `docs/history/budgets.md` and writes its `docs/history/pN.md`; nothing else there is rewritten.

### The check

`pnpm run docs:check` (`scripts/check-docs.mjs`, its rules and their tests beside it) is the one gate for documents. It runs in `verify:quick`, in the pre-push hook and in CI, on pull requests that change only Markdown too.

It **fails** on:

- a relative link whose file or `#anchor` does not exist;
- an `AGENTS.md` over 100 lines;
- an ADR without exactly one row in its index, with a number already taken, without a Status line (from 133 on), with two of them, or with a Status that the row contradicts (in force, amended, superseded);
- a file of `research/`, `reports/` or `archive/` that the folder's index, once it has one, does not link;
- a maintained file over 20 KB or with a long block, unless `scripts/docs-debt.json` lists it;
- a path in backticks in a maintained document that names no tracked file or folder. The path may be shortened (`model/log.ts`); a line that says "planned (Pn)" is skipped, and any other path that is not in the repository on purpose goes into the exceptions of `scripts/docs-rules.mjs`.

`scripts/docs-debt.json` holds the files that broke the limits when the check began to fail: for each, its size (`bytes`, without table padding; 0 once it is within the limit), its number of long blocks (`longBlocks`) and the `step` of the audit's plan that removes it. A figure must match what the file measures now:

- a listed file that grows or gains a long block fails: shorten it in the same change, or split it first;
- a listed file that shrinks fails until its entry is lowered to the figure in the message, or removed once the file is within the limits;
- no file is added to the list and no figure is raised: the check cannot see this, so the review rejects it. The last split removes the list and the code that reads it.

It **reports**, without failing, what still has old breaches. Each becomes an error in the step that clears them:

- a folder of `docs/` with more than one file and no `README.md` (step 5);
- a phase plan named, in the code or in a maintained document, by a path where it no longer is (step 8). The applied D1 migrations are left as they are.

**Planned:** the spec's constants, budgets and D1 schema against the code (step 9).
