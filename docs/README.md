# Documentation

Start here. Each folder with more than one file has its own `README.md` with an index.

| Folder                                  | Contents                                             | Status                                    |
| --------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| [spec/](spec/README.md)                 | MVP specification, one file per area                 | Normative: wins over every other document |
| [design/](design/README.md)             | Design system: principles, guides, tokens, assets    | Maintained; the spec wins                 |
| [adr/](adr/README.md)                   | Architecture decision records, one file per decision | Append-only log                           |
| [architecture/](architecture/README.md) | Architecture of the current code                     | Describes the code on `main`              |
| [guides/](guides/README.md)             | How-to instructions                                  | Maintained with the process it describes  |
| [history/](history/README.md)           | Closed phases: scope, how each closed, figures       | Append-only                               |
| [research/](research/README.md)         | Investigations and measurements behind decisions     | Dated: not rewritten once merged          |
| [reports/](reports/README.md)           | Audits of the product and the repository             | Dated: not rewritten once merged          |
| [archive/](archive/README.md)           | Closed phase plans and other historical documents    | Not maintained; kept for context          |

## Where to find

| Question                                                                                            | Go to                                                                        |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| What does the MVP include and what changes from v1?                                                 | [spec/README.md](spec/README.md)                                             |
| Which romaji inputs are accepted? How does the engine work?                                         | [spec/engine.md](spec/engine.md)                                             |
| How are answer time, accuracy and grades computed? What does the log hold?                          | [spec/metrics.md](spec/metrics.md)                                           |
| Monorepo layout and dependency rules                                                                | [spec/architecture.md](spec/architecture.md)                                 |
| Which screens are there? The navigation, "Back", the profile                                        | [spec/navigation.md](spec/navigation.md)                                     |
| Input source, hot path, keyboard, loading                                                           | [spec/frontend.md](spec/frontend.md)                                         |
| Learning: unlocking, memory, sessions, tasks, the placement test, the home                          | [spec/learning.md](spec/learning.md), which links the rest                   |
| The progress screen, the kana details, the word card                                                | [spec/progress.md](spec/progress.md)                                         |
| Which words are selected, and their meanings                                                        | [spec/content-selection.md](spec/content-selection.md)                       |
| Word sources, licences, attribution                                                                 | [spec/content.md](spec/content.md)                                           |
| IndexedDB, sync batches, merge rules                                                                | [spec/storage-sync.md](spec/storage-sync.md)                                 |
| API, D1 schema, auth, free-tier limits                                                              | [spec/backend.md](spec/backend.md)                                           |
| Size and latency budgets, tests, CI                                                                 | [spec/quality.md](spec/quality.md)                                           |
| What is built in which phase? What must the open ones meet?                                         | [spec/phases.md](spec/phases.md)                                             |
| The sentences of a reading: which, when they open, their steps                                      | [spec/learning-sentences.md](spec/learning-sentences.md)                     |
| What will sound, and how are kana and words asked by ear?                                           | [spec/learning-sound.md](spec/learning-sound.md)                             |
| How is P10 split into pull requests, and which decisions does it take for them?                     | [../p10-plan.md](../p10-plan.md)                                             |
| What comes after the MVP?                                                                           | [spec/backlog.md](spec/backlog.md)                                           |
| What did a closed phase have to meet, how did it close, what did the budgets measure?               | [history/README.md](history/README.md)                                       |
| What did a benchmark, a simulation or an investigation find? Did a phase meet its acceptance items? | [research/README.md](research/README.md)                                     |
| What did an audit find?                                                                             | [reports/README.md](reports/README.md)                                       |
| What was the plan of a closed phase?                                                                | [archive/README.md](archive/README.md)                                       |
| What does the interface look like? Tokens, components, logo                                         | [design/README.md](design/README.md)                                         |
| How is the design changed? Design sessions, the workbench, the build from the app                   | [design/workflow.md](design/workflow.md)                                     |
| Why was something decided?                                                                          | [spec/decisions.md](spec/decisions.md) (A-items), then [adr/](adr/README.md) |
| Which questions are still open?                                                                     | [spec/open-items.md](spec/open-items.md) (O-items)                           |
| How the current code is structured                                                                  | [architecture/README.md](architecture/README.md)                             |
| Licences of the code, brand and fonts                                                               | [../NOTICE.md](../NOTICE.md), [../BRAND.md](../BRAND.md)                     |
| Setup, scripts, git hooks                                                                           | [guides/development.md](guides/development.md)                               |
| How is it deployed? One-time setup, secrets, manual deploy                                          | [guides/deployment.md](guides/deployment.md)                                 |
| How is a phase plan written, and how does an executor work from it?                                 | [guides/phase-plans.md](guides/phase-plans.md)                               |
| Rules for AI agents                                                                                 | [../AGENTS.md](../AGENTS.md)                                                 |

