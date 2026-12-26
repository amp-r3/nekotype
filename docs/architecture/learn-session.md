# The learning session: the core and its mechanics

Part of the [architecture description](README.md) of the current code. The sessions of `pages/learn`: the model and the runtime. What they draw is in [learn-screens.md](learn-screens.md).

## The core

- `model/session.ts` is the core of a session (P9 PR 15): `createLearnSession(deps)` (`Clock`, `Scheduler`, `Rng`, the learn store, `AudioProvider`, the track's `words` and their `items` by text, and the `features` the screen draws, `SESSION_FEATURES` of `lib/constants.ts`).
- It plays the session plan of `@nekotype/model/session` (`createSessionPlan`, A54), asking it for a task with `{ state: liveModelState(), stats: stats() }` when the task is shown (from `start()`, the pause, Enter, Space, a click or `start`), never from a key handler.
- The core holds the phases (`task`, `answered`, `waiting`), the deferred record, the held answer, the ticks (`misses`, and `roundMisses` numbered within the round), the two screens of their own (a `break` view: `plan.roundKana` when the plan gives the round's first task, `plan.seen` when it gives the closing word, which waits behind it), the summary, and the `end` event after the round.
- How a task takes its answer is its mechanic's:
  - `model/typed.ts` (one kana typed: an introduction, which takes only the romaji it shows, and a recall);
  - `model/stream.ts` (a word typed token by token, a rule introduction on its example, P9 PR 17, and the fluency run, PR 20);
  - `model/choice.ts` (an option picked: a recognition, a contrast, hiragana or katakana? and find the error, P9 PR 18; one `pickRun` takes the pick and each kind gives its own `settle`: its event and what it shows).
- An introduction of either kind is `model/introduction.ts`.
- A recall's record holds its rejected keys, at most 9, and `hint` when the romaji was revealed; both outlive a restart of the task.
- `start()` writes the `start` event; the end of the session, after the round, writes `end` and asks for a sync; leaving early, in the round too, writes no `end`.
- `lib` holds the distractors (introduced kana only), the summary (introduced, learned, faster, slower, confused, from two `LearnView`s, with the state each new or learned kana has at the end, and the `ForecastChange` type) and the hook binding the session to the input source.
- ADR 015 keeps the session in the page, which is its only consumer.

## Between the core and a mechanic

The types are in `model/session.ts`. A mechanic imports only types from it, so the modules have no cycle of values.

### Building a task

- The core gives the plan's task to each mechanic's builder in turn, `typedTask(task, ctx)`, `streamTask(task, ctx)`, then `choiceTask(task, ctx)` (a word session asks its kit, below); the first that draws the kind returns a `BuiltTask`, the `TaskView` the screen shows and the `TaskRun` that takes its input, and the others return null.
- `ctx` (`TaskContext`) holds the task's place in the session line (`n`, `round`), the clock, the rng, the strictness and the learn view when the task is shown, the words' `items`, `clearReveal` (the caret of a stream went on, so the romaji shown is not the next token's) and `answered`.
- A later kind adds its case to its mechanic's builder, its view to `TaskView` and its feature to `SESSION_FEATURES`; a new mechanic adds its builder to the core's chain.
- `streamRun` of `model/stream.ts` takes the matcher and a `record` of the token answers, so the fluency run (PR 20) is one more `record` (`recordRun`) on the same stream: one prompt per kana (`compile` of the kana, so a ん before a vowel kana stays `n`), a `run` view (`tokens`, `keys`), one `fluency` event per kana through `recordTokens({ task: 'fluency', w: null, … })`, and one held screen (`WordScreen` `run`, with the wrong kana marked) whose feedback is the `run` line of `TaskLine` (`done`, or the pair of the first wrong kana) with the promise naming every wrong kana. The screen draws it as a card of kind `word` with `KanaWord run` (`ui/session-word.tsx`, `runProps`).

### Taking the input

The core calls a `TaskRun` only while the task waits for its answer, and a mechanic ignores what is not its own (a choice ignores letters). A `TaskRun` takes the input once the screen has attached the task's controller:

- `attach(port)`: its time runs from now.
- `type(char)`.
- `reveal()`: the romaji for the notice and the token it is for, 0 for one kana, or null. It takes the rejected keys shown away, and a second one logs nothing.
- `erase()`: Backspace, the last rejected key shown, one a press, then a letter not yet a kana. The run keeps the engine states its accepted keys passed through, drops the erased keystroke and logs one that is not accepted, which breaks the intervals.
- `choose(index)`.
- `restart()`: false when it cannot.

The port shows the rejected keys with `setMissed`; the core wraps it, except in an introduction, to keep `rejected`, the signal Enter reads to show the answer (P16, D7).

A recall and a build carry the `mnemonic` a reveal shows, a word and a run their `mnemonics` by token, taken when the task is shown (P16, D9).

### Recording the answer

- When its answer is complete the run calls `ctx.answered({ key, record })` once, in the key handler, having written the controller (a clean recall is finished there; one with an error waits for its verdict).
- The core plays the kana, stops taking keys and calls `record(store)` in `scheduler.setTimeout(…, 0)`, also when the learner has left. `record` writes the events (`introduce`, `recordAnswer`, `recordTokens`) and returns a `Judged`:
  - the kana its verdicts judged `wrong`;
  - whether the tick turns `miss`;
  - whether the answer is held;
  - the `TaskError` it shows (`lib/feedback.ts`: the comparison, the pair as a sentence, the difference of a similar pair);
  - a choice's marks and the summary's mixup (the summary's typed errors are the wrong kana of the tasks without a choice).
- The core then calls `plan.record`, adds the promise (`promised`: the task's wrong kana among the first `ROUND_MAX` of the session's, none in the round) and sets the signals in one batch, so the answer renders at most once. A right answer and a slip then pause `ANSWER_PAUSE_MS`, a held one waits for `advance()`.
- A word is always held, and its `Judged` has `screens` in place of `error`: the screens of its answer in their order (`HeldScreen`: the `WordScreen` drawn, its `TaskError` or null, the kana its promise may name).
- The core shows the first screen with the answer and `advance()` the next, through the signals `word` and `feedback`, then the next task.
- The kinds of a screen: `kana` (the first wrong kana, drawn as a recall's error), `rule` (the rules broken, their marks), `word` (every mark, and the `WordItem` with the meaning, which no signal holds before).

## The answers of a typed stream

- The answers of a word or a run come from `lib/typed-answer.ts` (P9 PR 13). The key handler of `model/stream.ts` pushes a `TypedKey` (`t`, the character, `accepted`, and for a rejected key or a reveal the token the caret stands before, `view().displayedTokens`, with `ruleError` when that is the engine's `errorTarget`; the two differ after a ん that one more `n` could still belong to).
- `tokenAnswers` turns them, once the task is finished, into a `TokenAnswer` per token:
  - accepted keys go to their token by `committedTimings` (the last ん of a stream, which the paths may leave untimed, takes the keys after the last timed token);
  - a merged っX gives the rule's answer and then X's, a standalone っ or ー the rule's;
  - each kana's keys are timed from the end of the token before it.
- The characters stay in memory: an answer keeps `t` and `accepted` only.
- Recognition options take the first distractor from the kana's confusions (`lib/distractors.ts`).

## The kana a wrong answer names

- `lib/wrong-kana.ts` finds the kana that a wrong recall matched. `namedKana` (ADR 132) tries in turn:
  - the introduced kana of the engine's similar pairs that look like the one asked and whose spelling the accepted prefix plus the first rejected key starts, narrowed by the keys rejected right after the first (a tie names none);
  - when none is left, `wrongKana`: those letters when they are one spelling of one kana of the task's track in the strictness, and when they spell none, with the keys rejected right after the first added a letter at a time (P16, D6).
- The typed mechanic and `tokenAnswers` call `namedKana` with the learn view the task was shown with (`introducedIn`).
- A typo (P16, D3: the only rejected key of a kana, erased at once, no reveal) keeps the kana named only when `looksLike` holds (the engine's similar pairs, introduced or not): `model/typed.ts` sets `corrected` on a Backspace after one rejected key, the stream marks the rejected key `erased` (`eraseRejected`).

## The romaji shown

- The romaji shown to the learner is `displayRomaji` (`lib/romaji`): the table's canonical spelling, except ん and ン, shown as `n`; an introduction takes only the romaji it shows (another spelling is a rejected key), recall takes every spelling of the learning strictness.
- A word has two, both of `entities/prompt` (`lib/word-romaji.ts`):
  - **what is typed**, `tokenRomaji`: the first spelling of a token, ん as `n` where the engine takes it and `nn` elsewhere. Esc, the choice of the mnemonic beside it and a rule's example use it; a test types every shipped word so, in both modes;
  - **what is said**, `tokenReading`: the reading hint of the token, else what is typed. The two differ at a particle in strict mode.
- `wordLine` of `model/stream.ts` gives a word's `tokens`, `readings` by token, `reading` and `particles` (`Particle`: the kana, what is said, and the keys where they differ), each kana once. The `word` and `meaning` views carry the particles to the screen.

## The placement test

- The placement test (P11 PR 4) runs on the same core. `startTest(track, from?)` opens it on `createPlacementPlan` with a `break` view of `of: 'test'` (the opening screen, which logs nothing and names the first row the test asks, `from`), without `startSession`, the forecast, the round or the summary. `track` and `total` (the rows of the track) are the test's while it runs.
- `model/stream.ts` builds a `place` task as a fluency run (one prompt per kana): a `place` view (`row`, `tokens`, `keys`, `n` the row's place in the track) whose record is `recordTokens({ task: 'place', w: null, … })` and whose `Judged` shows and holds nothing and gives the `wrong` kana to `plan.record`; the next row follows after `ANSWER_PAUSE_MS`.
- The core passes the mechanic a store whose `recordTokens` adds `test: track` to the first recorded row.
- The end of the plan, or Leave once a row is recorded (a row still being recorded settles first), sets the phase `result` and asks for a sync. Its `result` (`lib/test-result.ts`) holds the kana of the recorded rows that the test introduced and those it did not, in track order, the total the tests of the track have placed, the row learning starts from, `continueFrom` of the view and whether the learner left.
- Leave before any recorded row is a session left early.
- A row the store does not record (`recordTokens` gives null) gives every kana of it to `plan.record` as wrong, and the core ends the test as Leave would.
- The screen tells the page of the end (`onEnd`) at the summary, the result and a return to `idle`.
- `ui/session-test.tsx` draws the opening screen, the test's session line and a row (`KanaWord place`); `ui/session-test-result.tsx` (`TestResultScreen`, a chunk of its own, which the runtime imports by `loadTestResult`) the result with `KanaTable` of `widgets/kana-table` and, with a `continueFrom`, the button that starts a new test from it.
- `LearnPage` starts a test when `placementRequest` of `entities/learn` holds one, the store is ready and no session runs or loads: it takes the request and loads the runtime with the screen of the result and the dictionary part `progress` (`loadTestRuntime`), then `openTest(track)` (a session of no words) and `startTest`; when the load fails, the home's next start is that test.

## The reading session

- The reading session (P12 PR 8) runs on the same core: `startReading(words)` plays `createReadingPlan({ words, rng })` (`model/reading-plan.ts`: `READ_WORDS` = 20 words at random, none twice, then the round of the kana read wrong, at most `ROUND_MAX`; it reads nothing of the model's state).
- **The sandbox.** The core hands the mechanics `sandboxStore(store, verdictOf)` (`model/sandbox.ts`) in place of the store: it reads the view, the model's state and the statistics, gives the verdicts of the events the store would write and writes none, so the log, the intervals of K, the streak and the counters stay. `startReading` takes no `forecastBefore` and asks for no sync.
- **The end.** The plan's end, or Leave once a word is read (one being judged settles first), sets the phase `read` with `read`: the words in the order read, each with its item and whether a kana of it was read wrong. Leave before the first word is a return to `idle`. `ui/session-reading.tsx` (`ReadingEndScreen`, in the session runtime chunk) draws it, never the summary. `lib/use-enter-key.ts` (Enter as the primary action) and `ui/session-figure.tsx` are shared by the end screens.
- **The start.** `openReading()` of the runtime loads the index of each track with a kana introduced, leaves out one that fails and the words of `heldNow` (below), and gives `{ session, words }`, or null with no word to read: the home then says the load failed. `session.reading` gives the screen the name of its line and the line of the round.

## The word session

A word session (P13 PR 7) runs on the same core: `startWords(kit)`. `startWords` of `ui/learn-page.tsx` opens one, from `onWords` of the home. Its screens are in [learn-screens.md](learn-screens.md#the-word-session), which `session.ofWords` tells that a word session runs.

- **The kit** (`WordKit`) is what only a word session needs: the plan (`createWordPlan` of the model), `build`, which makes a `BuiltTask` of each of its tasks, and `end`. `createWordKit` of `model/meaning.ts` makes one for each session, in the chunk `session-words`; the core imports types only. `openWords()` of the runtime gives `{ session, kit }` once that chunk, the set and the word chunks of the tracks with a kana introduced are in, or null.
- **One number, two steps.** A word is read (`wordTask` of `model/stream.ts`, a `word` view with its `use`: `new` or `check`), then asked (a `meaning` view, a pick of four on `pickRun` of `model/choice.ts`). `Judged` links them: `then` follows the screens of the reading, or comes at once without them; `second` is what `session.second()` shows on the screen `new` (the key `1`). The two share a tick.
- **The outcome.** `Judged.outcome` goes to `plan.record` with the kana read wrong under the number, and `session.total` is `plan.size` at each task shown and each outcome.
- **The screens of a word** (`WordScreen`): `new` (read right, two actions), `later` (a kana of a check read wrong, no question) and `meaning` (the meaning, the one chosen instead, and the hints that `plan.mayName` allows, by language).
- **An introduction.** The screen with the meaning has `introduces`: the core writes `introduce` and tells the plan `shown` in a deferred callback, then shows it. `leave()` stops the callback, so the word stays new.
- **The guard.** A question takes nothing in its first `MEANING_GUARD_MS`; `reveal()` there is `I don't know` and shows no notice.
- **The promise** names the word (`HeldScreen.comesBack`) after a check answered wrong or with `I don't know`, while the round has a place for it.
- **The round** opens with a `break` view of `of: 'words'`, which holds the plan's `round`.
- **The end.** The kit keeps the words checked and the errors; `wordsEnd` (`lib/words-end.ts`) makes the `WordsEnd` of the signal `words` from them and from the words of the state at the start and at the end. The phase is `words`. With no first task, as after a pull that brought the day's words, the phase stays `idle`, and the page goes home.

## The kana table and the engine binding

The kana table and the binding of `packages/engine` to it live in `pages/learn/lib/prompt` ([ADR 096](../adr/096-learning-only-data-and-sync-format-2.md)): the table (`data`: `basicRows`, `dakutenRows`, `yoonRows`, `extendedRows`, `allKanaRows`), the binding (`engine.ts`: `compile`, `start`, `step`, `isComplete`, `spellingsFor`, `canonical` and the rest of the matcher API) and `canonicalFor` (`canonical.ts`). A recall task and an introduction compile their kana with it. The generated chunks are in `entities/prompt/content/`, read through the `entities/prompt` slice ([entities](entities.md#entitiesprompt)): the stroke chunks (the kana details) and the word chunks (prefetched with the session runtime; P9 PR 13).

## The runtime and the chunks

### Loading a session

- `session-loader.ts` gives the runtime only once its dictionary part `session` and its stylesheet are in too (ADR 121).
- The runtime's `openSession(track)` then loads the word chunk of the track (`entities/prompt`, by a dynamic import of the runtime) and reads each item with `wordEntry` once, dropping one that is no word of the track; a chunk that fails to load gives a session without words.
- It loads the set of words (P13) too and hands the core `held`, the words this session leaves to the word session: `heldNow(set)` of `lib/held-words.ts` is `heldTexts` of the model on the live state, worked out once, when the session opens. Without the set nothing is held.
- The sentences of a reading (P15): `model/sentences.ts` picks them, `lib/read-sentences.ts` keeps those read. No screen asks yet.
- The idle prefetch of `session-loader.ts` then calls the runtime's `prefetchWords()`, which waits for the learn store (`lib/prefetch-words.ts`) and, when it is ready, fetches the word chunk of every track with an introduced kana then, since `openWords` needs those of both (decided once: a kana introduced during a session reads no chunk while the learner types).
- `ui/session.css` holds the styles of the tasks and options (`nk-task`, `nk-opt`; `nk-caret` stays in `app/styles/index.css`, the home draws it). The runtime imports its address and `loadSessionStyles` adds the link through `shared/ui/stylesheet.ts`, which removes a failed one so a retry asks again; a plain CSS import would not be retried by Vite. A component only a session draws puts its styles in this file.
- The `session` part holds the strings of a session, its end and its summary (keys `session.*`), and `summary-loader.ts` loads it with the summary; `learn.session.input`, which the page itself draws, stays in the core. `dictionary-parts.test.ts` fails on a key of the core that only the screens of one part use.

### The chunks

- The session runtime and the summary panel are lazy chunks; the summary screen (its actions and the place of the panel) is part of the session runtime chunk, loaded before a session can end (ADR 067).
- The model is a chunk of its own (`vite.config.ts` names it `model`; `check-budget.mjs` keeps it out of the initial chunk and out of every route's static imports), loaded by the learn store and shared with the session runtime.
- The session plan (`@nekotype/model/session`: `session.ts` and `placement.ts` of the model; `words.ts` is in `model` from P12, which the home reads) is the chunk `session-plan`, which only the session runtime imports; its group takes those two modules alone (`includeDependenciesRecursively: false`), so the planner and the rest stay in `model`, and `check-budget.mjs` fails a build in which the model or a route imports it.
- The stream mechanic and `KanaWord` are in the session runtime ([ADR 129](../adr/129-the-stream-mechanic-in-the-session-runtime.md)).
- `shared/api`, which the sync engine and the report dialog share, is in the chunk `sync-request`: a chunk of its own would be one more file in the preload lists of the initial chunk.
- `session-words` (`ui/session-words.tsx`) is what only a word session needs. The runtime imports it (`loadWords`), so what the two share stays in the runtime, and `prefetchSessionRuntime` fetches it.
- `lib/constants.ts` holds the session's constants alone, so it is in the session runtime (`REPLAN_MS` is the home's, in `model/home.ts`).
