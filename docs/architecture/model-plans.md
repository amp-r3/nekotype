# The planner, the plans and the forecast

Part of the [architecture description](README.md) of the current code. What `packages/model` computes from the state that [model.md](model.md) describes: the next task, a whole session, the placement test, a word session, when a sentence is open, the reason and the forecast of the home, and what the fold and the forecast cost.

## The planner

`nextTask(state, { now, track, previous, rng })` returns the next `PlannedTask` of a session (`introduction`, `recall` with `review`, `recognition`) or null, which ends the session; the session itself (`SESSION_TASKS` = 30 at most) is the caller's. It reads the state and draws from `rng` only for the kind of a learning task, once. One pass over the introduced kana finds the best candidate of each list; the interval factor of the requested retention is computed once per call.

The order is:

1. a **due** kana: learned, `lastAt + stability × intervalFactor(r) × DAY_MS ≤ now + h`, where `r` is the requested retention and `h` the median gap between sittings, 12 hours until one is known; the lowest predicted recall at `now + h` first;
2. a **ready** learning kana: `now − stepAt ≥ STEP_MS × 2^streak`, the oldest `lastTask` first;
3. an **introduction** while a place is free (below);
4. any **other learning** kana.

Ties go to track order, hiragana first. The previous task's kana is left out of the three kana lists; when all four are empty it is taken if it is due or learning, otherwise the result is null.

An introduction takes the first new kana of the selected track whose parts are all learned; the other track supplies it only in a free place and when it has an introduced kana, trails the selected track by more than `TRACK_LAG` introduced kana and has an eligible one. A due kana is a recall that counts as a review; a learning kana is a recognition when the draw is below `RECOGNITION_SHARE`, otherwise a recall.

**The places.** A place is free while fewer than `learningLimit` kana are learning. When none is, the selected track still gets an introduction while fewer than `TRACK_PLACES` of its own kana are learning (or `learningLimit`, when that is lower): its places are kept whatever the other track holds (P16).

`packages/sim` runs this planner: `createProductionPolicy` in `src/policies/production.ts` maps the simulator's items to keys, keeps a `Fold` and writes each task and answer as an event; it holds no rule of the fold or the planner. With `{ plan: true }` each session is the session plan below, with the words of the committed chunks (`src/policies/production-plan.ts`); `pnpm --filter @nekotype/sim run p9` prints its tables and checks the lines of P9's acceptance (`PART=main|forecast|slow`), and `run p10` does the same with every sound heard, then checks the lines of P10's (`src/p10.ts`).

## The session plan

`createSessionPlan({ track, words, held?, rng, features?, heard?, tasks? })` makes one session of P9 ([ADR 126](../adr/126-the-session-plan-in-the-model.md)) over `nextTask`: the caller asks `next({ state, stats }, now)` when a task is shown and calls `record(wrong)` after it with the kana its verdicts judged `wrong`. `words` are the `WordEntry`s of the selected track (`wordEntry` gives null for a word of one kana, of two tracks or with a character that is no kana of the model); entries of the other track are dropped. The plan keeps the session's own state: the count of tasks (`count`), the planner tasks since the last word slot, the planner's `previous` kana, the words given, the wrong list in the order of first errors, `seen` and the round (`roundKana`, `roundSize`, `roundCount`). It reads `state` only during a call, so the fold's live state is enough.

Each `next` takes the first of:

1. the round, once `count` reaches `tasks`, the closing word was given or the round started;
2. the closing word at the last task;
3. a word slot after `WORD_EVERY` planner tasks, which gives a rule introduction when one is due, else a word, else waits;
4. the planner, whose null gives the closing word, then the round.

A word is readable at `now` when its rules are introduced and every kana of it is learned, or learning with its step passed (`stepPassed` of `learner.ts`, which the planner asks too; ADR 127). Words open at the first call when `WORDS_START` words are readable, those of `held` (`heldTexts`, what a kana session leaves to the word session) included. A word, a rule's example and the closing word are drawn by `rng` among the fresh words (not in `held`, not in `learner.words`, not given in the session); `rng` is the planner's too, so a test that replays the draws of a call into `nextTask` gets the same kana (`session.test.ts`, 200 seeded sessions on a fold).