## Decision logs

Decisions are recorded by where they were made. Each log has its own numbering; cite an item with its prefix or its log's name, so the numbers never clash.

| Log                                                           | Cited as           | Holds                                                                                                                          |
| ------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| [spec/README.md](spec/README.md), "Changes from the baseline" | D1…                | What the MVP changes in the v1 code                                                                                            |
| [spec/decisions.md](spec/decisions.md)                        | A1…                | Decisions taken while writing the spec                                                                                         |
| [spec/open-items.md](spec/open-items.md)                      | O1…                | Questions still open, and the resolved ones                                                                                    |
| [adr/](adr/README.md)                                         | ADR 001…           | Decisions taken during implementation that meet its threshold (ADR 133)                                                        |
| [archive/design-decisions.md](archive/design-decisions.md)    | design decision 1… | How each design question was resolved until 2026-12-29; closed ([ADR 142](adr/142-the-design-system-is-built-from-the-app.md)) |

- A new decision is an ADR only when it meets a test of [When to write an ADR](adr/README.md#when-to-write-an-adr): hard to reverse, a change of structure, a constraint on later work, an external commitment, the process or the product. When it changes a requirement, the spec changes in the same pull request and gets a one-line A-item that links the ADR (as A56 links [ADR 128](adr/128-errors-and-romaji-inside-a-word.md)); an open question becomes an O-item and moves to "Resolved items" when answered. A superseded A-item moves to the history of the phase that replaced it.
- Any other decision lives beside what it changes ([ADR 133](adr/133-a-threshold-for-adrs.md)). A rule of the app or the model is the spec item, with its reason in a sentence or two; the pull request description holds the alternatives and the figures.
- A design rule lives in the spec, when it is behaviour, or in the [design texts](design/workflow.md#the-texts), and changes in its place; the variants not taken stay in the pull request. It gets an ADR only when it meets the threshold. The numbers of the closed log stay valid as references.
- Where two logs disagree, the spec wins, then the newest ADR.

## Conventions

The reasons are in [ADR 138](adr/138-how-the-documentation-is-kept.md).

### Files and folders

- File and folder names are lowercase kebab-case. A folder with more than one file has a `README.md` index.
- One topic per file. A file that reaches the limit of its class is split, and the folder index is updated.
- New kinds of documents get their own folder, created when the first document appears:
  - `guides/` — how-to instructions (adding a kana row, running the content pipeline, releasing);
  - `research/` — investigations and benchmarks that informed a decision;
  - `reports/` — point-in-time reports, such as state audits. Name them `YYYY-MM-DD-topic.md`;
  - `history/` — what each closed phase had to deliver, how it closed and what it measured.
- When a document stops being maintained, move it to `archive/`, add a note at the top saying what replaced it and a row to the [index](archive/README.md).
- The working plan of a phase is `pN-plan.md` in the repository root, outside `docs/`. Contracts stay in the spec and the code, and the plan links them. Where it and the spec disagree, the spec wins. How it is written, worked from and closed: [guides/phase-plans.md](guides/phase-plans.md).

### Content

- **Link instead of copying:** a fact lives in one place. A figure that a script computes (a bundle size, a word count) is not copied into a maintained document: link the script or the generated file.
- **Documents follow the code.** The spec changes in the pull request that changes the behaviour; `README.md` and `architecture/` describe the code on `main` and change in the pull request that changes it.
- **A closed plan is not a source.** The spec cites the pull request that brought a rule (#329), not a decision of a phase plan by its number. The code cites the section of the spec or the ADR that holds the rule, and a plan by its path (`docs/archive/p5-plan.md`) only where nothing else holds it.
- **Planned is not present.** A check, a budget or a file that does not exist yet is written "planned (Pn)", with the phase that brings it, never in the present tense alone.
- **The spec says what is required now.** How a phase closed and what it measured is history.

### Classes of documents

| Class      | Files                                                                                               | Held to                                                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Maintained | Every Markdown file not named below                                                                 | Links; at most 20 KB; no long block; paths in backticks exist. The [design texts](design/workflow.md#the-texts) have smaller limits |
| History    | `docs/history/`                                                                                     | The limits of a maintained file; append-only: a wrong figure gets a dated correction line                                           |
| Log        | `docs/adr/` with its index                                                                          | Links; a record changes only in its Status line                                                                                     |
| Dated      | `docs/research/`, `docs/reports/`, without their indexes                                            | Links; not split or rewritten once merged, except a plan inside a report until its last step                                        |
| Archived   | `docs/archive/`, without its index; a phase plan in the root has the same limits while it is in use | Links                                                                                                                               |
| Generated  | `packages/content/audit-*.md`                                                                       | Links                                                                                                                               |

- The size is measured without the padding Prettier adds to tables.
- A long block is a paragraph, a list item or a table cell of more than 1,000 characters, its wrapped lines joined and the text of inline code not counted. Split it into a list.
- The closing pull request of a phase adds its column to `docs/history/budgets.md`, writes its `docs/history/pN.md`, which takes the entry of the phase from `docs/spec/phases.md` and the decisions it superseded from `docs/spec/decisions.md`, and adds the row of the [index](history/README.md); nothing else there is rewritten.

### The check

`pnpm run docs:check` (`scripts/check-docs.mjs`, its rules and their tests beside it) is the one gate for documents. It runs in `verify:quick`, in the pre-push hook and in CI, on pull requests that change only Markdown too.

It **fails** on:

- a relative link whose file or `#anchor` does not exist;
- an `AGENTS.md` over 100 lines;
- an ADR without exactly one row in its index, with a number already taken, without a Status line (from 133 on), with two of them, or with a Status that the row contradicts (in force, amended, superseded);
- a folder of `docs/` with more than one file and no `README.md`;
- a file of `history/`, `research/`, `reports/` or `archive/` that the folder's index, when it has one, does not link;
- a maintained file over 20 KB or with a long block: shorten it, or split it by topic;
- a design text over [its limit](design/workflow.md#the-texts), with Russian in a guide, a link, or the number of a design decision;
- a path in backticks in a maintained document that names no tracked file or folder. The path may be shortened (`model/log.ts`); a line that says "planned (Pn)" is skipped, and any other path that is not in the repository on purpose goes into the exceptions of `scripts/docs-rules.mjs`;
- a phase plan named, in the code or in a maintained document, by a path where it no longer is. The applied D1 migrations are left as they are;
- a fact of the spec that the code contradicts (`scripts/docs-facts.mjs`):
  - a constant that a maintained document, the history aside, gives with its value, written as `SESSION_TASKS` = 30, `CHOICE_OPTIONS` − 1 = 3 or `REPLAN_MS` (60 s), and that has another value in the code or is not there. Only these three forms are read: give the value of a constant in one of them;
  - a limit in the table of [Budgets](spec/quality.md#budgets) that is not the one of `check-budget.mjs`, or of `deploy.yml` for the time of the checks, or a row of the table that is gone;
  - a table or an index of the [D1 schema](spec/backend.md#d1-schema) that differs from what the migrations leave.

The table of accepted input in [Input engine rules](spec/engine.md) is compared with its golden tests by review only.
