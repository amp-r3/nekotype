# The knowledge model

Part of the [architecture description](README.md) of the current code. [ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md) decides the model; [ADR 101](../adr/101-model-package.md) its package. This file covers the package and the state: FSRS-6, the kana items, the grade table, the fold, its statistics and the learn view. [model-plans.md](model-plans.md) covers what is computed from the state: the planner, the session plan, the placement plan, the reason, the forecast and the outline, and what all of it costs.

`apps/web` loads the package in a lazy chunk of its own (`entities/learn`, [entities.md](entities.md)). The insights of `entities/learn` call the forecast, the outline and `strongerSince` (P8, [ADR 112](../adr/112-insights-on-the-main-thread.md)); `reasonOf`, which `reasonAt` calls, and `introducedIn` are the data of the P8 home.

## The package

`packages/model` (`@nekotype/model`) is consumed as source, like the engine. It runs in the browser, in a Worker and in Node (`packages/sim`).

Entry points:

- `.`: the model. From P12 it also exports `wordEntry`, `readableFrom`, `openingKana` and `WordEntry`, so `words.ts` is in the chunk `model`.
- `./session`: the session plans (`createSessionPlan`, `createPlacementPlan`, `createWordPlan`, `PLAN_FEATURES`, `wordEntry`, `isReadable`, `sentenceEntry`, `isSentenceOpen` and their types). The plans are not in `.`, because the learn store loads `.` for the home, and a re-export there would load them with it: in the web build `session.ts`, `placement.ts` and `word-plan.ts` are the chunk `session-plan`, which only the session runtime imports.
- `./testing`: event builders for tests (`intro`, `answer`, `start`, `end`, `testEvent`, `wordsEvent`, `meaning`) and `syntheticLog` for the measurements ([model-plans.md](model-plans.md#the-synthetic-log)).

Lint enforces its purity: relative imports, `@nekotype/engine` and types of `@nekotype/shared/types` only; no `window`, `document`, `navigator`, storage, `fetch`, timers or `Date`; no `Math.random`. Time is passed as numbers and randomness as `Rng`. Coverage thresholds: 95% statements, functions and lines, 90% branches.

| File            | Holds                                                                                                                                                                                                                                                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `constants.ts`  | The constants of candidate A4, as simulated; a change needs a `sim` run and the maintainer's consent                                                                                                                                                                                                                                                                                 |
| `fsrs.ts`       | FSRS-6 with the default weights (moved from `packages/sim`), `Memory`, `Grade`, `intervalFactor`                                                                                                                                                                                                                                                                                     |
| `items.ts`      | `ITEMS`: the 229 kana of both tracks with row, category, `index` in the track, `parts` and `pair`; `trackItems`, `trackRows`, `kanaOfReading`                                                                                                                                                                                                                                        |
| `order.ts`      | `compareEvents` (by `at`, `dev`, `n`), `eventKey` (`dev:n`), `localDay(at, tz)` in plain arithmetic (no `Date`)                                                                                                                                                                                                                                                                      |
| `learner.ts`    | The learner values of candidate A4 over the state: `pressure`, `requestedRetention`, `learningLimit`, `recallsToLearn`, `horizonMs`, `dueFrom`                                                                                                                                                                                                                                       |
| `planner.ts`    | `nextTask(state, ctx)`: candidate A4 over the state ([model-plans.md](model-plans.md))                                                                                                                                                                                                                                                                                               |
| `fold.ts`       | `createFold`, `foldLog`: the state as a fold of the log (below)                                                                                                                                                                                                                                                                                                                      |
| `stats.ts`      | `LogStats` (last recall answers, recognition counts, days, session counters, `introducedIn`, `introOrder`) and the data the fold keeps for it                                                                                                                                                                                                                                        |
| `view.ts`       | `describe(state, stats)`: the plain `LearnView` the screens read (chart states, due times, confusions, `opensNext`)                                                                                                                                                                                                                                                                  |
| `home.ts`       | `reasonOf(state, view, { now, track })`: what Continue does first, read from the planner's first task; `isWeak(kana)`                                                                                                                                                                                                                                                                |
| `word-state.ts` | The state of a word of P13: `nextWord` (what an event does to it); `wordDueAt`, `isWordDue`, `nextCheckDay`, `isAvailable`, `isMastered`, `heldTexts` over the state; `newWords` and `wordOutline`, what a word session holds ([model-plans.md](model-plans.md#the-word-session-plan)); the types of the set (`WordSet`, `SetWord`, `SpareMeaning`). The app calls `heldTexts` alone |
| `rng.ts`        | `seededRng(seed)`: mulberry32, for the same plays from the same state (also used by `testing/synthetic-log.ts`); `shuffle`, for the plans                                                                                                                                                                                                                                            |
| `stronger.ts`   | `strongerSince(before, after)`: kana whose chart state rose or whose stability doubled                                                                                                                                                                                                                                                                                               |
| `forecast.ts`   | `habitsOf`, `nextRow`, `forecastRow`, `outlineSession`: plays of the planner forward ([model-plans.md](model-plans.md))                                                                                                                                                                                                                                                              |
| `grade.ts`      | `effectsOf(answer, line, learned)`: the table of ADR 100, point 4, as ADRs 124 and 127 amend it, as memory updates and confusion changes; `isSlip`, `isAgain`; a grade is never stored                                                                                                                                                                                               |
| `verdict.ts`    | `verdictOf(answer)`: `right`, `slip` or `wrong`, by the rule the fold applies (`isAgain`)                                                                                                                                                                                                                                                                                            |
| `pace.ts`       | The pace of ADR 115: `lineOf` (a timed answer's line from its device's pace and the pace of every device), `notePace` (the streaming quantile)                                                                                                                                                                                                                                       |
| `words.ts`      | `WordEntry` and `wordEntry(text)`: a word's kana and rules read by `readingTokens` of the engine; `isReadable(state, word, now)`; `readableFrom(stats, word)` and `openingKana(word)` (P12)                                                                                                                                                                                          |
| `sentences.ts`  | `SentenceEntry` and `sentenceEntry(text, words)`, `isSentenceOpen(state, sentence, now)`: when a sentence of P15 is open ([model-plans.md](model-plans.md#the-sentences)); in the entry `./session`                                                                                                                                                                                  |
| `session.ts`    | `createSessionPlan(deps)`: the session plan of ADR 126 over `nextTask` ([model-plans.md](model-plans.md)); `PlanFeature`, `PLAN_FEATURES`, `SessionTask`; the entry `./session`, with `words.ts`'s exports                                                                                                                                                                           |
| `placement.ts`  | `createPlacementPlan(deps)`: the placement test of P11 as a `SessionPlan` ([model-plans.md](model-plans.md)); in the entry `./session`                                                                                                                                                                                                                                               |
| `word-plan.ts`  | `createWordPlan(deps)`: the plan of a word session of P13 ([model-plans.md](model-plans.md#the-word-session-plan)); in the entry `./session`                                                                                                                                                                                                                                         |

## FSRS-6

`createFsrs(weights)` gives `retrievability`, `intervalFor`, `firstMemory` and `nextMemory`; the default instance is exported. A review on the same day (`sameDay`) uses the short-term formula. `fsrs.test.ts` checks it against `FSRS6Algorithm` of ts-fsrs 6.0.0 (a dev dependency): to 6 digits on steps a day or more apart and same-day steps, to 5 digits on a history with gaps of minutes, because ts-fsrs rounds the recall probability to 8 digits and that moves a stability by about 4e-7 a step. `intervalFactor(retention)` is `intervalFor(1, retention)`.

## Items and grades

Items are derived from `kanaRows` of the engine and keyed as the app keys them (`hiragana:か`). `parts` follow [Learning](../spec/learning.md#unlocking) (が → か, きゃ → き and や, ヴァ → ヴ and ア, ヴ → ウ); `pair` links a katakana and its hiragana both ways.

### The effects of an answer

`effectsOf` returns `grade` effects (`main`: the kana asked, whose phase follows; credit and pair reviews are not main) and `confusion` effects. Easy is never given.

- **A slip** (`isSlip`: not `ok`, `misses` 1, `wrong` null, no hint; its time does not matter, [ADR 127](../adr/127-the-model-on-the-production-plan.md)) grades a recall, a build (P16) or a kana of a word hard with the credit, and a fluency answer not at all.
- **A kana of a word** is graded as a recall.
- **A rule** (`rule:` key) and `script` grade nothing.
- **A wrong contrast** raises the confusion with `wrong ?? alt`.
- **`mismatch`** is hard or "again" on the odd kana with its confusion with `alt` ([ADR 124](../adr/124-the-fold-of-p9.md)).
- **A `place` answer** of the placement test is never timed and gives no credit: good when right (`ok`, or a slip of 1 to `PLACE_SLIP_MISSES` = 2 rejected keys), otherwise "again" with the confusion of a kana it named ([ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md)).

`isAgain` says whether the main grade of an answer that is not `ok` is "again". `verdictOf(answer)` is `right` when `ok`, `wrong` when `isAgain`, `slip` otherwise: it reads the answer alone, and the learn store returns it to the session. The log event types (`LogEvent` and its parts) are in `packages/shared/src/types.ts`.

## The fold

The state is never stored, synced or migrated: it is `foldLog(events, { stats })`, or a `Fold` that takes events one by one with `apply`. The result of `foldLog` depends on the set of events only: it drops repeated `dev:n`, sorts by `compareEvents` and applies. `apply` takes an event that sorts after the last one applied and returns `applied`; a key seen before gives `duplicate`, an earlier position `out-of-order`, and in both cases nothing changes (the caller folds the whole log again on `out-of-order`).

### The state

`ModelState` holds `items` (phase, FSRS-6 memory, `lastAt`, `lastDay`, `streak`, `lastTask`, `stepAt` per kana), `learner` (task count, gaps, sittings, task intervals, `observed`, the last 200 outcomes, the `tz` of each device, the paces, the last 30 words), `confusions` (asked → given → count above 0), `rules` (per rule introduced, its errors in a row), `words` (per word of the set that is not new, its `WordState`) and `wordsBest` (the most learned words at a `words` event). `fold.state` is live and valid until the next `apply`, which may change any part of it in place, an `ItemState` read from it included; `snapshot()` copies the maps, the items and the lists (and the statistics), so a later `apply` does not change it; `clone()` gives an independent fold, and `clone({ stats: false })` one without statistics.

### How an event is applied

Each event is applied by the rules of D5 in the [P7 plan](../archive/p7-plan.md#d5-the-fold), as later ADRs amend them:

- **Ignored events.** An event with an unknown kana is counted in `ignored` and skipped. A word is not checked against the set, which the fold does not know.
- **Zones.** A session start sets the device's zone, and so do a `test` and a `words` event. The same-day formula follows the local day of the writing device (`tz` of the last of them, 0 without one).
- **Introductions.** An introduction of a kana that is not new is ignored; an answer on a new kana introduces it first, except a `place` answer.
- **Placement answers.** A right `place` answer on a new kana introduces it as learned, with `firstMemory(3)` and a streak of `GRADUATE`; a wrong one leaves it new. On an introduced kana it is graded by the step rule. It moves no outcome and is in no kana's recall statistics.
- **Tests.** A `test` event counts in `LogStats.tested`; it is no session and no task.
- **Tasks.** The introductions and answers of one `(dev, at)` are one task: the first moves the learner's clock and adds one to `tasks`, the others continue it, and every kana they grade takes its number (`lastTask`).
- **Rows of a placement test.** A row adds one to `tasks` and stops the clock: from the first row of a test to its last, `lastTaskAt` and the sitting's start move on by the time between rows, so that time is in no interval, gap or sitting (`task.testRow`). A `test` event starts a new stop, and an event of the clock at a row's moment runs it again.
- **Tasks of a word session.** A device is in a word session from its `words` event to its next `start` or `test` (`Data.inWords`). Its tasks take a number and count in their day, but of the clock they move `lastTaskAt` and the gaps only: `taskMs` takes intervals between two kana tasks, and an interval with a word task at either end (`task.words`) moves `sittingStart` on, which is null while a sitting has no kana task. An introduction of a word and a `meaning` begin no task, but for a question of the round.
- **Reviews.** A review is a `recall` on a kana that is learned before the answer. Only reviews move `observed`; another task on a learned kana, a kana of a `word` included, moves no outcome (ADR 127), and `script` moves none.
- **The streak.** The streak, the outcomes and a recall's `ok` in the statistics follow the verdict, so a slip counts as right. A right recall adds to the streak only once its step has passed from `stepAt`, which an introduction, an error and a counted recall set (ADR 131).
- **Words.** The first answer of a task with a `w` adds the word to `learner.words`, but not in a word session: the kana session and its outline read that list.
- **The state of a word.** `nextWord` moves it by an introduction or a `meaning` event, by the rules of [Learning: words](../spec/learning-words.md#learning-a-word): a check counts once a local day and at least `WORD_GAP_MS` = 6 h after the last one or the introduction; any other changes nothing, so two devices that checked a word offline move it once, and a right answer on a `known` word counts only from the third day on. A `WordState` is replaced, never changed in place, so a snapshot shares it.
- **Rules.** A rule's introduction sets its errors to 0; a rule's answer introduces it, then sets 0 or adds 1.
- **Time.** A timed answer on a kana (recall, build, fluency, a kana of a word) is graded against its line, the pace of its task on its device before it ([ADR 115](../adr/115-answer-time-graded-against-the-learners-pace.md)); a correct one without a hint then moves that pace and the pace of every device (`LearnerState.pace`, keyed `recall:<dev>` and `recall`).
- **A fixed line.** `FoldOptions.line` replaces the line and leaves the pace to follow the answers: the forecast's plays grade every correct answer good with it, and so does the seeded log of the model-cost test.

Statistics are kept only with `stats: true` (otherwise `fold.stats` is null). How the fold is kept fast is in [model-plans.md](model-plans.md#how-the-cost-is-kept-down).

`fold.properties.test.ts` runs 200 seeded logs of 2–3 devices, with words, rule tokens, runs, rows of a placement test with their `test` events, word sessions with their introductions and meanings, and slips among their tasks: any order of delivery with repeats, incremental `apply`, and devices exchanging batches with 30% failed syncs all end in the snapshot of one `foldLog` of every event.

## Statistics and the view

### The statistics

With `stats: true` the fold also keeps `LogStats` (`fold.stats`, live and valid until the next `apply`; `snapshot().stats`, a copy):

- **per kana** the last 10 `recall` answers (`ms`, `ok`) and the count of `recognition` answers and their errors, never decayed;
- **per kana** `introducedIn`, the count of session starts folded when the kana entered the state (an `intro` event, or the first answer on it), and for one that a `place` answer introduced the number of its test (`placedIn`, `tested` of its track then; also in the kana's view);
- **per local day** (the zone of the writing device) the number of answers of any task and the `recall` times of each track;
- **per track** the `test` events (`tested`) and the row of the last `place` answer (`testedTo`);
- the numbers of session starts and ends.

An introduction is not an answer, so a day with only introductions is not active; a word answer counts in `answers` and in no kana, and so does a `pair`. Days are never dropped. A day is shared between a snapshot or a clone and the live fold until the live fold changes it, and is copied then: a snapshot costs O(kana + days), not O(answers).

Three counts stand beside these logs, not in them, so the digests of the fold keep their input: `rightInARow`, per kana its typed answers in a row not judged `wrong` (a right choice leaves the count, any error sets it to 0; also in the kana's view); `dayTasks`, per local day its tasks by the fold's count, introductions and rows of a placement test included; and `byEar`, per kana its `listening` answers and the wrong ones (`listenings` and `listeningErrors` of the view).

A `pair` moves nothing else ([ADR 143](../adr/143-log-and-sync-format-7-and-the-facts-of-a-session.md)): the fold begins its task, notes its word among the recent ones and counts an answer of the day. The facts of a session and the mnemonic of an introduction are read by no rule.

### The learn view

`describe(state, stats)` turns a state and its statistics into a `LearnView`, plain data that the screens read without loading the model. For each of the 229 kana it gives:

- its chart state: `locked` = no entry; `learning` = phase learning, a lapsed kana included; `learned`; `mastered` = learned with stability of at least `MASTERED_STABILITY_DAYS` = 21;
- `dueFrom` (the planner's, from `dueFrom` of `learner.ts`) and `nextReviewAt` (`lastAt` plus the stability in days, when predicted recall reaches 0.90; null while learning);
- the stability of the memory of every introduced kana, and the session that introduced it (`introducedIn`);
- the recent recall answers with their median time and accuracy, the recognition counts and the confusions (kana given instead of it, highest count first, then track order).

It also gives, beside the kana:

- `opensNext` per track: the first new kana whose parts are learned;
- the mastered and introduced counts per track;
- `suggestKatakana`: all 46 basic hiragana learned (ADR 100, point 5);
- `continueFrom` per track: the first row after `testedTo` with a kana not introduced; null before a test, when there is none and while the track has no kana introduced;
- `words` and `wordsBest` of the state.

"Due" on a screen is `dueFrom !== null && now >= dueFrom`, decided by the page with its clock; the streaks of days are computed from the keys of `stats.days` in `entities/learn` (`lib/progress.ts`).

`strongerSince(before, after)` compares two views and lists, in track order, the kana whose chart state rose and the learned or mastered kana whose stability at least doubled.
