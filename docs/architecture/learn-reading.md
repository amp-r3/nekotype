# The reading session

Part of the [architecture description](README.md) of the current code. A reading runs on the core of [learn-session.md](learn-session.md).

## The core of a reading

- The reading session (P12 PR 8) starts with `startReading(words, sentences)`. It plays `createReadingPlan({ words, rng })` (`model/reading-plan.ts`: `READ_WORDS` = 20 words at random, none twice, then the round of the kana read wrong, at most `ROUND_MAX`; it reads nothing of the model's state), or with sentences the plan of their kit, below. `size` of either is the total.
- **The sandbox.** The core hands the mechanics `sandboxStore(store, verdictOf)` (`model/sandbox.ts`) in place of the store: it reads the view, the model's state and the statistics, gives the verdicts of the events the store would write and writes none, so the log, the intervals of K, the streak and the counters stay. `startReading` takes no `forecastBefore` and asks for no sync.
- **The end.** The plan's end, or Leave once a word is read or a translation shown (an answer being recorded settles first), sets the phase `read` with `read` (`Read`): the `words` in the order read, each with its item and whether a kana of it was read wrong, and the `sentences`. Leave before the first of either is a return to `idle`. `ui/session-reading.tsx` (`ReadingEndScreen`, in the session runtime chunk) draws it, never the summary. `lib/use-enter-key.ts` (Enter as the primary action) and `ui/session-figure.tsx` are shared by the end screens.
- **The start.** `openReading()` of the runtime loads the index of each track with a kana introduced, leaves out one that fails and the words of `heldNow` ([Loading a session](learn-session.md#loading-a-session)), and gives `{ session, words, sentences }`, or null with no word to read: the home then says the load failed. `sentences` is null: the kit comes with P15 PR 8, planned (P15). `session.reading` gives the screen the name of its line and the line of the round.

## The sentences

Built without a way in: no reading has a kit yet, and no screen draws a sentence, planned (P15).

- **The kit** (`SentenceKit`) is what only the sentences need, as `WordKit` is for a word session: `plan`, `build` and `end`. `openSentenceKit(sentences, state, now)` of `model/sentences.ts` picks the sentences (`pickSentences`) and makes it, null with none; it is good for one reading. The core imports its types only.
- **The plan** gives the sentences, then the words of `createReadingPlan`, fewer by as many. After the last word it settles the round once: the kana read wrong, then the sentences answered `not yet`. `roundSize` and `roundCount` count both, `roundKana` the kana alone, so the screen of the round knows how many sentences come back.
- **The steps** stand under one number. `build` gives a `sentence` view of the `step` `type`, on the stream of a word (`readingRun`); its `Judged` holds one screen, `recall`, with the marks of every error, and `then` the view of the step `answer`, whose run takes `choose(0)`, `not yet`, and `choose(1)`, `got it`, and nothing else. A line needs no key for a mark at its end: the engine passes over it.
- **The guards.** `HeldScreen.guarded` makes `advance()` do nothing in the first `MEANING_GUARD_MS` of the recall; the run of the answer has its own. `Judged.now` brings the next task without `ANSWER_PAUSE_MS`.
- **What is kept.** A sentence is in `end()` once its translation is attached, `unclear` while its last answer is `not yet`. It is read (`addReadId` of `lib/read-sentences.ts`) after `got it`, or after either answer in the round, written in the deferred record.