`features` turns kinds off: a word, the closing word, a rule, the round or the run is then not given, and a kind of the mix gives way to the next row, down to the planner's own task.

### The mix and the run

After `nextTask`, `mix` turns the planner's task into the first kind of its rows whose condition holds and whose feature is on ([Learning](../spec/learning-session.md#the-session-plan)); it stays a planner task, so it counts toward the word slot, becomes `previous` and adds its kana, and only that kana, to `seen`. The contrast set is built from `similarKana` of the engine, the confusions and the relaxed spellings of `allKanaRows`; the same spellings decide whether a recognition or a transfer has its `CHOICE_OPTIONS` − 1 introduced kana to offer, and a recall takes its place when it has not. The word of "find the error" is drawn after the planner's draw among the fresh readable words and counts as given in the session; its other kana are not `seen`.

A choice becomes a `listening` task (P10) after the contrast and the script and before the build: `heard(key)`, asked at each task, says that the kana can be heard now, the introduced kana of its track have `CHOICE_OPTIONS` different `heardAs` of the engine, and a draw is below `LISTENING_SHARE`. The draw comes last, so a plan that hears nothing gives the tasks, draw for draw, of one without the feature.

`instead(input, now)` is for a learner who cannot listen: after a listening task it asks the rows of the mix again for the same kana, and the count, `seen` and `previous` stay. The caller first makes `heard` say no. It gives null after any other task, and always in the placement plan and in the plan of a reading. The app gives the plan no `heard` and leaves `listening` out of `SESSION_FEATURES` until its screen is built.

The run takes the 15th slot before the word slot: it reads `stats` (without them there is none), times a kana by the median `describe` shows, shuffles its kana by `rng` and leaves `previous` and the word slot's count as they were.

## The placement plan

`createPlacementPlan({ track, rng, from? })` is the placement test of P11 ([Learning](../spec/learning-placement.md)) with the same `SessionPlan` interface as a session, so the application and `packages/sim` run one plan. `next` takes the rows of `trackRows(track)` in order, from `from` when it is given, and gives a `{ kind: 'place', row, keys }` task of the row's kana that are not introduced, shuffled by `rng`; a row with none is skipped, and a kana is asked whether or not its parts are learned. `record(wrong)` judges the last row: it is known when more than half of its kana were right, and `next` returns null after `PLACE_STOP_ROWS` = 2 rows in a row not known, or after the last row. `count` is the number of rows given; there is no round and no `seen`. `pnpm --filter @nekotype/sim run p11` runs it on the simulated learners and checks the lines of P11's acceptance.

## The word session plan

