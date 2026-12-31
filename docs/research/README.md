# Research notes

Investigations and measurements that informed a decision, named `YYYY-MM-DD-topic.md`. A note describes the code and the figures of its date and is not rewritten once merged ([Classes of documents](../README.md#classes-of-documents)). What was decided from it is in the [ADRs](../adr/README.md) and the [specification](../spec/README.md): they win.

A new note gets its row here in the pull request that adds it; `pnpm run docs:check` fails without one.

## Learning: the model, the methods, the content

| Question                                                                                                           | Note                                                                                       |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Which kana learning methods beyond recall have evidence?                                                           | [2026-11-21-kana-learning-methods.md](2026-11-21-kana-learning-methods.md)                 |
| Which papers and pages does the note on kana learning methods rest on?                                             | [2026-11-21-kana-learning-methods-sources.md](2026-11-21-kana-learning-methods-sources.md) |
| How do candidate knowledge models do on simulated learners? (P7)                                                   | [2026-11-21-p7-knowledge-model.md](2026-11-21-p7-knowledge-model.md)                       |
| Which planner and memory model hold up across learners? (P7, part 2)                                               | [2026-11-21-p7-knowledge-model-part-2.md](2026-11-21-p7-knowledge-model-part-2.md)         |
| How does the planner hold retention for slow learners, does fitting help, how accurate are forecasts? (P7, part 3) | [2026-11-21-p7-knowledge-model-part-3.md](2026-11-21-p7-knowledge-model-part-3.md)         |
| How should forecasts, task types, katakana, credit to parts and the merge across devices work? (P7, part 4)        | [2026-11-21-p7-knowledge-model-part-4.md](2026-11-21-p7-knowledge-model-part-4.md)         |
| Does FSRS-7 do better than FSRS-6 under the planner A4? (P7, part 5)                                               | [2026-11-21-p7-knowledge-model-part-5.md](2026-11-21-p7-knowledge-model-part-5.md)         |
| Should the good/hard line of answer time adapt to the learner, and how?                                            | [2026-11-25-adaptive-answer-time.md](2026-11-25-adaptive-answer-time.md)                   |
| How many words and phrases can a learner read, and when? (P9 research, part 1)                                     | [2026-11-27-p9-words-content.md](2026-11-27-p9-words-content.md)                           |
| How should the model count the task types of P9, words above all? (P9 research, part 2)                            | [2026-11-27-p9-task-types.md](2026-11-27-p9-task-types.md)                                 |
| Where do words go in a session, when do they start, and how do the P9 task types mix? (P9 research, part 3)        | [2026-11-27-p9-planner.md](2026-11-27-p9-planner.md)                                       |
| Where do the kana sounds come from? Commons, recordings and three synthesis engines compared (O6, P10)             | [2026-12-09-p10-sound-source.md](2026-12-09-p10-sound-source.md)                           |
| Can a designed voice read single kana well enough? Two voices and how they are made (O6, P10)                      | [2026-12-28-p10-kana-voices.md](2026-12-28-p10-kana-voices.md)                             |
| How do the two voices read words and sentences? The trial before part B of P10                                     | [2026-12-30-p10-word-voices.md](2026-12-30-p10-word-voices.md)                             |
| Do the rules of the word session of P13 hold for a learner who forgets meanings?                                   | [2026-12-22-p13-word-meanings.md](2026-12-22-p13-word-meanings.md)                         |
| Which sentences can a learner read after P13, when do they open, and what does their licence ask? (P15)            | [2026-12-26-p15-sentences.md](2026-12-26-p15-sentences.md)                                 |
| Which sentences does the draft of P15 hold, and on which day does each one open?                                   | [2026-12-26-p15-sentences.tsv](2026-12-26-p15-sentences.tsv)                               |
| Which open questions deserve a study after P10, and what does a first look say about each?                         | [2026-12-30-questions-after-p10.md](2026-12-30-questions-after-p10.md)                     |

## Cost: the sync on Cloudflare and the CI runners

| Question                                                                                   | Note                                                               |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| How much CPU time and how many D1 rows does one sync take on Cloudflare? (P5 PR 1)         | [2026-11-16-p5-sync-cpu.md](2026-11-16-p5-sync-cpu.md)             |
| Which variants of the sync were measured after ADR 081?                                    | [2026-11-16-p5-sync-variants.md](2026-11-16-p5-sync-variants.md)   |
| What does the real `/api/sync` cost on Cloudflare? (P5 PR 5)                               | [2026-11-18-p5-sync-endpoint.md](2026-11-18-p5-sync-endpoint.md)   |
| What does sync format 3 cost on Cloudflare? (P7 PR 7)                                      | [2026-11-23-p7-sync-endpoint.md](2026-11-23-p7-sync-endpoint.md)   |
| How fast are the CI runners, and how do the cost gates measure the same on each? (ADR 125) | [2026-11-30-cost-gate-runners.md](2026-11-30-cost-gate-runners.md) |

## Size: the chunks of the client

| Question                                                                                      | Note                                                 |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Is there room in the initial JS and the session chunk for P13 and P15, and what can be freed? | [2026-12-21-initial-js.md](2026-12-21-initial-js.md) |

## Acceptance of a phase

| Question                                              | Note                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| Did P5 meet its sync limits on Cloudflare? (P5 PR 13) | [2026-11-19-p5-acceptance.md](2026-11-19-p5-acceptance.md) |
| Did P7 meet its acceptance criteria? (P7 PR 15)       | [2026-11-23-p7-acceptance.md](2026-11-23-p7-acceptance.md) |
| Did P8 meet its acceptance items? (P8 PR 6)           | [2026-11-25-p8-acceptance.md](2026-11-25-p8-acceptance.md) |
| Did P9 meet its acceptance items? (P9 PR 21)          | [2026-12-04-p9-acceptance.md](2026-12-04-p9-acceptance.md) |
