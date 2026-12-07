# P11 plan: start

Working file of phase P11 ([phases.md](docs/spec/phases.md), item 12), written by the [phase plans guide](docs/guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P11 starts learning where the learner is: a learner who knows kana is placed by a short test, and a beginner gets a memory aid for each shape.

- **The first visit of a track** asks whether the learner knows its kana: `start from zero` starts a session as before, `take the test` starts the placement test.
- **The placement test** goes through the rows of the track in order. A row's new kana are typed as one line; a right answer introduces its kana as learned, with the first memory of a good answer. The test stops after 2 rows in a row the learner does not know and shows what it placed, where learning starts and the row a new test can continue from. "Progress" offers the test again for the track it shows, and to continue from where the last one stopped.
- **Mnemonics** for the shapes of the 46 basic kana of each script, in English and Russian, and two shared hints: one for the kana with ゛ or ゜, one for the kana of two characters. An introduction shows the kana's mnemonic, and so do its details and the error of a typed kana whose keys named no kana.

It leaves out the sound (P10), the words the learner can read (P12), the rules of っ and ー in the test (sessions still introduce them), a test by recognition, and any change to the planner or to the session plan of a learning session. The questions the plan's review left for later phases are open items O10–O16 of [decisions.md](docs/spec/decisions.md#open-items).

## 2. What was checked

Written on 2026-12-05 against `main` at e5da550 and revised on 2026-12-06 at 218a420 after a review of the plan for learning; the code it cites is the same at both. It assumes ADR 136 (pull request #288): the advisor reviews only risky changes, and a design export goes in with the next code pull request.

- `packages/model/src/fold.ts` (`applyAnswer`) introduces a kana that an answer finds new, as `learning` with `firstMemory(1)`; `fsrs.ts` `firstMemory(g)` gives the first stability of each grade (hard 1.29 days, good 2.31).
- A grade is computed when the log is folded and never stored (`grade.ts`), and IndexedDB keeps the log, not the fold's state (`apps/web/src/shared/lib/idb/schema.ts`): a rule of the fold changes without a new log format, as [ADR 127](docs/adr/127-the-model-on-the-production-plan.md) and [ADR 131](docs/adr/131-a-recall-counts-once-its-step-has-passed.md) changed it.
- Only a `recall` on a learned kana moves `observed` and the review outcomes (A55). Confusions are kept apart from the items (`fold.ts`, `confusion`), so an answer on a kana that stays new can still count one.
- `grade.ts` grades a recall against the line of its task's pace and a single slip as `hard` ([ADR 115](docs/adr/115-answer-time-graded-against-the-learners-pace.md), ADR 127), and a credit is a `hard` review of each learned part ([ADR 117](docs/adr/117-grades-of-the-p9-task-types.md)). Its `fluency` branch grades a right kana in time `good`, a slow one or a slip not at all, and gives no credit.
- `pace.ts` keeps a pace per task type and device, with no line before `PACE_MIN` = 20 answers, and the first token of a line is timed from the line's display (`apps/web/src/pages/learn/lib/typed-answer.ts`): a grade by time would grade the first contact with the screen and the reading of the line.
- `planner.ts` gives a due review of any track before an introduction and introduces a kana only once its parts are learned (`partsLearned`); `reasonOf` (`home.ts`) is `new` only when the planner's first task is an introduction.
- The session core (`apps/web/src/pages/learn/model/session.ts`) runs any `SessionPlan`: `next` when a task is shown, `record` with the verdicts of the deferred record. The stream mechanic (`stream.ts`) types a line of kana as one stream and records it through `recordTokens` at one `at`; `TokensInput.task` is `'word' | 'fluency'`.
- A typed error (`apps/web/src/pages/learn/lib/feedback.ts`) has a similar pair's line only when its keys named another kana; `typedError` with `yours` null and `runError` with `named` null are the errors whose keys named no kana or that were revealed.
- The learn store writes `start` in `startSession` and `end` in `endSession`. `LogStats.introducedIn` holds, for each kana, the number of `start` events folded before its introduction; only the forecast history reads it, and it drops a record settled at 0 sessions (`entities/learn/model/forecasts.ts`).
- The home's first visit is "no answer on any track" (`pages/learn/model/home.ts`); `/progress` has a track switch of its own. The input strictness is `learner` by default (`entities/settings/model/store.ts`).
- Dictionary parts are `shared/i18n/parts/<part>/{en,ru}.ts` with `{name}` placeholders. `kana-details-dialog.tsx` leaves the mnemonic's place right of the strokes (decision 174), and the export's "Later phases" sketch the question on `/`, the line on "Progress" and the mnemonic's places.
- `packages/sim` has `SimOptions.placement`, a count of recalls for `Policy.calibrate` left by the answer-time research: no run passes it and no policy implements `calibrate`. `Timing.motor` scales the motor part of an answer's time.
- Two prototypes of D2–D4 in `packages/sim`, not committed: the plan's, and the review's (pull request #290; its note is [archived](docs/archive/2026-12-05-p11-review.md) with its tables). On 30 seeds and 30 days on hiragana:
  - a learner who knows every kana places 99 of 104 in 142 s at the reference typing speed, and in 191 s with 1.6 times its motor time;
  - with every right answer `good` and no credit, that learner keeps a review retention of 98.8% (99.2% graded by time, with credits) with 169 reviews in 30 days instead of 186; the credits of a full test gave や, ゆ and よ a difficulty of 9.87 against 2.12;
  - when 5% of its known kana get 2 rejected keys, it meets 7 known kana as new instead of 5, and 5 when those keys are a slip;
  - a learner who knows every row but n and h places 20 kana and meets 21 known kana as new;
  - every profile keeps a review retention of at least 92%, guessing by elimination included, and a beginner spends 38 s on the test and then learns as before.

## 3. Decisions

### D1. Log and sync format 5

- `TaskKind` gains `'place'`: one kana of a test row. Its answer has the fields of a fluency run's kana: `ok`, `ms` (the token's time, as `recordTokens` computes it; logged, and no grade reads it), `hint` (a reveal), `wrong` (the kana its typed romaji named, [ADR 132](docs/adr/132-a-typed-error-names-a-similar-kana.md)), `alt: null`, `misses` (rejected keys, at most 9) and `w: null`.
- A new event `test`: `EventId & { t: 'test'; tz: number; track: Track }`, encoded `[dt, 't', tz, track]`. Its `track` is the string `'hiragana'` or `'katakana'`, and its `tz` is bounded as `start`'s. `LogEvent`, `EventDraft` and the codec's guard gain it.
- `SYNC_FORMAT_VERSION` = 5. The server refuses any other `v` with `400 invalid_body`; a page of format 4 is a page of format 5, so stored rows are pulled as they are.
- IndexedDB `SCHEMA_VERSION` = 9, with the reset of [ADR 061](docs/adr/061-schema-reset-before-release.md): a tab of format 4 must not read events it does not know.
- Format 5 fixes the shape of these events, and that shape holds what every rule of D2 and D3 reads: the grades, the rows of a test and the row it stopped at are computed by the fold from the answers. A rule of D2 or D3 can change later without a new format; only a new field or event needs one. PR 1 goes through the advisor's review (§5).
- Reason: a test answer is graded and introduces kana unlike a recall, and the fold needs the test's track and zone.

### D2. The fold of `place` and `test` (ADR 137)

- `place` is not timed: it is not a `TimedTask`, has no pace and no line, and its `ms` grades nothing. Its grades follow the `fluency` branch of `grade.ts` (no `hard` by time, a slip is not a fault, no credit), with `good` for every right answer.
- A `place` answer is right when it is `ok`, or when it has 1 to `PLACE_SLIP_MISSES` = 2 rejected keys, `wrong` null and no `hint`: an answer that is not `ok`, with no rejected key and no reveal, is no typo. `isSlip` and `isAgain` gain this `place` branch, so `verdictOf` and the fold agree: the verdict of a right answer is not `wrong`.
- On a kana not introduced:
  - right: the kana is introduced as `learned`, with `memory` = `firstMemory(3)`, `lastAt` = `stepAt` = `at`, `lastDay` its day, `streak` = `GRADUATE` and `lastTask` the task's number. `introducedIn` is noted as an introduction notes it. Its parts get no credit, and they need not be learned (D3);
  - otherwise the kana stays new; a kana the answer named adds a confusion.
- On an introduced kana (another device introduced it meanwhile): right is `good` (3) and otherwise `again` (1), by the step rule of ADR 131, with no credit.
- A `place` answer never moves an outcome list or `observed`, and is not in the kana's recall statistics (`noteAnswer` keeps `recall` and `recognition` only). It counts in its day's answers, so a test day counts for the streak.
- `test` sets `learner.tz[dev]` as `start` does and adds 1 to `LogStats.tested[track]`. It is not a session: `started` and `finished` do not move. A placed kana's `introducedIn` is therefore the number of sessions before the test.
- `LogStats.placedIn` keeps, for each kana a `place` answer introduced, `tested` of its track at that answer: the number of the test that placed it; `KanaView.placedIn` gives it. A `ForecastRecord` gains `tested`, the tests of its row's track when it was shown. A record whose row has a kana placed by a later test (`placedIn > tested`) settles at 0 sessions and is dropped at the next settling, whatever the sessions between and though a kana of the row is still locked; a record shown after the test settles from its sessions as before. Counts, not times, as `started` and `introducedIn`: the test may come from a device of another clock. Like those, the tests are numbered in the fold's order, so a test pulled late with an earlier `at` renumbers the later ones and can keep or drop a record wrongly; the history is a correction only.
- A row of the test is a task of `learner.tasks`, so its kana get the row's number as `lastTask`, but it moves none of the learner's habits: the clock (`lastTaskAt`, the sitting, `gaps`, `sittings` and `taskMs`) stands from the first row of a test to its last, so the time between them is in no interval, gap or sitting. The time before the first row is the learner's, and a `test` event starts a new stop, so the time between two tests runs; the pauses before a test and after it make one, as if the test took no time. An introduction or an answer at the moment of a test row runs the clock from there. The forecast reads the learner's sessions only.
- `LogStats` gains `tested: Readonly<Record<Track, number>>` and `testedTo: Readonly<Record<Track, RowId | null>>`: the row of the last `place` answer of the track in the fold's order, null before any.
- `LearnView` gains `continueFrom: Readonly<Record<Track, RowId | null>>`: the first row of `trackRows(track)` after `testedTo[track]` that has a kana not introduced; null when `testedTo[track]` is null, when no later row has one, or when the track has no kana introduced, so a beginner is never offered to continue (D6, D7).
- `PLACE_SLIP_MISSES` goes into `packages/model/src/constants.ts`. phases.md calls a `place` answer "timed"; PR 1 changes that word (card 1).
- Reason: a right answer in the test is the evidence a recall gives, so the kana is never met as new (the learning goal "Placement"). The time of a test answer measures the first contact with the screen, the layout and the reading of the line more than memory; a credit repeats a part answered minutes before; and a typo is no evidence of not knowing. Each would keep a known kana new or put a lasting error into its difficulty.

### D3. The placement plan

- `createPlacementPlan(deps: { readonly track: Track; readonly rng: Rng; readonly from?: RowId }): SessionPlan` is in `packages/model/src/placement.ts`, exported from `@nekotype/model/session`. The `session-plan` group in `apps/web/vite.config.ts` takes `placement.ts` as well.
- `SessionTask` gains `{ kind: 'place'; row: RowId; keys: readonly LearnKanaKey[] }`.
- `next(input)` takes the rows of `trackRows(track)` in order, from `from` when it is given, after the last one given. A row's `keys` are its kana not introduced in `input.state`, shuffled with `rng`; a row with none is skipped and changes nothing. `next` returns null once the test has ended.
- A kana is given whether or not its parts are learned, unlike the planner's `partsLearned`: when a part's answer fails, the kana built on it (が, きゃ) is still asked and can be placed, and the planner introduces the part later as any new kana. A unit test shows it. Reason: one failed や would otherwise turn up to 11 known kana into kana met as new.
- `record(wrong)`: the last row is known when more than half of its kana were right, `(keys.length − wrong.length) × 2 > keys.length` (a right answer by D2 counts as right). The test ends after `PLACE_STOP_ROWS` = 2 rows in a row not known, or after the last row.
- `count` is the number of rows given; `roundSize` and `roundKana` are null, `roundCount` is 0 and `seen` is empty.
- `PLACE_STOP_ROWS` goes into `packages/model/src/constants.ts`.
- Reason: the app and the simulator run one plan ([ADR 126](docs/adr/126-the-session-plan-in-the-model.md)). The track is learned in order, so two rows missed in a row mark where the learner's knowledge ends; a learner whose knowledge goes on after a gap continues from the next row (D6).

### D4. The simulator

- `SimOptions.placement` becomes `placement?: { readonly track: Track; readonly typos: number; readonly motor: number; readonly continues: number }`, and `Policy.calibrate` goes (§2: nothing uses them). Before day 1 the learner takes the test of `track` on `createPlacementPlan`, answering each kana as it answers a recall, and its answers are `place` events.
  - `typos`: the share of right answers on a kana the learner knows given with 2 rejected keys that name no kana.
  - `motor`: multiplies the motor part of each test answer's time, as `Timing.motor` does (1 is the reference typing speed).
  - `continues`: how many times the learner takes `continueFrom` right after the result, while it is set (0 or 1).
  - The test's time is `ROW_READ_MS` = 1,000 before each row, the answer time of each kana, `ERROR_MS` = 1,000 more for each wrong kana, and `ANSWER_PAUSE_MS` = 400 after each row.
- `learner.ts` gains five profiles of prior memory; every kana not named is never seen:
  - `basic`: the 46 basic kana at a stability of 120 days, last seen 2 days ago;
  - `fading`: the basic kana at 60 days, the others at 20, all last seen 20 days ago;
  - `rusty`: the basic kana at 40 days, the others at 15, all last seen 30 days ago;
  - `patchy`: as `knower`, but the kana of rows n and h, and every kana with one of them as a part, at 3 days, last seen 10 days ago;
  - `holes`: as `knower`, but a quarter of the basic kana drawn with the learner's `Rng`, and every kana with one of them as a part, at 2 days, last seen 10 days ago.
- A kana is known when the learner's recall probability for it just before the test is at least 0.9, and met as new when it is introduced after the test. A false placement is a kana placed while that probability was below 0.5.
- `packages/sim/src/p11.ts`, run as `p9.ts` is, uses 30 seeds and 30 days on the production plan with 3% slips, `typos` 0, `motor` 1 and `continues` 0 unless a line says otherwise. It checks these lines (medians):
  - `knower`, hiragana: the test takes at most 180 s, places at least 95 of 104 kana, and at most 5 known kana are met as new;
  - `knower`, hiragana, `typos` 0.05: at most 5 known kana are met as new;
  - `knower`, katakana: the test takes at most 180 s;
  - `knower`, `basic`, `fading`, `rusty`, `forgot`, `patchy`, `holes` and `beginner`, hiragana: review retention of at least 90%.
- It also prints, without a line: false placements by profile; the test's time at `motor` 1.6 and 2.5; `patchy` with `continues` 0 and 1; the mean difficulty of the placed kana and their share at 8 or more; the reviews waiting, the reviews and the minutes of each of days 1–7; and the lines above at `typos` 0.1.
- The 180 s hold at the reference typing speed, not on every device; PR 2 says so in the spec (card 2).
- Reason: the acceptance of P11 is measured on the plan the app runs, and the learner's typos, typing speed and gaps are what moved the prototypes' figures.

### D5. The store

- `TokensInput.task` gains `'place'`, and `TokensInput` gains `test?: Track`. With it, the store writes `{ t: 'test', at, tz, track }` before the answers, at the same `at` and with the zone `start` takes. The test passes it with its first recorded row only, so a test left before that row leaves nothing in the log.
- The test never calls `startSession` or `endSession`.
- The keystroke intervals of a `place` row do not go into K, so the time of a `place` answer moves nothing: not the fold, and not the time of a later answer.

### D6. The test in the session core

- `LearnSession` gains `startTest(track: Track, from?: RowId)`: as `start()`, on `createPlacementPlan({ track, rng, from })`, without `startSession`, the forecast before, the round or the summary.
- Every test, a continued one included, opens with a break screen of its own (`of: 'test'`), shown before the first row as the round's screen is: it logs nothing and adds no tick, and `start` (Enter, Space or a click) shows the first row. It says how to skip a kana and asks the learner not to guess: a kana they do not know is skipped with Esc and taught later. Its click gives a phone its keyboard, and a row's time starts when the row is shown.
- The stream mechanic builds a `place` task as it builds a fluency run: one line of the row's kana typed as one stream, view `{ kind: 'place', n, row, tokens, keys }`.
  - Its record is `recordTokens({ task: 'place', w: null, answers, test })`, with `test` on the first row only.
  - Its `Judged` shows nothing (`held: false`, `miss: false`, no error and no screens) and gives `wrong`, the kana whose verdict is `wrong` by D2, which the core passes to `plan.record`.
  - The next row follows after `ANSWER_PAUSE_MS`.
- Esc, or the reveal button on a touch screen, shows the current kana's romaji as in a run: it is how the learner skips a kana they do not know, and the kana is then `wrong`.
- When `next` gives null, or on Leave once a row is recorded, the phase is `'result'` with `result: { track, placed: readonly LearnKanaKey[], next: RowId | null, continueFrom: RowId | null }`:
  - `placed`: the kana of the track learned after the test and not introduced before it, in track order;
  - `next`: the first row of the track with a kana not introduced, null when there is none;
  - `continueFrom`: `view.continueFrom[track]` (D2), the same row "Progress" offers.
- The result shows the placed kana as cells of the track's table and the row learning starts from. With `continueFrom`, it says the rows from that row on were not checked and offers `continue the test from row X`, which calls `startTest(track, continueFrom)`. With a placed kana, it says the next days start with reviews of the kana placed. Enter, or its main button, returns to `/`.
- `continueFrom` comes from the `place` answers in the log, so it holds after the result is closed and after a reload, and "Progress" offers it too (D7); the `test` event needs no field for it.
- Leave before any recorded row returns to `/` and leaves nothing in the log.
- The test never changes `settings.learn.track`, and a keystroke of a row renders nothing, as in a run.

### D7. Where the test starts

- On `/` the question takes the action's place while the selected track has no kana introduced (`view.introduced[track] === 0`) and has had no test (`view.stats.tested[track] === 0`), whatever the reason, as phases.md asks. `start from zero` (primary, Enter) starts a session as Continue does, so due reviews of any track still come first; with reviews due (reason `review`), the question's caption gives their number as the reason line does. `take the test` asks for the test of the selected track. So the question comes back for katakana once katakana is selected, even while hiragana reviews are due.
- On the very first visit (`home.first`: no answer on any track) the cat stands over the question, and while `userId` is null a line under its caption offers to sign in: `Learned on another device? Sign in and your progress comes here.`, its `Sign in` a link to `/settings` (decision 179). It goes beyond the design brief, and the maintainer kept it when reviewing the transfer: a learner who has learned on another device then pulls their progress instead of taking the test or starting from zero.
- On `/progress`, under the table, for the track the page shows:
  - while it has a kana not introduced: the line and `take the test`, which asks for a test from the track's first row with a new kana;
  - while `view.continueFrom[track]` is set: `continue the test from row X`, which asks for a test from that row.
  - Both buttons then call `navigate('/')`.
- `entities/learn` holds the request: `requestPlacement(track: Track, from?: RowId): void` and `placementRequest: ReadonlySignal<{ readonly track: Track; readonly from: RowId | null } | null>`. Every button calls `requestPlacement`. The learn page starts the test whenever a request waits and the store is ready: it loads the session runtime as `startSession` does, opens it on the request's track, sets the signal back to null and calls `startTest(track, from)`. A request does not survive a reload.
- Reason: the test runs where sessions run, so it needs no route and no chunk of its own; the question follows phases.md, so switching tracks with reviews due never loses it.

### D8. The mnemonics

- A dictionary part `mnemonics` (`shared/i18n/parts/mnemonics/{en,ru}.ts`; `DictionaryPart` gains it) holds:
  - `mnemonic.h.<romaji>` and `mnemonic.k.<romaji>`: the 46 basic kana of each script, `<romaji>` its `displayRomaji` (`mnemonic.h.shi`, `mnemonic.k.n`, `mnemonic.h.wo`);
  - `mnemonic.mark` with `{kana}`, `{base}`, `{mark}`, `{from}`, `{to}`, for a kana of one character with ゛ or ゜, ヴ included (が: か, ゛, `ka`, `ga`);
  - `mnemonic.small` with `{kana}`, `{first}`, `{small}`, `{to}`, for a kana of two characters (きゃ: き, ゃ, `kya`; ファ: フ, ァ, `fa`). Both shared hints stay: phases.md asks for them, and the details show no build introduction.
- `mnemonicOf(key: LearnKanaKey): string | null` is in `entities/learn`, exported by its `index.ts`. It takes the key and the parameters from the kana table: the base by canonical decomposition, as the dependencies take it, and the romaji by `displayRomaji`. It returns null while the part is not loaded.
- The texts are drafted by PR 3 and reviewed by the maintainer (M4):
  - at most 80 characters, tying the shape to the sound, with the kana's `displayRomaji` as a word in the text;
  - the sound, not the spelling: an English text names a word by its sound ("unicorn" and "use" say /juː/, "apple" says /æ/); a Russian one minds the iotated е, ю, я and ё (や, ゆ, よ match я, ю, ё) and gives し, ち and つ by their sound ("щи", "чи", "цу"), not by the letters of the romaji;
  - a kana in the text is the kana itself, its twin in the other script, or one earlier in track order: a kana the learner has not met does not help;
  - each kana of a similar pair (`packages/engine/src/data/similar.ts`) names the feature that tells it from the other and never contradicts the pair's line (`session.pair.*`); シ/ツ and ソ/ン name the direction of their strokes;
  - a katakana's mnemonic may use the shape of its hiragana (カ/か, キ/き, ヘ/へ, リ/り, モ/も, ヤ/や), without repeating what the transfer introduction shows;
  - English and Russian each written for its reader, not translated from the other;
  - no kanji, emoji or stereotypes;
  - original, not taken from published sets (Tofugu, WaniKani, Heisig).
- Unit tests check the length, the placeholders, the romaji in each basic text and the kana a text may hold. M4's table is grouped by the pairs of `similar.ts`, with each pair's line beside it.
- They are source files of the project under its licence, not output of the content pipeline (D19, O9).

### D9. Where the mnemonics show

- An introduction of a kana (plain, transfer or build) shows `mnemonicOf(key)` in its notice line from the moment it is shown; a layout or IME notice takes the line instead. A rule introduction and a test row show none.
- The held error of a typed kana whose keys named no kana or that was revealed shows the right kana's mnemonic. `TaskError` gains `mnemonic: string | null`: `mnemonicOf(right)` from `typedError` with `yours` null and from `runError` with `named` null, null for every other error. An error that named another kana shows its pair's line ([ADR 132](docs/adr/132-a-typed-error-names-a-similar-kana.md)) and no mnemonic, so the two never show together. It covers a recall, a build, the first wrong kana of a word or a run, and the failed review of a placed kana.
- The kana details show it right of the strokes, at the place of decision 174.
- The part loads with the session runtime and with the kana details, and is prefetched on idle with the other parts of the current language. It is optional: until it has loaded, or after it failed, no mnemonic shows, and it never delays a task, an error or the dialog, unlike the parts of [ADR 121](docs/adr/121-the-sessions-lazy-parts.md), which fail their screen.
- The view takes the text when the task is shown and the error in the deferred record, never in a key handler.
- Reason: an introduction is not held, so its mnemonic is shown while the learner types; the held error waits for Enter right after recall failed, and it reaches the kana the test placed, which skip their introduction.

## 4. Design brief

For M1, in a workbench "Nekotype · P11 design" by the [design workflow](docs/design/workflow.md); decisions from 179, strings in `en` and `ru`.

1. **The first visit on `/`**, for hiragana and for katakana (after `start katakana`): the question, its two actions and its caption in the action's place, with the path under it as on a first visit; also the question while reviews are due, its caption giving their number (D7). "Later phases" sketch it.
2. **The test:**
   - its opening screen, as the round's: the track, a line on how the test goes, how to skip a kana and "do not guess: press Esc, and the kana will be taught", and `start` (Enter);
   - the session line: the test, its track and its progress through the track's rows (as "line 3 of 26" or as the track's cells filling), without the row's name, which would give the consonant away;
   - a row as one line of 1–5 kana, with the caret and the buffer of a run;
   - a caption that tells the learner to skip a kana they do not know with Esc, or with the button on a touch screen;
   - no feedback after a row, the next one after 400 ms, and Leave, which leads to the result once a row is recorded.
3. **The result:** the kana placed as cells of the track's table, the row learning starts from, and the action back to `/` (Enter). When kana were placed: the line that the next days start with reviews of them. When the test stopped before the last row of a track with a kana learned: the rows not checked and `continue the test from row X` (D6). Also the result with nothing placed, and the result of a test left early.
4. **`/progress`:** the line and `take the test` under the table, as sketched; `continue the test from row X` beside it when the last test stopped early (D7); nothing once every kana of the track is introduced.
5. **The mnemonic:** one or two lines of `ui-body` in an introduction's notice line, right of the strokes in the details, and on the held error of a typed kana whose keys named no kana, where a similar pair's line would be (D9); how a kana inside the text is set; nothing while the part loads, with the line keeping its height.

PR 4 removes this section and writes the decision numbers into cards 4–6.

## 5. Rules of the phase

- PR 1, PR 2 and PR 6 make risky changes (`AGENTS.md`, "Advisor"): PR 1 the log, the sync, the IndexedDB schema and `packages/model`, PR 2 `packages/model`, PR 6 the budget script. Before the push the executor commits, prints `git diff origin/main...HEAD` and has the advisor review it.
- PR 1 is opened as a draft (`gh pr create --draft`) whose description begins with M2's checklist, one line per device; the executor never marks it ready.
- No code of a P11 screen comes before M1 is done. PR 4 copies the export into `docs/design/source/`; if ADR 136 is not merged by then, the export goes in its own pull request first, by the design workflow.

## 6. Maintainer's manual steps

### M1. The design session

Approve the workbench's rounds in the chat, then its transfer into the design system. Blocks PRs 4, 5 and 6.

### M2. Every device synced before format 5

On every device where you are signed in, open production, wait for `synced` and tick the device in PR 1's checklist. A device used as a guest loses its data in the reset. Then mark PR 1 ready and merge it. Blocks the merge of PR 1.

### M3. After format 5 is deployed

Open production on each device: the local data is reset (schema 9) and pulled back. Check that `/progress` shows your kana, and report a loss in PR 1. Blocks PR 7.

### M4. The mnemonics

Read the table in PR 3's description, then approve it or list what to change. Blocks the merge of PR 3.

## 7. Pull requests

| PR  | Branch                   | Depends on          |
| --- | ------------------------ | ------------------- |
| 1   | `p11-01-log-format-5`    | M2 before the merge |
| 2   | `p11-02-placement-plan`  | PR 1                |
| 3   | `p11-03-mnemonics`       | M4 before the merge |
| 4   | `p11-04-test-screen`     | PR 1, PR 2, M1      |
| 5   | `p11-05-first-visit`     | PR 4                |
| 6   | `p11-06-mnemonics-shown` | PR 3, PR 4          |
| 7   | `p11-07-close`           | PR 5, PR 6, M3      |

PRs 1, 3 and M1 can start at once; PR 2 follows PR 1.

### PR 1 — Log format 5

- **Branch:** `p11-01-log-format-5`. **Depends on:** nothing; a draft until M2.
- **Goal:** D1, D2 and D5: the `place` task and the `test` event through the types, the codec, the fold, the statistics, the view, the store and the server.
- **Done when:**
  - the codec round-trips both, and a page of format 4 decodes and encodes back to the same bytes;
  - `POST /api/sync` answers `400` to `v` 4, and a database of schema 8 is reset;
  - a fold test covers each rule of D2: a right answer and one with 2 rejected keys introduce a new kana as learned with `firstMemory(3)` and no credit to its parts; an answer that is not `ok` with no rejected key, 3 rejected keys, a reveal or a named kana leave it new; `ms` changes nothing the fold keeps; the clock of the habits stands from the first row of a test to its last; an answer on an introduced kana is `good` or `again` by the step rule and moves no outcome; `tested`, `testedTo` and `continueFrom` follow the answers, and `continueFrom` stays null on a track with no kana introduced;
  - a property test shows two devices converge with `place` and `test` events, and the digests of `fold.digest.test.ts` do not change;
  - the forecast history drops a record shown before a test that placed a kana of its row, whatever the sessions between and the devices' clocks, and settles one shown after it from its sessions;
  - the store writes `test` with the first row only and keeps the keystrokes of a test row out of K;
  - preview: the app starts empty and behaves as before.
- **Spec:** metrics.md (the task type, the event, `LogStats`, K), learning.md ("Memory and phases": the grade of `place`, whose time is logged and grades nothing, and the test off the learner's clock; the forecast history), storage-sync.md and backend.md (format 5, schema 9), phases.md (item 12: "an answer of the task type `place`, its time logged" instead of "a timed answer", and an answer on an introduced kana graded `good` or `again` instead of "as a recall"). Writes ADR 137, the log format 5 and the placement answer as evidence (the next free number if 137 is taken).
- **Size:** about 650 lines.

### PR 2 — The placement plan and its simulation

- **Branch:** `p11-02-placement-plan`. **Depends on:** PR 1.
- **Goal:** D3 and D4.
- **Done when:**
  - a unit test covers each rule of D3: the rows in order with their new kana only, from `from` when it is given, the shuffle by the `Rng`, a row with no new kana skipped, a kana asked and placed while its part stays new, the known rule at its edge (2 of 4 right is not known, 3 of 5 is), and the end after 2 rows not known in a row and after the last row;
  - `p11.ts` meets every line of D4 and prints its report, and `p9.ts` prints the same tables as on `main`; both outputs are in the description.
- **Spec:** learning.md, a section "The placement test" with the rules of D3; spec/README.md ("Placement") and phases.md (item 12, acceptance): the 3 minutes are at the simulator's reference typing speed, and a known kana is one whose recall probability before the test is at least 0.9.
- **Size:** about 750 lines.

### PR 3 — The mnemonics

- **Branch:** `p11-03-mnemonics`. **Depends on:** nothing; a draft until M4.
- **Goal:** D8: the part in both languages and `mnemonicOf`. Nothing shows them yet.
- **Done when:** unit tests show that every learnable kana of both scripts has a mnemonic in both languages, that the keys of `en` and `ru` match, that each text is at most 80 characters and holds the placeholders of its template and no kanji or emoji, that each basic kana's text holds its `displayRomaji` as a word, and that every kana in a text is the kana, its twin or one earlier in track order. The description holds the table kana · en · ru for M4, grouped by the pairs of `similar.ts` with each pair's line.
- **Spec:** content.md (the mnemonics are written by hand as dictionary strings, O9, with the rules of D8).
- **Size:** about 500 lines.

### PR 4 — The test and its result

- **Branch:** `p11-04-test-screen`. **Depends on:** PR 1, PR 2, M1.
- **Goal:** D6 without the result's `continueFrom`, with the test and its result as the export draws them; `startTest` takes `from` already, and PR 5 adds the rows not checked and `continue the test from row X`. It copies the export in and edits this plan: the design brief out, the decision numbers into cards 4–6.
- **Done when:**
  - unit tests of the core: the opening screen logs nothing, the rows follow without a held screen, only the first row writes `test`, a test from `from` starts at that row, Leave after a recorded row shows the result and Leave before it returns to `/`, and the result lists the placed kana and the next row, with the line on reviews when a kana was placed;
  - a keystroke of a row renders nothing (`session-screen.test.tsx`), and the latency job holds;
  - the opening screen, the test and the result work from the keyboard and are named for screen readers;
  - the budgets before and after are in the description; preview: nothing starts the test yet.
- **Spec:** learning.md (the test's screen and result), frontend.md (the test in the session runtime).
- **Size:** about 850 lines without the export.

### PR 5 — The first visit and "Progress"

- **Branch:** `p11-05-first-visit`. **Depends on:** PR 4.
- **Goal:** D7, the very first visit's cat and sign-in line included, and the continuation of D6: the result's `continueFrom`, its rows not checked and `continue the test from row X`.
- **Done when:**
  - unit tests of the question's rule: each track, the reasons `new` and `review` (the question shows with reviews due), a kana introduced, a test already taken; of the very first visit: the cat only with no answer on any track, the sign-in line only then and while signed out, its link to `/settings`; of "Progress": `take the test` while a kana is not introduced, `continue the test from row X` while `continueFrom` is set; and of the result: the rows not checked and `continue the test from row X` while `continueFrom` is set, which starts a test from that row;
  - an e2e takes the test from a first visit: the vowels and the k row right, the s and t rows wrong; it sees the result and finds the vowels and the k row learned on `/progress`;
  - an e2e starts the katakana test from `/progress`;
  - preview: the first visit asks and, signed out, offers to sign in; "Progress" starts the test, and the result and "Progress" continue it.
- **Spec:** learning.md (`/`: the question in the action's place, the very first visit's cat and sign-in line with its rule, and the reason `new` no longer naming the first visit, which now asks; the test's result), metrics.md ("Progress").
- **Size:** about 600 lines.

### PR 6 — Mnemonics on screen

- **Branch:** `p11-06-mnemonics-shown`. **Depends on:** PR 3, PR 4.
- **Goal:** D9.
- **Done when:**
  - unit tests: an introduction shows the mnemonic, a layout notice replaces it, and a part not loaded shows none and delays nothing; the details show it; a typed error whose keys named no kana or that was revealed carries the right kana's mnemonic, and one that named another kana carries none and shows its pair's line; a keystroke still renders nothing;
  - `check-budget.mjs` counts the `mnemonics` parts among the chunks kept out of the first load, the budgets before and after are in the description, and the advisor has reviewed the change (§5);
  - preview: the first introduction shows あ's mnemonic, a recall skipped with Esc shows its kana's mnemonic on the error, and a kana's details show its own.
- **Spec:** learning.md ("Introduction" and the error of a typed task), frontend.md ("Loading").
- **Size:** about 550 lines.

### PR 7 — Close P11

- **Branch:** `p11-07-close`. **Depends on:** PR 5, PR 6, M3.
- **Goal:** checks every acceptance item of P11 in [phases.md](docs/spec/phases.md) with its test, writes its "Closed" line, and moves this plan to `docs/archive/` with its row in `docs/README.md`.
- **Done when:** the description names the test or check of each item, with the output of `p11.ts` and the budgets, and `docs/architecture/` describes P11.
- **Spec:** phases.md (P11 closed).
- **Size:** about 200 lines.

## 8. Risks

- **A tab left open on format 4** gets `400` after the deploy and stops syncing until it is reloaded (A28); M2 and M3 keep the maintainer's devices safe.
- **A beginner who takes the test** meets 2 rows they do not know. Esc and the end after 2 rows keep it under a minute (38 s in the prototype), nothing is introduced, and nothing is offered to continue.
- **A wave of reviews:** kana placed together come due together, 1–3 days later. A learner who placed every hiragana has up to 46 reviews waiting and up to 52 in a day, about 3 minutes, inside the daily time of the spec. The planner takes them by predicted recall as it takes any review, the result says the next days start with reviews, and `p11.ts` reports reviews and minutes a day; a change to D2's grades needs a new run of it.
- **A guess placed by elimination inside a row:** the opening screen asks not to guess and the session line does not name the row; a placed kana that fails its first review is relearned as any lapse and shows its mnemonic on the error (D9).
- **A gap of rows stops the test:** the result and "Progress" offer to continue from the row after it (D6, D7), and `p11.ts` reports `patchy` with and without it.
- **A slow typist or a phone:** the 180 s hold at the reference typing speed; `p11.ts` reports the test at 1.6 and 2.5 times the motor time, and Leave keeps what was placed.
- **`TRACK_LAG` after a test of the other track:** a test from "Progress" that places a few kana of the other track makes the planner pull that track's introductions into sessions of the selected one. P11 keeps it; changing it is a change of the planner, left open (O14).
- **Two devices testing one track at once:** D2's rule for an introduced kana keeps the fold the same on both, and the second test asks only for what has not synced yet.
- **The mnemonics are a matter of taste:** M4 reviews them before they ship, and a text can change later without code.