`createWordPlan({ set, track, rng, tz })` is one word session of P13 ([Learning: words](../spec/learning-words.md#the-word-session)). It has an interface of its own, because an answer has more outcomes than the wrong kana: the caller asks `next(state, now)` and calls `record(outcome, wrong)` once the events of the answer are folded, with `right`, `wrong`, `unknown`, `shown` (a new word whose meaning was shown at once) or `misread` (a check whose question was skipped). Only the simulator runs it yet. `set` holds the words and the spare meanings by key; the model never sees a meaning.

- **The queue** is made at the first `next`: the due words, the lowest predicted recall first, at most `SESSION_TASKS`. A word leaves it when a pull brought its check, that is, when its `lastAt` has changed and it is no longer due. A word that has not changed stays: the first answer of a sitting adds a gap, which can shorten the look-ahead by which it was due.
- **New words** come from `newWords` (`word-state.ts`), the one place that knows `WORDS_NEW`, `WORDS_PLACES` and the groups. It lists the next new words, each taken as being learned for those after it. The plan takes the first of them after every `step` checks and once the queue is empty.
- **A misread check** goes to the end of the queue once, if a task is left for it.
- **The size** is the tasks given, the queue and the new words that `newWords` still expects. The new word on the screen is not in the state yet, so it is counted by hand. The size can grow: by a misread word, by a word said to be known, which uses no limit, and by a check that makes a word learned and so frees a place.
- **The round** is a list made after the last task: up to `ROUND_MAX` kana read wrong, the words introduced, up to `ROUND_MAX` words with a wrong or unknown answer. `record` does nothing in it.
- **A question** is drawn when its task is given. The wrong options are taken from the shuffled meanings that may stand beside the word: two not learned yet by rank, then any word, then a spare meaning, in each step one confused with the word first.
- **`mayName(state, key)`** tells whether a hint may name a word: it is in the state and not in the queue.

`wordOutline(state, set, { clock, track })` gives the home the numbers of the session before it: the due words, the new ones by `newWords`, the due words that do not fit and the first check day. A session played without an error has at least as many.

The simulator plays the plan on the production fold (`src/policies/word-session.ts`), with the events the application is to write; `pnpm --filter @nekotype/sim run p13` checks the lines of P13's acceptance.

## The sentences

`sentences.ts`, exported by `@nekotype/model/session`, says when a sentence is open ([Learning: sentences](../spec/learning-sentences.md#when-a-sentence-is-open)); the kit of a reading and the simulator call it. `sentenceEntry(text, words)` reads the kana and rules of a text without its spaces and marks, of both tracks, and keys its words by main spelling. `isSentenceOpen(state, sentence, now)` asks that every word be `learned` or `known` in `state.words` and that `isReadable` hold, the rule of a word. `pnpm --filter @nekotype/sim run p15` prints the days the sentences of the committed chunk open and checks the lines of acceptance item 2.

## The reason

`reasonOf(state, view, { now, track })` labels what a session does first. It calls `nextTask` once with `previous: null` and an `rng` that always draws recall (the draw only picks recall or recognition of a learning kana, which no label names), and maps the task:

- none → `none` (with `nextAt`, the smallest `dueFrom`);
- a review → `review` (with the count of kana with `dueFrom ≤ now`, both tracks);
- an introduction → `new` (the kana and its row, which may be of the other track under `TRACK_LAG`);
- any other task → `weak` (the weak learning kana in track order) or `learning` (their count).

It is pure and never chooses a task: the session follows the planner whatever the label said. `isWeak` reads a `KanaView` only: a learning kana is weak by its accuracy, or by its confusions until `WEAK_CLEAR` right typed answers in a row (`rightInARow`, P16).

## The forecast and the outline

`forecast.ts` holds what P8 shows: `entities/learn` calls it in the callbacks of the `Scheduler`, with seeded generators and the settled forecasts of the device:

- `habitsOf(state)` gives the learner's usual sitting length, the gap between sittings, the task interval and the correct shares of learning and review answers (null while under `OUTCOMES_MIN` outcomes: the model then predicts).
- `nextRow(state, track)` is the first row with a kana not introduced.
- `forecastRow(state, row, { now, track, rng, habits, history })` plays the planner forward `FORECAST_PLAYS` times on a copy of the state and returns the sessions until every kana of the row is introduced: `raw` (the median before correction), `low`, `median` and `high`.
- `outlineSession` is one play of one session (below).

### The plays of the forecast

A result of 61 means "not within 60 sessions": the correction leaves it as it is and turns any number over 60 into it.

A play runs sittings of the learner's usual length every `gapMs`, sessions of up to 30 tasks inside them, each task moving the clock by the usual task interval; answers are drawn from the learner's shares, or from the model's own prediction. With at least three settled forecasts in `history` (`raw` and `actual`), each result is multiplied by the median ratio of the last ten.

The forecast's plays begin at a time read from the log, not at `now` (`startOf`, P16): within `GAP_MIN_MS` of the last task, one task interval after it and in its sitting; later, one usual gap after it, moved on by the whole days that have passed; never before the latest answer on a kana, since a placement test moves no clock. So without new answers the forecast changes once when that hour ends, then at most once a day.

### The outline

`outlineSession` is one play of one session with the predicted answers and counts reviews, learning tasks, introductions and word slots: when a word of `learner.words` starts with a character of the track's script, the play takes a slot after every `WORD_EVERY` planner tasks, which counts as a task and moves the play's clock but writes no event. The forecast's plays have no slot. A play starts from `foldFromState` (`fold.ts`, not exported from the index): a fold of a copy of the state with no statistics. The outline also lists its `rows`: those of the kana it introduces, of either track, each once, in the order met. The outline starts at `now`.

## The synthetic log

`@nekotype/model/testing` exports `syntheticLog({ answers, seed, words })`: the planner played with a seeded learner, two five-minute sittings a day, hiragana until the 46 basic ones are learned, katakana until 80 are introduced, then hiragana. At 40,000 answers it holds both tracks and a katakana row still to come, the slowest case for the forecast.

With `words: true` its sessions have the shapes of P9:

- a word of 2–11 introduced kana after every 5 kana tasks (each kana an answer at the word's `at`);
- a rule token in every 4th katakana and every 20th hiragana word after an introduction of the rule;
- a run of 12 learned kana at the 15th task, and a round of the kana answered wrong after the 30th task;
- one recall in 30 a slip; a learned kana of a word or a run is read right with its retrievability.

Two tests hold the fold to digests of these logs. `fold.format3.test.ts` checks that the log without words folds to the digests recorded before the fold of P9. `fold.digest.test.ts` holds digests of every field of the state and the statistics, recorded before the work on the fold's cost (those of the words logs again when their longest word grew to 11 kana, and when ADR 127 changed the rules of the fold): both logs for three seeds, the incremental fold with snapshots, a clone without statistics, `foldFromState` and `forecastRow`; a change of the fold's inner workings keeps them all.

## The cost

The cost is measured in Chromium at 4× CPU throttling by `apps/web/e2e/model-cost.spec.ts` (the probe `src/app/model-probe.ts` is in the test build only), on `syntheticLog({ words: true })`: the fold of 40,000 answers with statistics within 100 ms and the forecast of the next katakana row within 200 ms on the standard runner, medians of seven runs, each paired with a run of the frozen reference workload ([ADR 125](../adr/125-cost-budgets-on-a-reference-runner.md)). `pnpm --filter @nekotype/model run cost` prints the Node timings (median and minimum; `WORDS=0` the log of P7, `FRESH=1` the log after a JSON round trip, whose strings are each their own copy as in the browser, `RUNS` the number of runs).

### How the cost is kept down

Internal details keep the cost down and change no result:

- **Slots.** The fold keeps next to its `items` map an array of slots `{ key, item, track }` in the same order, which `nextTask` walks instead of the map (linked to the map by a `WeakMap`; `ModelState` is unchanged). It finds the slot of a kana in a second array by its place in `ITEMS` (`KanaItem.slot`; a kana's parts and pair carry their places too, so a credit and a pair review read that array).
- **Changes in place.** The live fold owns one `ItemState` per kana and a grade changes it in place, while `snapshot()`, `clone()` and `foldFromState` copy the items. A `KanaLog` of the statistics is changed in place too, kept in its kana's slot once looked up, and copied by `snapshot()` and `clone()`.
- **Lists.** The lists of 200 task intervals and outcomes are not shifted on every answer but assembled when read.
- **Event numbers.** The applied event numbers of a device are a bitmap, with a plain set for numbers that are not small non-negative integers.
- **Keys.** An event's key is looked up in `ITEMS` once and told apart as a kana, a rule or unknown.
- **Order.** `foldLog` checks the order of its list once and then applies each event without comparing it with the last one, skipping only a repeated `(dev, n)`.
- **Device strings.** An event of the device of the event before it is given that event's `dev` string, so later comparisons find the same string rather than an equal copy.
- **Kept values.** The zone, the event numbers of the last device and `recallsToLearn` are kept until they change, and so is the day of the last answer.
- **Classes.** The fold and its lists are classes, not closures: every fold shares one `apply`, so the optimized `foldLog` and the forecast's plays do not fall back to slower code on each new fold.
