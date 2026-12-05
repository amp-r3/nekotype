# P11 plan: start

Working file of phase P11 ([phases.md](docs/spec/phases.md), item 12), written by the [phase plans guide](docs/guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P11 starts learning where the learner is: a learner who knows kana is placed by a short test, and a beginner gets a memory aid for each shape.

- **The first visit of a track** asks whether the learner knows its kana: `start from zero` starts a session as before, `take the test` starts the placement test.
- **The placement test** goes through the rows of the track in order. A row's new kana are typed as one line; a right answer introduces its kana as learned, with a first memory graded by the answer's time. The test stops after 2 rows in a row the learner does not know and shows what it placed and where learning starts. "Progress" offers it again for the track it shows.
- **Mnemonics** for the shapes of the 46 basic kana of each script, in English and Russian, and two shared hints: one for the kana with ゛ or ゜, one for the kana of two characters. An introduction shows the kana's mnemonic, and so do its details.

It leaves out the sound (P10), the words the learner can read (P12), the rules of っ and ー in the test (sessions still introduce them), a test by recognition, and any change to the planner or to the session plan of a learning session.

## 2. What was checked

Written on 2026-12-05 against `main` at e5da550. It assumes ADR 136 (pull request #288): the advisor reviews only risky changes, and a design export goes in with the next code pull request.

- `packages/model/src/fold.ts` (`applyAnswer`) introduces a kana that an answer finds new, as `learning` with `firstMemory(1)`; `fsrs.ts` `firstMemory(g)` gives the first stability of each grade (hard 1.29 days, good 2.31).
- Only a `recall` on a learned kana moves `observed` and the review outcomes (A55). Confusions are kept apart from the items (`fold.ts`, `confusion`), so an answer on a kana that stays new can still count one.
- `grade.ts` grades a recall against the line of its task's pace and a single slip as `hard` ([ADR 115](docs/adr/115-answer-time-graded-against-the-learners-pace.md), [ADR 127](docs/adr/127-the-model-on-the-production-plan.md)); `pace.ts` keeps a pace per task type and device, with no line before `PACE_MIN` = 20 answers.
- The session core (`apps/web/src/pages/learn/model/session.ts`) runs any `SessionPlan`: `next` when a task is shown, `record` with the verdicts of the deferred record. The stream mechanic (`stream.ts`) types a line of kana as one stream and records it through `recordTokens` at one `at`; `TokensInput.task` is `'word' | 'fluency'`.
- The learn store writes `start` in `startSession` and `end` in `endSession`. `LogStats.introducedIn` holds, for each kana, the number of `start` events folded before its introduction; only the forecast history reads it, and it drops a record settled at 0 sessions (`entities/learn/model/forecasts.ts`).
- The home's first visit is "no answer on any track" (`pages/learn/model/home.ts`); `/progress` has a track switch of its own.
- Dictionary parts are `shared/i18n/parts/<part>/{en,ru}.ts` with `{name}` placeholders. `kana-details-dialog.tsx` leaves the mnemonic's place right of the strokes (decision 174), and the export's "Later phases" sketch the question on `/`, the line on "Progress" and the mnemonic's places.
- A prototype of D2–D4 in `packages/sim`, not committed (its figures are in the description of the pull request that added this plan). On 30 seeds and 30 days:
  - a learner who knows every kana places 99.5 of 104 hiragana in 140 s (p90 148 s), and 120 of 125 katakana in 166 s;
  - every profile keeps a review retention of 98.7–100%;
  - a beginner spends 38 s on the test and then learns as before.

## 3. Decisions

### D1. Log and sync format 5

- `TaskKind` gains `'place'`: one kana of a test row. Its answer has the fields of a fluency run's kana: `ok`, `ms` (the token's time, as `recordTokens` computes it), `hint` (a reveal), `wrong` (the kana its typed romaji named, [ADR 132](docs/adr/132-a-typed-error-names-a-similar-kana.md)), `alt: null`, `misses` (rejected keys, at most 9) and `w: null`.
- A new event `test`: `EventId & { t: 'test'; tz: number; track: Track }`, encoded `[dt, 't', tz, track]`. Its `track` is the string `'hiragana'` or `'katakana'`, and its `tz` is bounded as `start`'s. `LogEvent`, `EventDraft` and the codec's guard gain it.
- `SYNC_FORMAT_VERSION` = 5. The server refuses any other `v` with `400 invalid_body`; a page of format 4 is a page of format 5, so stored rows are pulled as they are.
- IndexedDB `SCHEMA_VERSION` = 9, with the reset of [ADR 061](docs/adr/061-schema-reset-before-release.md): a tab of format 4 must not read events it does not know.
- Reason: a test answer is graded and introduces kana unlike a recall, and the fold needs the test's track and zone.

### D2. The fold of `place` and `test` (ADR 137)

- `place` is timed (`TimedTask`), with a pace of its own. Its answer is graded as a `recall` is (`grade.ts`), against the line of the `place` pace.
- On a kana not introduced:
  - grade 2 or 3: the kana is introduced as `learned`, with `memory` = `firstMemory(grade)`, `lastAt` = `stepAt` = `at`, `lastDay` its day, `streak` = `GRADUATE` and `lastTask` the task's number. `introducedIn` is noted as an introduction notes it, and the kana's learned parts get what a recall gives them;
  - grade 1: the kana stays new; a kana the answer named adds a confusion.
- On an introduced kana (another device introduced it meanwhile) it is graded as a recall, by the step rule of [ADR 131](docs/adr/131-a-recall-counts-once-its-step-has-passed.md).
- A `place` answer never moves an outcome list or `observed`, and is not in the kana's recall statistics (`noteAnswer` keeps `recall` and `recognition` only). It counts in its day's answers, so a test day counts for the streak.
- `test` sets `learner.tz[dev]` as `start` does and adds 1 to `LogStats.tested[track]`. It is not a session: `started` and `finished` do not move. A placed kana's `introducedIn` is therefore the number of sessions before the test, and a forecast record whose row the test placed settles at 0 sessions and is dropped.
- `LogStats` gains `tested: Readonly<Record<Track, number>>`.
- Reason: a right answer in the test is the evidence a recall gives, so the kana is never met as new (the learning goal "Placement"), and a slow answer brings its first review sooner.

### D3. The placement plan

- `createPlacementPlan(deps: { readonly track: Track; readonly rng: Rng }): SessionPlan` is in `packages/model/src/placement.ts`, exported from `@nekotype/model/session`. The `session-plan` group in `apps/web/vite.config.ts` takes `placement.ts` as well.
- `SessionTask` gains `{ kind: 'place'; row: RowId; keys: readonly LearnKanaKey[] }`.
- `next(input)` takes the rows of `trackRows(track)` in order, after the last one given. A row's `keys` are its kana not introduced in `input.state`, shuffled with `rng`; a row with none is skipped and changes nothing. `next` returns null once the test has ended.
- `record(wrong)`: the last row is known when more than half of its kana were right, `(keys.length − wrong.length) × 2 > keys.length` (a slip is right). The test ends after `PLACE_STOP_ROWS` = 2 rows in a row not known, or after the last row.
- `count` is the number of rows given; `roundSize` and `roundKana` are null, `roundCount` is 0 and `seen` is empty.
- `PLACE_STOP_ROWS` goes into `packages/model/src/constants.ts`.
- Reason: the app and the simulator run one plan ([ADR 126](docs/adr/126-the-session-plan-in-the-model.md)). The track is learned in order, so two rows missed in a row mark where the learner's knowledge ends.

### D4. The simulator

- `SimOptions` gains `placement?: Track`: before day 1 the learner takes the test of that track on `createPlacementPlan`, answering each kana as it answers a recall, and its answers are `place` events. The test's time is `ROW_READ_MS` = 1,000 before each row, the answer time of each kana, `ERROR_MS` = 1,000 more for each wrong kana, and `ANSWER_PAUSE_MS` = 400 after each row.
- `learner.ts` gains three profiles of prior memory:
  - `basic`: the 46 basic kana at a stability of 120 days, last seen 2 days ago; the rest never seen;
  - `fading`: the basic kana at 60 days, the others at 20, all last seen 20 days ago;
  - `rusty`: the basic kana at 40 days, the others at 15, all last seen 30 days ago.
- `packages/sim/src/p11.ts`, run as `p9.ts` is, uses 30 seeds and 30 days on the production plan with 3% slips. It prints its table and checks these lines (medians):
  - `knower`, hiragana: the test takes at most 180 s and places at least 95 of 104 kana, and at most 5 kana are introduced as new while the learner's recall probability for them is at least 0.9;
  - `knower`, katakana: the test takes at most 180 s;
  - `knower`, `basic`, `fading`, `rusty`, `forgot` and `beginner`, hiragana: review retention of at least 90%.
- Reason: the acceptance of P11 is measured on the plan the app runs.

### D5. The store

- `TokensInput.task` gains `'place'`, and `TokensInput` gains `test?: Track`. With it, the store writes `{ t: 'test', at, tz, track }` before the answers, at the same `at` and with the zone `start` takes. The test passes it with its first recorded row only, so a test left before that row leaves nothing in the log.
- The test never calls `startSession` or `endSession`.

### D6. The test in the session core

- `LearnSession` gains `startTest(track: Track)`: as `start()`, on `createPlacementPlan({ track, rng })`, without `startSession`, the forecast before, the round or the summary.
- The test opens with a break screen of its own (`of: 'test'`), shown before the first row as the round's screen is: it logs nothing and adds no tick, and `start` (Enter, Space or a click) shows the first row. Its click gives a phone its keyboard, and a row's time starts when the row is shown.
- The stream mechanic builds a `place` task as it builds a fluency run: one line of the row's kana typed as one stream, view `{ kind: 'place', n, row, tokens, keys }`.
  - Its record is `recordTokens({ task: 'place', w: null, answers, test })`, with `test` on the first row only.
  - Its `Judged` shows nothing (`held: false`, `miss: false`, no error and no screens) and gives `wrong`, the kana with verdict `wrong`, which the core passes to `plan.record`.
  - The next row follows after `ANSWER_PAUSE_MS`.
- Esc, or the reveal button on a touch screen, shows the current kana's romaji as in a run: it is how the learner skips a kana they do not know, and the kana is then `wrong`.
- When `next` gives null, the phase is `'result'` with `result: { track, placed: readonly LearnKanaKey[], next: RowId | null }`. `placed` is the kana of the track learned after the test and not introduced before it, in track order; `next` is the first row of the track with a kana not introduced, null when there is none. Enter, or the result's button, returns to `/`.
- Leave keeps the rows recorded and returns to `/` without a result.
- The test never changes `settings.learn.track`, and a keystroke of a row renders nothing, as in a run.

### D7. Where the test starts

- On `/` the question takes the action's place while three things hold: the selected track has no kana introduced (`view.introduced[track] === 0`), it has had no test (`view.stats.tested[track] === 0`), and the reason is `new`. `start from zero` (primary, Enter) starts a session as Continue does, and `take the test` asks for the test of the selected track. So the question comes back for katakana once katakana is selected, and never hides due reviews.
- On `/progress`, under the table: the line and `take the test` for the track the page shows, while it has a kana not introduced. The button asks for the test of that track and then calls `navigate('/')`.
- `entities/learn` holds the request: `requestPlacement(track: Track): void` and `placementRequest: ReadonlySignal<Track | null>`. Both buttons call `requestPlacement`. The learn page starts the test whenever a request waits and the store is ready: it loads the session runtime as `startSession` does, opens it on the request's track, sets the signal back to null and calls `startTest`. A request does not survive a reload.
- Reason: the test runs where sessions run, so it needs no route and no chunk of its own.

### D8. The mnemonics

- A dictionary part `mnemonics` (`shared/i18n/parts/mnemonics/{en,ru}.ts`; `DictionaryPart` gains it) holds:
  - `mnemonic.h.<romaji>` and `mnemonic.k.<romaji>`: the 46 basic kana of each script, `<romaji>` its `displayRomaji` (`mnemonic.h.shi`, `mnemonic.k.n`, `mnemonic.h.wo`);
  - `mnemonic.mark` with `{kana}`, `{base}`, `{mark}`, `{from}`, `{to}`, for a kana of one character with ゛ or ゜, ヴ included (が: か, ゛, `ka`, `ga`);
  - `mnemonic.small` with `{kana}`, `{first}`, `{small}`, `{to}`, for a kana of two characters (きゃ: き, ゃ, `kya`; ファ: フ, ァ, `fa`).
- `mnemonicOf(key: LearnKanaKey): string | null` is in `entities/learn`, exported by its `index.ts`. It takes the key and the parameters from the kana table: the base by canonical decomposition, as the dependencies take it, and the romaji by `displayRomaji`. It returns null while the part is not loaded.
- The texts are drafted by PR 3 and reviewed by the maintainer (M4):
  - at most 80 characters, tying the shape to the sound, with the romaji as it is displayed;
  - English and Russian each written for its reader, not translated from the other;
  - no kanji, emoji or stereotypes;
  - original, not taken from published sets (Tofugu, WaniKani, Heisig);
  - a katakana's mnemonic stands without its hiragana's.
- They are source files of the project under its licence, not output of the content pipeline (D19, O9).

### D9. Where the mnemonics show

- An introduction of a kana (plain, transfer or build) shows `mnemonicOf(key)` in its notice line from the moment it is shown; a layout or IME notice takes the line instead. A rule introduction and a test row show none.
- The kana details show it right of the strokes, at the place of decision 174.
- The part loads with the session runtime and with the kana details, and is prefetched on idle with the other parts of the current language. It is optional: until it has loaded, or after it failed, no mnemonic shows, and it never delays a task or the dialog, unlike the parts of [ADR 121](docs/adr/121-the-sessions-lazy-parts.md), which fail their screen.
- The view takes the text when the task is shown, never in a key handler.

## 4. Design brief

For M1, in a workbench "Nekotype · P11 design" by the [design workflow](docs/design/workflow.md); decisions from 179, strings in `en` and `ru`.

1. **The first visit on `/`**, for hiragana and for katakana (after `start katakana`): the question, its two actions and its caption in the action's place, with the path under it as on a first visit. "Later phases" sketch it.
2. **The test:**
   - its opening screen, as the round's: the track, a line on how the test goes and how to skip a kana, and `start` (Enter);
   - the session line: the test, its track and the row, with no total, since the test ends by itself;
   - a row as one line of 1–5 kana, with the caret and the buffer of a run;
   - a caption that tells the learner to skip a kana they do not know with Esc, or with the button on a touch screen;
   - no feedback after a row, the next one after 400 ms, and Leave.
3. **The result:** the kana placed (as cells of the table, or as a count against the track's total), the row learning starts from, and the action back to `/` (Enter); also the result with nothing placed.
4. **`/progress`:** the line and `take the test` under the table, as sketched, and nothing once every kana of the track is introduced.
5. **The mnemonic:** one or two lines of `ui-body` in an introduction's notice line and right of the strokes in the details; how a kana inside the text is set; nothing while the part loads, with the line keeping its height.

PR 4 removes this section and writes the decision numbers into cards 4–6.

## 5. Rules of the phase

- PR 1 and PR 2 change the log, the sync, the IndexedDB schema and `packages/model`. Before the push the executor commits, prints `git diff origin/main...HEAD` and has the advisor review it (`AGENTS.md`, "Advisor").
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
- **Goal:** D1, D2 and D5: the `place` task and the `test` event through the types, the codec, the fold, the statistics, the store and the server.
- **Done when:**
  - the codec round-trips both, and a page of format 4 decodes and encodes back to the same bytes;
  - `POST /api/sync` answers `400` to `v` 4, and a database of schema 8 is reset;
  - a fold test covers each rule of D2, and a property test shows two devices converge with `place` and `test` events;
  - the store writes `test` with the first row only;
  - preview: the app starts empty and behaves as before.
- **Spec:** metrics.md (the task type, the event, `LogStats`), learning.md ("Memory and phases"), storage-sync.md and backend.md (format 5, schema 9). Writes ADR 137, the log format 5 and the placement answer as evidence (the next free number if 137 is taken).
- **Size:** about 650 lines.

### PR 2 — The placement plan and its simulation

- **Branch:** `p11-02-placement-plan`. **Depends on:** PR 1.
- **Goal:** D3 and D4.
- **Done when:**
  - a unit test covers each rule of D3: the rows in order with their new kana only, the shuffle by the `Rng`, a row with no new kana skipped, the known rule at its edge (2 of 4 right is not known, 3 of 5 is), and the end after 2 rows not known in a row and after the last row;
  - `p11.ts` meets every line of D4, and `p9.ts` prints the same tables as on `main`; both outputs are in the description.
- **Spec:** learning.md, a section "The placement test" with the rules of D3.
- **Size:** about 700 lines.

### PR 3 — The mnemonics

- **Branch:** `p11-03-mnemonics`. **Depends on:** nothing; a draft until M4.
- **Goal:** D8: the part in both languages and `mnemonicOf`. Nothing shows them yet.
- **Done when:** unit tests show that every learnable kana of both scripts has a mnemonic in both languages, that the keys of `en` and `ru` match, and that each text is at most 80 characters, holds the placeholders of its template and no kanji or emoji. The description holds the table kana · en · ru for M4.
- **Spec:** content.md (the mnemonics are written by hand as dictionary strings, O9).
- **Size:** about 450 lines.

### PR 4 — The test and its result

- **Branch:** `p11-04-test-screen`. **Depends on:** PR 1, PR 2, M1.
- **Goal:** D6, with the test and its result as the export draws them. It copies the export in and edits this plan: the design brief out, the decision numbers into cards 4–6.
- **Done when:**
  - unit tests of the core: the opening screen logs nothing, the rows follow without a held screen, only the first row writes `test`, Leave keeps the rows, and the result lists the placed kana and the next row;
  - a keystroke of a row renders nothing (`session-screen.test.tsx`), and the latency job holds;
  - the budgets before and after are in the description; preview: nothing starts the test yet.
- **Spec:** learning.md (the test's screen and result), frontend.md (the test in the session runtime).
- **Size:** about 850 lines without the export.

### PR 5 — The first visit and "Progress"

- **Branch:** `p11-05-first-visit`. **Depends on:** PR 4.
- **Goal:** D7.
- **Done when:**
  - unit tests of the question's rule: each track, a reason other than `new`, a test already taken;
  - an e2e takes the test from a first visit: the vowels and the k row right, the s and t rows wrong; it sees the result and finds the vowels and the k row learned on `/progress`;
  - an e2e starts the katakana test from `/progress`;
  - preview: the first visit asks, and "Progress" starts the test.
- **Spec:** learning.md (`/`), metrics.md ("Progress").
- **Size:** about 500 lines.

### PR 6 — Mnemonics on screen

- **Branch:** `p11-06-mnemonics-shown`. **Depends on:** PR 3, PR 4.
- **Goal:** D9.
- **Done when:**
  - unit tests: an introduction shows the mnemonic, a layout notice replaces it, and a part not loaded shows none and delays nothing; the details show it;
  - `check-budget.mjs` counts the `mnemonics` parts among the chunks kept out of the first load, and the budgets before and after are in the description;
  - preview: the first introduction shows あ's mnemonic, and a kana's details show its own.
- **Spec:** learning.md ("Introduction"), frontend.md ("Loading").
- **Size:** about 400 lines.

### PR 7 — Close P11

- **Branch:** `p11-07-close`. **Depends on:** PR 5, PR 6, M3.
- **Goal:** checks every acceptance item of P11 in [phases.md](docs/spec/phases.md) with its test, writes its "Closed" line, and moves this plan to `docs/archive/` with its row in `docs/README.md`.
- **Done when:** the description names the test or check of each item, with the output of `p11.ts` and the budgets, and `docs/architecture/` describes P11.
- **Spec:** phases.md (P11 closed).
- **Size:** about 200 lines.

## 8. Risks

- **A tab left open on format 4** gets `400` after the deploy and stops syncing until it is reloaded (A28); M2 and M3 keep the maintainer's devices safe.
- **A beginner who takes the test** meets 2 rows they do not know. Esc and the end after 2 rows keep it under a minute (38 s in the prototype), and nothing is introduced.
- **A wave of reviews:** kana placed together come due together, 1–3 days later. The planner takes them by predicted recall as it takes any review, and `p11.ts` reports reviews and minutes a day; a change to D2's grades needs a new run of it.
- **Two devices testing one track at once:** D2's rule for an introduced kana keeps the fold the same on both, and the second test asks only for what has not synced yet.
- **The mnemonics are a matter of taste:** M4 reviews them before they ship, and a text can change later without code.
