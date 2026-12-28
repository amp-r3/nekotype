# The reading session

Part of the [architecture description](README.md) of the current code. A reading runs on the core of [learn-session.md](learn-session.md).

## The core of a reading

- The reading session (P12 PR 8) starts with `startReading(words, sentences)`. It plays `createReadingPlan({ words, rng })` (`model/reading-plan.ts`: `READ_WORDS` = 20 words at random, none twice, then the round of the kana read wrong, at most `ROUND_MAX`; it reads nothing of the model's state), or with sentences the plan of their kit, below. `size` of either is the total.
- **The sandbox.** The core hands the mechanics `sandboxStore(store, verdictOf)` (`model/sandbox.ts`) in place of the store: it reads the view, the model's state and the statistics, gives the verdicts of the events the store would write and writes none, so the log, the intervals of K, the streak and the counters stay. `startReading` takes no `forecastBefore` and asks for no sync.
- **The end.** The plan's end, or Leave once a word is read or a translation shown (an answer being recorded settles first), sets the phase `read` with `read` (`Read`): the `words` in the order read, each with its item and whether a kana of it was read wrong, and the `sentences`. Leave before the first of either is a return to `idle`. `ui/session-reading.tsx` (`ReadingEndScreen`, in the session runtime chunk) draws it, never the summary; a kind of which nothing was read is left out. `lib/use-enter-key.ts` (Enter as the primary action) and `ui/session-figure.tsx` are shared by the end screens.
- **The start.** `openReading()` of the runtime loads the index of each track with a kana introduced, leaves out one that fails and the words of `heldNow` ([Loading a session](learn-session.md#loading-a-session)), and gives `{ session, words, sentences }`, or null with no word to read: the home then says the load failed. `sentences` is the kit of those to read now, picked last, since picking may start the list of those read over; null with none, or when their code, strings or data did not load. `session.reading` gives the screen the name of its line and the line of the round.

## The sentences

- **The kit** (`SentenceKit`) is what only the sentences need, as `WordKit` is for a word session: `plan`, `build` and `end`. `openSentenceKit(sentences, state, now)` of `model/sentences.ts` picks the sentences (`pickSentences`) and makes it, null with none; it is good for one reading. The core imports its types only.
- **The plan** gives the sentences, then the words of `createReadingPlan`, fewer by as many. After the last word it settles the round once: the kana read wrong, then the sentences answered `not yet`. `roundSize` and `roundCount` count both, `roundKana` the kana alone, so the screen of the round knows how many sentences come back (`sentencesBack` of `ui/session-screen.tsx`).
- **The steps** stand under one number. `build` gives a `sentence` view of the `step` `type`, on the stream of a word (`readingRun`); its `Judged` holds one screen, `recall`, with the marks of every error, and `then` the view of the step `answer`, whose run takes `choose(0)`, `not yet`, and `choose(1)`, `got it`, and nothing else. A line needs no key for a mark at its end: the engine passes over it.
- **The guards.** `HeldScreen.guarded` makes `advance()` do nothing in the first `MEANING_GUARD_MS` of the recall; `advance(true)`, which Enter and the button `show the translation` call, sets a timer that goes on when they end (design decision 260). The run of the answer has a guard of its own, which keeps nothing. `Judged.now` brings the next task without `ANSWER_PAUSE_MS`.
- **What is kept.** A sentence is in `end()` once its translation is attached, `unclear` while its last answer is `not yet`. It is read (`addReadId` of `lib/read-sentences.ts`) after `got it`, or after either answer in the round, written in the deferred record.

## The screens of a sentence

The three steps are props of the same `KanaTask`, kind `word` (P15 PR 6, design decisions 247–249, 253, 257). `sentenceView(task, screen, coarse)` of `ui/session-sentences.tsx` gives them with the labels, what the live region says and the item of the report; `ui/session-screen.tsx` asks for it through `sentencesUi()`, since the chunk is not of the runtime.

- **The line** is `KanaLine`: one group per word, split at the spaces, each with its kana over its reading. A token is `WordToken` of `shared/ui/kana-word.tsx`, as in a word, and keeps its number in the stream, the space too, so the controller moves the caret and the buffer as it does there. A line is one row at every width, and the place of the readings is kept while it is typed.
- **The recall** has a dim line in place of the translation. A wrong kana is marked here and with the translation, with no comparison under the card; its promise stands in the recall alone.
- **The translation** has its lines in the order forms, note, particles, `SentenceAnswers` as the options of the task (`options.answers`) and the report alone in `foot`. The task counts as `held`, but Enter, Space, Esc and a click on the card do nothing.
- **The answers** are the digits 1 and 2 or the two cards (`OptionCard`, `meaning`), always `idle`, since neither is right or wrong. After a digit `use-session-input.ts` gives the field the focus back, since it may be on the page after a selection of the text.
- **The live region** says the step: the ask with the line, the reading by word with the recall and its key, then the translation, its lines and the two answers. On a touch screen it names no keys.
- **The heights.** In `session.css` the stage of a line has one height through the three steps from 640px, so the cards under it stand in one place; below it the readings and the gaps are smaller, so that a line fits 360px and the step with three lines the 280px above a keyboard. There the task of the answers (`nk-task--answers`) is a grid whose last row holds the report and the cards: `nk-task__card` and `nk-task__foot` are `display: contents` and have no box to measure.

## The round and the end with sentences

Both take what only sentences need from `sentencesUi()` (P15 PR 8, design decisions 250, 251).

- **The round's screen** is the `break` of a session. With sentences `roundText(count)` gives its title, their number and the last line, the session line counts tasks (`words.tasks`), and on a phone the cat gives way to the kana.
- **The end** joins `sentenceCount` with the number of words and draws `SentenceList` over the tiles. Its rows are no buttons, so `not clear yet` is written beside the bar (`nk-read__key`): a tooltip would not open from the keyboard.
