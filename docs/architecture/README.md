# Architecture of the current code

Nekotype is a keyboard-first web app for learning Japanese kana, engineered around a Non-deterministic Finite Automaton (NFA) romaji engine, fine-grained Preact signals, and strict Feature-Sliced Design (FSD) architecture.

> **Scope.** Describes the code on `main`, also in the middle of a phase ([Phases](../spec/phases.md) says which are closed): the application in `apps/web/src/`, the packages it uses, `packages/engine`, `packages/shared` and `packages/model`, the pure knowledge model and session plan the application loads lazily, the content pipeline `packages/content`, whose generated files are committed into the application's tree and shipped as lazy chunks (the words, the stroke data and the origin kanji), and the API in `apps/api` with its measurement tool `apps/bench`. Where it disagrees with the [MVP specification](../spec/README.md), the specification applies. These files are updated in the pull request that changes the code they describe.

> **Direction.** What each phase changed:
>
> - **P3.** [ADR 058](../adr/058-learning-first.md) made learning the core of the MVP. Since then `/` is the learning screen.
> - **P5.** A signed-in user's data syncs through Pages Functions and D1 ([sync.md](sync.md)).
> - **P6.** [ADR 093](../adr/093-learning-only-words-in-learning.md) removed the typing trainer: the `/type` route, the trainer, its data in the client, the sync and D1, and the content chunks of the build; words came back as part of learning in P9 (ADR 116).
> - **P7.** [ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md) replaced confidence, unlocking and the Leitner boxes with FSRS-6 and a planner over an answer log, which syncs as sync format 3, format 4 since P9, format 5 since P11, format 6 since P13 and format 7 since P10 ([model.md](model.md)).
> - **P8.** `/` became the learning home that shows what the model computes (the reason, the outline, the forecast, what got stronger), and the kana table and the statistics moved to `/progress` ([learn-screens.md](learn-screens.md), [pages.md](pages.md)).
> - **P9.** A session gained words written in kana, the rules of っ and ー, contrast, "hiragana or katakana?", "find the error", build, transfer and the fluency run, feedback that compares after an error and a round of the kana answered wrong; the model plans the whole session (`@nekotype/model/session`, [model-plans.md](model-plans.md)), the log and sync moved to format 4, and the kana details show the stroke order from KanjiVG.
> - **P11.** A learner who knows kana is placed by a test of rows that runs on the session core, offered at the first visit of a track and on `/progress`, and introductions, typed errors and the kana details show a mnemonic for the shape of a kana ([ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md)).
> - **P12.** The words the learner can read with the kana they know are listed on `/`, in the session summary, in the kana details and on `/progress`, each opening its card, and with nothing due a reading session that records nothing offers some of them ([learn-screens.md](learn-screens.md), [learn-session.md](learn-session.md)).
> - **P16.** Fixes from a UX audit: the planner keeps two places for the selected track and the forecast starts from the log ([model-plans.md](model-plans.md)), a session starts with its first event ([entities.md](entities.md)), and the router holds one history entry for what stands over a route, so "Back" closes it ([layout.md](layout.md)).
> - **P13.** The frequent words written in kana are learned with their meanings in a session of their own, started from `/` and from the summary of a kana session; the model keeps the state of each word and plans that session ([model-plans.md](model-plans.md#the-word-session-plan)), and `/progress` and the word card show it ([learn-session.md](learn-session.md), [learn-screens.md](learn-screens.md#the-word-session), [pages.md](pages.md)).
> - **P15.** A reading opens with up to five sentences of Tatoeba made only of learned words, each typed, recalled and compared with its translation; the model says when a sentence is open ([model-plans.md](model-plans.md#the-sentences)), their code is a chunk that only a reading loads ([learn-reading.md](learn-reading.md)), and `/about` credits their authors ([pages.md](pages.md)).

## Contents

| File                                         | Covers                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [layout.md](layout.md)                       | Workspace, FSD layers, import rules, the IndexedDB layer, routing and the shell, styles                        |
| [romaji-model.md](romaji-model.md)           | Strict IME and learner spellings, ー, っ, ん, skip tokens, reading hints                                       |
| [engine.md](engine.md)                       | The matcher: positions, the public API of `packages/engine`                                                    |
| [input.md](input.md)                         | Input sources and `KeyIntent`s; adding an on-screen keyboard                                                   |
| [model.md](model.md)                         | The knowledge model: `packages/model` and its rules, FSRS-6, items, grades, the fold, the statistics, the view |
| [model-plans.md](model-plans.md)             | The planner, the session and placement plans, the reason, the forecast and the outline, the cost of the model  |
| [entities.md](entities.md)                   | The stores of `entities/settings` and `learn`; the content of `entities/prompt`                                |
| [pages.md](pages.md)                         | Progress, the kana details, the word card, the report dialog, about and profile; presentational `shared/ui`    |
| [learn-screens.md](learn-screens.md)         | The learning home, and what a session and its summary draw                                                     |
| [learn-session.md](learn-session.md)         | The core of a session and its mechanics, the placement test, the word session, the chunks                      |
| [learn-reading.md](learn-reading.md)         | The reading session and its sentences                                                                          |
| [learn-sound.md](learn-sound.md)             | The sound of a session: what the core plays, the loading of the files, the switch                              |
| [sync.md](sync.md)                           | The sync engine and the account flows of `features/sync`, `entities/user`, `shared/api`, `requestSync`         |
| [extension-recipes.md](extension-recipes.md) | Adding a kana row, changing the vocabulary, adding a locale                                                    |
| [quality-gates.md](quality-gates.md)         | What `pnpm run verify` runs, the budgets as measured, the e2e tests                                            |

Until November 2026 this was one file, `baseline-v1.md`; older ADRs and plans name it. "Baseline" in the [specification](../spec/README.md) means the v1 code at commit 0f4927d, not these files.
