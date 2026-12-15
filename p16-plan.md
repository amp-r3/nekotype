# P16 plan: fixes from the UX audit

Working file of phase P16 ([phases.md](docs/spec/phases.md), item 17), written by the [phase plans guide](docs/guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P16 fixes what the UX audit of 2026-12-13 found. The [report of causes](docs/reports/2026-12-14-ux-audit-causes.md) explains its 49 items and adds 7 observations. This plan gives each of them a fix, or a reason to leave it as it is. The maintainer settled the product questions on 2026-12-14.

- **The katakana track teaches katakana.** Two places are kept for the selected track, whatever the other track holds.
- **A typo is no error.** A wrong letter erased at once does not spoil the answer. After a wrong letter Enter shows the answer, and the mnemonic comes with it. A wrong choice shows what was picked.
- **"Back" loses nothing.** It closes what is on top: a dialog, a session, an end screen.
- **The home agrees with itself.** The forecast does not jump while the learner does nothing, the reason and the outline are of one moment, and both say what the session does.
- **"Progress" counts as a session does:** tasks, both numbers of words, the statistics above the words.
- **The test result** gives the total and names the kana it did not count.
- **Texts and small bugs.**

What settles each item of the report:

| Decision                                  | Items                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| D1 Places for the selected track          | K2-P0-01                                                                  |
| D2 A session starts with its first event  | K2-P0-01 ("since the last session")                                       |
| D3 A typo erased at once is a slip        | K1-P1-01, K2-P1-02                                                        |
| D4 A slip in a build                      | observation 2                                                             |
| D5 The time of a build                    | found while this plan was written                                         |
| D6 The kana that a typed error names      | K2-P1-02, K2-P2-11                                                        |
| D7 Enter after a rejected key             | K1-P1-02, K2-P2-13                                                        |
| D8 Backspace takes one letter at a time   | K2-P2-12, K2-P2-13                                                        |
| D9 The mnemonic after a reveal            | K1-P2-03                                                                  |
| D10 The romaji under the options          | K1-P1-03, K2-P2-11                                                        |
| D11 A click on a held answer              | K1-P2-02                                                                  |
| D12 "Back"                                | K1-P1-05, K2-P2-05, K2-P2-14                                              |
| D13 When the forecast starts              | K1-P2-09                                                                  |
| D14 The reason and the outline together   | K1-P2-10, observation 3                                                   |
| D15 The reason names the rows after       | K1-P2-10, K2-P2-09                                                        |
| D16 Weak kana                             | K1-P2-11, K2-P1-04                                                        |
| D17 The words a row opens                 | K2-P2-02                                                                  |
| D18 The word card                         | K1-P2-18                                                                  |
| D19 The path and the still caret          | K1-P2-08, K1-P2-17, K2-P2-18                                              |
| D20 "Progress": its order and its memory  | EXTRA-01, K2-P2-03, K2-P2-04                                              |
| D21 The activity map counts tasks         | K1-P2-12, K2-P2-07, K2-P2-08                                              |
| D22 Words by row                          | K1-P2-19, K2-P2-01, K2-P2-02, K2-P2-15                                    |
| D23 The name of a row and of its accuracy | K1-P2-13, K1-P2-16, K2-P1-04, K2-P2-17, observation 5                     |
| D24 The test result                       | K1-P2-03, K1-P2-14, K1-P2-15, K2-P1-01, K2-P1-02, K2-P2-16, observation 4 |
| D25 The errors in the summary             | K1-P2-04, K1-P2-05, K2-P2-10                                              |
| D26 Texts                                 | K1-P1-04, K1-P2-06, K1-P2-20, K2-P1-03, K2-P2-18                          |
| D27 Small fixes                           | K1-P2-20, K2-P2-06, K2-P2-10, K2-P2-16, observations 1, 6 and 7           |

What stays as it is:

- **K1-P2-01:** an introduction shows no wrong letter. It is no answer, and the letter due turns red.
- **K1-P2-05, in part:** `no forecast for the k row yet` and `words you can read now` say what is true.
- **K1-P2-07:** the letters of a choice question. There is one font; what looks like two is the shape of its letters.
- **K1-P2-14, in part:** a kana left in the middle of its introduction stays locked. A kana is introduced once it is typed in full.
- **K1-P2-15, in part:** no letter shows under a vowel, since one letter completes it.
- **K1-P2-20, in part:** the extra Tab stop of a dialog is the browser's own.
- **K2-P2-10, in part:** the round brings back 5 kana (`ROUND_MAX`), and the error screen of a sixth promises no return.
- **K2-P2-16, in part:** `The basic hiragana are learned.` is true whenever it shows.
- **K2-P2-17, in part:** the letters typed are hidden from a screen reader wherever they stand in the markup.
- **K2-P2-18, in part:** the caret of the logo is a still part of the mark, and the grid of words has free cells only in its last row.

Not in P16:

- the vocabulary (P13), the sentences (P15), the sound (P10);
- changes the report does not ask for.

The events of the log, the sync format and the IndexedDB schema do not change.

## 2. What was checked

Written on 2026-12-14 against `main` at 17d79ff. The causes, with their places in the code, are in the [report](docs/reports/2026-12-14-ux-audit-causes.md); this is what the decisions rest on besides.

- **The model changes were run together** on a copy of `packages/model` (D1, D4, D5, D13, D15, D16, D21) with `pnpm --filter @nekotype/sim run p9` and `run p11`: every line of P9 and of P11 is met.
- **The synthetic logs** of the model's tests are played by the production planner (`testing/synthetic-log.ts`), so D1 changes the logs themselves: the digests of `fold.digest.test.ts` and `fold.format3.test.ts` move, and the log introduces 98 hiragana where `synthetic-log.test.ts` expects at least 100. D4, D5, D16 and D21 move no digest. D13 moves those of the forecast alone.
- **Those digests hash whole `KanaLog` and `DayLog` objects.** A new field there would change them and break the format-3 test, so D16 and D21 keep maps of their own in `LogStats`.
- **Builds are logged with `ms: 0`** since #274: `recordAnswer` of the learn store times a `recall` only, though learning.md says that a build is timed as one.
- **"Back" was tried on a prototype** of D12 in Chromium, Firefox and WebKit. Browsers may skip a history entry that was added without a press or a click, so the entries are numbered.
- `Dialog` (`shared/ui/dialog.tsx`) is the only dialog of the app. `OptionCard` has the line under its kana already (`sub`), which "find the error" uses. The notice line has a form of two lines (`noticeLines`), which an introduction uses.
- Budgets at 17d79ff, in KB gzip:
  - initial JavaScript 33.28 of 35;
  - CSS 7.30 of 10;
  - first load 102.13 of 160;
  - the session runtime 20.62 of 25.

## 3. Decisions

### D1. Places for the selected track

- `packages/model/src/constants.ts` gains `TRACK_PLACES` = 2: how many kana of the selected track may learn at once whatever the other track holds. It is exported beside `TRACK_LAG`.
- `nextTask` (`planner.ts`) keeps its order: the due reviews, the learning kana whose step has passed, a new kana, the rest. A new kana comes in two cases:
  - **a place is free:** fewer kana than `learningLimit(state)` are learning. Nothing changes, the rule of `TRACK_LAG` included;
  - **no place is free,** but fewer than `min(learningLimit(state), TRACK_PLACES)` kana of the selected track are learning. The new kana is then of the selected track only. `introduction` gains the parameter `free: boolean`, and the rule of `TRACK_LAG` applies only when it is true.
- A learner of one track sees no change. Seven kana at most learn at once through introductions. Under full pressure (a limit of 1) one place is kept.
- The reason, the outline and the forecast follow, since they ask the same planner.
- Reason: a place frees up 15.5 minutes after its kana came at the earliest, so five learning hiragana kept every new katakana out of several sessions in a row.

### D2. A session starts with its first event

- `startSession()` of the learn store calls the start listeners, as now, and marks the session as started: it writes no event and publishes nothing. The first `introduce`, `recordAnswer` or `recordTokens` after it writes the `start` event right before its own, at the same `at`. The snapshot that "since the last session" compares with is taken then.
- `endSession()` writes `end` only when the session's `start` is written.
- `recordTokens` with `test` drops a mark left by a session without events: a test is no session. `reset()` drops it too.
- So a session entered and left without an answer or an introduction writes nothing: it counts as no session and leaves "since the last session" as it was.
- The reading session never reaches the store and does not change.
- Reason: the block compared with the moment of entering, so a look into a session hid the 15 kana a test had just placed.

### D3. A typo erased at once is a slip

- **The rule.** One rejected key taken back with Backspace before any other key is no error, whichever kana it named: the answer is logged with `misses: 1` and `wrong: null`, and the rules that stand make it a slip (`isSlip` of `grade.ts`). It looks right, grades "hard", does not come back in the round and counts as known in a row of the test.
- **The exception.** A key that named a kana which looks like the one asked (ぬ for め, ほ for は) keeps its `wrong`, introduced or not. `pages/learn/lib/wrong-kana.ts` gains `looksLike(asked: LearnKanaKey, named: LearnKanaKey): boolean`: `similarKana` of the asked kana holds the named one.
- Two rejected keys, a reveal, or a wrong letter that was not erased: as now.
- **One kana** (`model/typed.ts`: a recall, a build). `erase()` with a red letter on screen sets `corrected` when one key has been rejected so far. The answer is a typo when `corrected`, `rejected === 1` and not `revealed`; `wrong` is then the named kana only when `looksLike` holds, else null.
- **A stream** (`model/stream.ts`, `lib/typed-answer.ts`: a word, a run, a row of the test). `TypedKey` gains `erased: boolean`. `erase()` with red letters marks the last rejected key not yet erased, and pushes its `erase` mark as now. In `tokenAnswers` a token whose only rejected key is `erased`, with no reveal, is a typo: its kana's `wrong` is null unless `looksLike` holds, and the answer of a rule (っ, ー, the rule of a merged っX) has 0 errors.
- The rule is per kana of a word, a run and a row. The marks stay when a task starts over (a layout or IME notice).
- An introduction records no error and does not change.
- Reason: the neighbour of the right key often spells another kana (な, ね), so a slip of the finger was charged as a mix-up. Two kana that look alike are what learning must see, even when the learner notices.
- It changes decision 205 ("Backspace corrects the screen, not the answer") and point 3 of [ADR 132](docs/adr/132-a-typed-error-names-a-similar-kana.md).

### D4. A slip in a build

- `isAgain` (`grade.ts`) treats `build` as it treats `recall`: an error unless `isSlip`. A slip grades the kana "hard" and gives the credit to its parts. An error stays "again" and names no confusion, as now.
- `verdict.test.ts` moves `build` to the tasks whose slip is spared. learning.md ("Build") says so already; it is the code that differed.

### D5. The time of a build

- `recordAnswer` of the learn store times a `build` as it times a `recall`: the answer time comes from its keystrokes and K, and its key intervals go into K.
- The fold takes an answer of 0 ms as not timed: it does not count toward the pace. The builds logged so far were graded "good", and they keep that grade.

### D6. The kana that a typed error names

- `namedKana` (`lib/wrong-kana.ts`) keeps its order: the kana that look alike first, a tie names none, then the kana that the letters up to the first rejected key spell.
- New: when that gives none, it adds the keys rejected right after the first (`more`) a letter at a time, and the first spelling of one kana names it: ひ typed `f`, `u` names ふ, だ typed `t`, `a` names た, え typed `k`, `o` names こ. A merged っX drops its doubling as now.
- So `you typed` shows for these answers, and in a row of the test they are errors. Today they pass there as a slip of two keys, and ひ typed `fu` is placed as known.
- It changes points 2 and 3 of [ADR 132](docs/adr/132-a-typed-error-names-a-similar-kana.md).

### D7. Enter after a rejected key

- While a red letter stands after the buffer, Enter shows the answer, as Esc does. Without one Enter does nothing, as now. Space does nothing in either case.
- `LearnSession` gains `rejected: ReadonlySignal<boolean>`: true while red letters are on screen. The core keeps it by wrapping `setMissed` and `reset` of the port in `attach`; `show()` sets it to false in its batch.
- `lib/use-session-input.ts`: Enter in the phase `task` with `rejected` calls `session.reveal()`, under the guards Enter has in `waiting` (a modifier, a composition, a focused link or control, an open dialog, a repeat).
- `KanaTask` gains `rejected?: ReadonlySignal<boolean>` and `TaskLabels` the label `showAnswer`. The key line holds three hints in the markup and shows one through `hidden`, so nothing renders:
  - after a reveal, `type nu`, as now;
  - else with a red letter, `enter` `show the answer` / `показать ответ` (`session.showAnswer`, part `session`);
  - else `esc` `I don't know this kana`, as now.
- On a touch screen the button `I don't know` stays, and Enter of the keyboard does the same.
- An introduction has no answer to show: Enter does nothing there, and it has no hint. In a row of the test the kana counts as not known, as after Esc.

### D8. Backspace takes one letter at a time

- Backspace takes away the last red letter, one a press, then the accepted letters of the unfinished kana as now. At most `MISSED_SHOWN` = 3 red letters are on screen.
- A reveal (Esc, Enter, the button) takes all of them away.
- An introduction shows no red letters: its Backspace clears the mark of the letter due at once, as now.

### D9. The mnemonic after a reveal

- After a reveal the notice line shows the mnemonic of the kana, until the caret leaves the kana or the answer ends. The romaji is in the key line (`type nu`).
- The notice line of a recall, a build, a word and a run is two lines high from the start (`noticeLines` 2, as in an introduction), so nothing moves.
- `revealed: nu` stays in the markup for a screen reader, behind `sr-only`. A kana without a mnemonic shows it as now: the part `mnemonics` has not loaded, or the token is っ or ー.
- A layout or IME notice takes the line's place. A row of the test shows no mnemonic.
- Types:
  - `TaskRun.reveal(): { readonly answer: string; readonly token: number } | null`; `token` is 0 for a recall and a build. The notice `revealed` gains `token`;
  - the views `recall` and `build` gain `mnemonic: string | null`; `word` and `run` gain `mnemonics: readonly (string | null)[]`, by token (a merged っX has that of X). The texts are taken when the task is shown, as an introduction's.
- Every mnemonic of the task is in the markup, each in a small component with a `hidden` of its own, so a reveal renders nothing.

### D10. The romaji under the options

- The options of a recognition, a contrast and a transfer hold a line under the kana (`sub` of `OptionCard`), kept from the start with a no-break space.
- After a wrong choice it shows the romaji (`displayRomaji`) of the option picked, in `miss`, and of the right one. After a right choice, and under the other options, it stays empty.
- The sentence for a screen reader stays. "Hiragana or katakana?" and "find the error" do not change.
- It changes decision 160 ("A choice keeps the marks of its options").

### D11. A click on a held answer

- On a held answer a click goes on, as now, with two exceptions: a click that ends a selection of text (`document.getSelection()` is not collapsed) and a click inside `.nk-task__feedback`. These two neither go on nor move the focus.
- In the phase `waiting` Enter and Space first give the field its focus back, then go on, so the next task can be typed at once.

### D12. "Back"

- **The rule.** "Back" closes what is on top and does not leave the site from there:
  - an open dialog closes, as with Esc;
  - a session, a test or a reading session is left as its leave button leaves it: the answers stay, a test with a recorded row shows its result, a reading with a word read its end;
  - an end screen (the summary, the test result, the end of reading) gives way to the home.
- The link `learn` and the logo do the same from an end screen: its path is `/` already.
- **The history** (`shared/lib/router.ts`). Every entry the router writes holds `{ at: number; layer: boolean }` in `history.state`; any other state reads as `{ at: 0, layer: false }`. At most one entry stands over the route's, however many layers are open.
  - `openLayer(onBack: () => void): () => void` puts `onBack` on the list of layers. When the current entry is not a layer's, it pushes `{ at: at + 1, layer: true }` at the same address. The function it returns takes `onBack` off the list; the entry stays, _spent_, and the next layer takes it over.
  - `navigate` to the same path calls `onBack` of the top layer, or does nothing without one. To another path it replaces the current entry when that is a layer's or `replace` is asked, with `{ at, layer: false }`; else it pushes `{ at: at + 1, layer: false }`.
  - `popstate`, from the entry `from` to the entry `to`:
    - `from` is a layer's, `to.at < from.at` and a layer is open: `history.go(from.at - to.at)`, then `onBack` of the top layer. The current entry stays `from`;
    - `from` is a layer's and spent, and `to` is the entry right before it: `history.back()`, so that one press goes where the learner expects;
    - else the path is the location's, as now.
  - `history.scrollRestoration` is `'manual'` on a layer's entry and `'auto'` on the others, so the home keeps its scroll.
  - `startRouter` reads the entry again after a reload, and `resolvedPath` keeps `history.state` in its `replaceState`.
- **The hook** `useLayer(open: boolean, onBack: () => void)` (`shared/lib/use-layer.ts`) holds a layer while `open` and calls the latest `onBack`. It has two users:
  - `LearnPage`, while the view is neither `home` nor `loading`: in a session what its leave button does, on an end screen `toHome()`;
  - `Dialog`, while it is open: the latest `onClose`. While a request runs (no `onClose`) "Back" does nothing.
- Accepted: in a tab where nothing was open before the app, the first "Back" after a layer was left changes nothing on screen. "Back" while a session loads leaves the page, as now.

### D13. When the forecast starts

- The plays of `forecastRow` (`forecast.ts`) begin at a time read from the log, not from the clock. `startOf(state, habits, now)` gives `{ at, sitting }`, the moment the play begins and the beginning of its sitting:
  - within `GAP_MIN_MS` (one hour) of the last task: `at = lastTaskAt + habits.taskMs`, `sitting = sittingStart`;
  - later: `at = last + habits.gapMs`, moved on by the whole days that have passed since, and `sitting = at`. `last` is `lastTaskAt`, or without one (a placement test moves no clock) the latest `lastAt` of the kana;
  - with no task and no kana: `now` for both.
- The play starts with `now: from.at`, and its sittings begin at `from.sitting + n × habits.gapMs`.
- `outlineSession` keeps `now`: it answers what a session started now would hold.
- So without answers the forecast changes once, an hour after the last task, when the next session is no longer part of this sitting, and then once a day at most. The spec ("Forecast") says this in place of "the same log gives the same numbers"; the comment of `FORECAST_SEED` in `insights.ts` follows.

### D14. The reason and the outline together

- Whenever the home plans its reason again (every minute, on the tab's return), it also plays the outline again.
- `insights-state.ts` gains `refreshOutline(track: Track): void`: in a scheduler callback it plays the outline at the current time and sets the signal only when the outline differs. It does nothing unless the insights are of the current version and of `track`, with their outline in. `computeStepOne` (`insights.ts`) gives its outline part to a function `computeOutline`, which both call.
- `createHomeModel` gains the dep `refreshOutline`. The forecast and "since the last session" are not computed again.

### D15. The reason names the rows after

- `Outline` gains `rows: readonly RowId[]`: the rows of the kana the session introduces, of either track, each once, in the order met.
- `reasonParts(reason, track, outline: Outline | null)` (`lib/home-copy.ts`): for the reason `new`, when `outline.rows` holds another row of the reason's track, the row reads `home.reason.more` (`{row} and the rows after` / `{row} и следующие`): `next: the h row and the rows after` / `дальше: ряд h и следующие`. For the vowels it is `home.reason.moreVowels` (`the vowels and the rows after` / `гласные и следующие ряды`). There is one form, also for a single row after.
- It shows once the outline and the part `home` are in (`hasString`); until then the reason reads as now. `Reason` and `sameReason` do not change.

### D16. Weak kana

- A kana that is weak by its mix-ups is weak no more after `WEAK_CLEAR` = 3 right typed answers in a row (`constants.ts`). The sign of accuracy does not change. "Weak" labels the reason and chooses no task, as now.
- `LogStats` gains `rightInARow: ReadonlyMap<LearnKanaKey, number>`: for an introduced kana, its typed answers in a row not judged `wrong` (recall, build, word, fluency, dictation, place). Any answer on the kana judged `wrong` sets it to 0, a right choice leaves it. `noteAnswer` keeps it; `copyStats` and the other copies carry it.
- `KanaView` gains `rightInARow: number`. `isWeak` (`home.ts`) reads it after the sign of accuracy and before it sums the mix-ups.

### D17. The words a row opens

- The forecast line of the home counts the words of the row that the learner cannot read yet (`readableFrom` is null), through `shownCount`: `…, and with it 27 new words` / `…, а с ним 27 новых слов`, and without a forecast `· it opens 27 new words` / `· он откроет 27 новых слов`. `HomeForecast` gets the statistics of the view for it.
- The summary's line of a row the session opened counts the words of the row that the session made readable: readable in `stats.after` and not in `stats.before`. It uses the same strings.
- The katakana suggestion names every katakana word, as now: none of them can be read when it shows.

### D18. The word card

- The card shows the meaning from the start and hides the reading only. `show the reading` / `показать чтение` (`word.show`) stands in the reading's place, whose height is kept.
- The button has the focus when the card opens; Enter, Space and the names of the kana cells work as now.
- It changes decision 193. Reason: the tile that opens the card has shown the meaning already.

### D19. The path and the still caret

- The caret that stands still goes from the path (`nk-home__caret`) and from the table of the test result (`nk-chart__caret`). A caret stands only where the learner types, and in the logo. The current row keeps its head in `eye`, its `1/5` and `you are here`; the start row of the test result keeps its head in `eye`.
- `PathRow` gains `cells: readonly (LearnKanaKey | null)[]`, the slots of `chartRows`; `keys` stays for the counts. The path leaves an empty place, hidden from a screen reader, where a slot is null, so や ゆ よ stand level with あ う お, as in the table.
- It changes decisions 155 and 184.

### D20. "Progress": its order and its memory

- **The order:** the table with the test entry, the statistics (or the empty state), the words by row. Asked for its words, the page gives their heading the focus, as now.
- **The memory** (`pages/progress/model/memory.ts`) lasts as long as the tab and is never stored. It is plain module state that the page reads when it mounts:
  - the track: `rememberTrack(home: Track, shown: Track)` on a choice, and `rememberedTrack(home: Track): Track | null`, which gives it while the home's track is the one it was chosen beside. A request for the words of a track wins and is remembered;
  - the rows the learner folded or unfolded: `rememberFold(row: RowId, open: boolean)` and `rememberedFolds(): ReadonlyMap<RowId, boolean>`. A row without a choice follows the rule of the last 2 started rows. `WordRow.id` becomes a `RowId`.
- It changes decisions 146 and 202, and point 2 of [ADR 111](docs/adr/111-progress-and-kana-details.md) (the track of the page starts at the home's).

### D21. The activity map counts tasks

- `LogStats` gains `dayTasks: ReadonlyMap<number, number>`: for a local day, its tasks by the fold's count, introductions included. That is the number the session shows: a word, a run and a row of the test are one task each. The fold calls `noteDayTask(stats, task.no, day)` where a task begins, and the events of one task count once.
- The number of a day on the map is its `dayTasks`. A day without an answer stays empty, as it is no active day. The five steps keep their limits (1, 10, 25, 50, 100).
- Strings (part `progress`):
  - `stats.tasks.*`: `{count} task`, `{count} tasks` / `{count} задание`, `{count} задания`, `{count} заданий`. `stats.answers.*` stays for the tooltip of the answer time;
  - `stats.activity.none`: `no tasks` / `нет заданий`; `stats.activity.more`: `more tasks` / `больше заданий`;
  - `stats.streak.caption`: `fill: tasks of the day · dot: a day of the current streak` / `заливка: задания за день · точка: день текущей серии`.
- The first column of the map gets the name of its month when no other name stands within `MONTH_GAP` columns of it.

### D22. Words by row

- Every row shows both numbers, below 20 too: the words the learner can read and the words of the row, `0 / 24` for a row not started. The name of the row's button says both. `shownCount` stays for the home and the summary.
- In an unfolded row the words that wait for a rule only stand apart from those that need kana, between them and the readable ones, under `need the rule of {mark} or ー` / `нужно правило {mark} или ー` (`stats.words.needRule`; `{mark}` is っ, for katakana ッ). `WordRow` (`lib/word-rows.ts`) gains `waiting: readonly IndexedWord[]`: the kana of the word are all introduced, a rule of it is not. `others` holds the rest, under `need more kana` as now.
- It changes decision 202 ("an empty cell is a number not shown").

### D23. The name of a row and of its accuracy

- **A row has one name.** `rowLabel(row: RowId): string` (`the k row` / `ряд k`, `the vowels` / `гласные`) moves from `pages/learn/lib/home-copy.ts` to `entities/learn`. The names of the row headers of the kana table (`label` in `widgets/kana-table/lib/chart.ts`; the letter on screen stays) and the words by row take it too. `stats.chart.vowels`, `stats.words.row` and `stats.words.rowVowels` go. The names stay romaji ([ADR 044](docs/adr/044-row-names-are-romaji.md)).
- **An accuracy always names its window,** in the kana details and in the tooltip of the table:
  - recall: `median 1200 ms · accuracy 100% over the last 5 answers` / `медиана 1200 мс · точность 100% за последние 5 ответов`, also at 10 answers. `details.answers` and `stats.chart.answers` (`5 of 10 answers` today) become plural and follow the accuracy after a space: `over {count} answer`, else `over the last {count} answers` / `за {count} ответ`, `за последние {count} ответа`, `за последние {count} ответов`;
  - recognition (`details.recognition`): `{accuracy}% · {ok} of {total}, all time` / `{accuracy}% · {ok} из {total} за всё время`.

### D24. The test result

- `TestResult` (`lib/test-result.ts`) gains `total: number`, the kana of the track that its tests have placed (`placedIn` of the statistics), and `missed: readonly LearnKanaKey[]`, the kana the test asked and did not introduce, in track order.
- **The figures.** The large number is the total: `44 kana` / `44 каны`. Under it stands `29 in this test` / `29 в этом тесте` (`test.result.inTest`), only when the test placed fewer than the total. `you can read` and `learning starts` do not change.
- With a total of 0 the page stays as now. A continued test that placed nothing shows the total with `0 in this test`.
- **Kana not counted:** with `missed` not empty and a total over 0, a line `Not counted: し つ` / `Не засчитано: し つ` (`test.result.missed`) stands under the reviews line.
- **The reviews line:** `The next days start with reviews of the kana marked as learned.` / `Ближайшие дни начнутся с повторения отмеченных кан.`
- **The opening screen** names the first row of the test. The view `break` gains `from: RowId | null`: the first row, from the `from` of `startTest` on or from the start of the track, with a kana not introduced; null for the other breaks. The line then reads `The rows go in order, from the {head} row. Type the romaji of each kana.` / `Ряды идут по порядку, начиная с ряда {head}. Наберите ромадзи каждой каны.` (`test.open.orderFrom`). From the vowels it reads as now.
- A row of the test still shows nothing after it: a mark would teach the answer before the test is over.

### D25. The errors in the summary

- Mix-ups are listed once for each pair, whichever kana was asked: the two kana and `mixed up` / `перепутаны` (`learn.summary.mixedUp`, in place of `pickedInstead`), without the arrow and a count. Both kana open their details. `summary.mixups` keeps its ordered pairs; the panel joins them.
- The heading of the section becomes `errors` / `ошибки` (`learn.summary.confused`): it holds mix-ups and typed errors. `typedWithErrors` becomes `набраны с ошибкой` in Russian.
- `summary.forecast.openedVowels` becomes `all the vowels are open` / `все гласные открыты`.

### D26. Texts

- **The strictness hint** (`profile.learn.strictnessHint`) names what the modes differ in and what an IME is:
  - en: `Relaxed also accepts «o» for を, a single «n» for ん and «ji», «zu» for ぢ, づ. Strict IME takes only what a Japanese input method (IME) turns into kana.`
  - ru: `Мягкая также принимает «o» для を, одну «n» для ん и «ji», «zu» для ぢ, づ. Строгая IME принимает только то, что превращает в кану японский метод ввода (IME).`
- **The IME notice** (`stage.turnImeOff`): `turn off the Japanese input method (IME): Nekotype converts romaji itself` / `выключите японский метод ввода (IME): Nekotype сам превращает ромадзи в кану`.
- **The promise of a reading session** names the reading, not the session: new keys `read.promise.*` beside `session.promise.*`, `{kana} comes back at the end of the reading` / `{kana} вернётся в конце чтения` (several: `come back`, `вернутся`).
- **After a reset** of the progress a `Notice` says `progress is reset` / `прогресс сброшен`, or with the tone `miss` `failed to reset. try again.` / `не удалось сбросить. попробуйте ещё раз.` (`reset.done`, `reset.failed`, part `profile`). The store's `reset()` returns `Promise<boolean>`.
- **The Russian mnemonic of お** says what the line on あ and お says, a dot: `крест и петля-обруч, а справа вверху отлетела точка: o, как в «обруч»`.

### D27. Small fixes

- `stats-chart.tsx` gives `left`, `top` and `minHeight` in `px`: Preact writes a number as it is, and the browser drops it.
- `session.ask.run` gets its plural forms (`tPlural`): `наберите {count} кану подряд`, `каны`, `кан`, `каны`.
- A click on a language button leaves the focus where it was (`onMouseDown` prevents the default), so Enter still starts the session. The keyboard works as now.
- `readableWords` (`entities/prompt/model/word-index.ts`) orders the words by the latest of their kana, the rules left out, then the shortest, then the order of the chunk. It is what decision 196 says; today the rule of っ, introduced last, puts 12 words with っ first.
- `task-controller.ts` no longer puts `is-done` on the root of the task card: no style reads it there, and it stayed on the next task. The ticks of the session line keep theirs.
- learning.md, "Tracks", no longer says that nothing shows the suggestion of katakana.

## 4. Design brief

The changes add no screen and leave no choice between variants, so they are made in the design system itself ([a small change](docs/design/workflow.md#a-small-change)), as decisions from 209. Each names the decision it changes. Where drawing one shows a real choice, it becomes a round of a design session. The texts are those of §3.

Every state of a task fits 280 px above a phone's keyboard at 360 px (decision 161; the highest takes 277 today). `ScreenLessonKeyboard` gets the new states.

- **The task card:**
  - the key line with a red letter (D7), on a desktop;
  - the notice line, two lines high in a recall, a build, a word and a run, and the mnemonic in it after a reveal (D9);
  - the options of a recognition, a contrast and a transfer with the line under their kana: before the answer, after a right choice, after a wrong one (D10). Where the line does not fit below 640 px, the romaji stands right of the kana in the same card;
  - a click on the feedback of a held answer does nothing (D11).
- **The home:** the reason with `and the rows after` (D15), the forecast line with `new words` (D17), the path without its caret and with the empty places of the y row (D19).
- **The word card** with its meaning shown and its reading hidden, then shown (D18).
- **"Progress":** the order of the blocks (D20), the captions of the activity map and the month over its first column (D21), both numbers in every row of words and the words that wait for a rule (D22), the accuracy with its window in the kana details and the tooltip (D23).
- **The test:** the result of a first and of a continued test, with the line of the kana not counted and without the caret; the opening screen with its first row (D24).
- **The session summary:** the section `errors` (D25).
- **The profile:** the notice after a reset, a failed one too; the strictness hint (D26).
- **Texts only:** the IME notice, the promise of a reading session, the Russian mnemonic of お (D26).

## 5. Rules of the phase

- **Models.** The column "Executor" of the table in §7 names the model for each pull request.
  - A strong model takes the pull requests where a mistake reaches stored data, the hot path or the history of the browser (PRs 2–6), the close (PR 10) and the design changes (M1).
  - A weaker model takes the others, whose decisions this plan holds in full.
- **The model.** PRs 2, 3 and 4 change rules of `packages/model`. Each runs `pnpm --filter @nekotype/sim run p9` and `run p11` on its branch and puts the output in its description. Every line of P9 and P11 must be met, and the maintainer consents before the merge (M2).
- **Reviews before the push.** PRs 2, 3 and 4 are risky ([ADR 136](docs/adr/136-advisor-review-for-risky-changes-and-small-design-changes-in-the-design-system.md)): they change `packages/model`, and PR 3 also when an event is written. In each of them the executor runs the tests and commits. Then it runs `/code-review high` on the branch and fixes what the review confirms. Last, it prints `git diff origin/main...HEAD` and has the advisor review it (`AGENTS.md`, "Advisor"). In a session without the advisor the first review is the only one.
- **PRs 5–9** run `/code-review` on the branch before the push at the level the table names, with no advisor review. PR 6 takes `high`: its code runs on every page, and a mistake there loses the learner's place.
- The description of a reviewed pull request lists what the reviews found and what was fixed. PRs 1 and 10 are pushed without a review.
- **Design first.** No code of PRs 5, 7, 8 and 9 comes before M1 is done. PR 5 copies the export into `docs/design/source/`, removes §4's brief and writes the decision numbers into the cards. The other pull requests change no look.
- **Decisions on record.** P16 writes no ADR: its decisions are rules of the app and the model (ADR 133). Where one changes a rule an ADR set, its pull request updates the ADR's Status line and its row in the index; the card names the ADR.

## 6. Maintainer's manual steps

### M1. The small design changes

Approve the changes of §4 in the design system, texts in both languages included. Blocks PRs 5, 7, 8 and 9.

### M2. The consent to the model's changes

Read the output of the simulator in PRs 2, 3 and 4 and consent to each. Blocks the merge of each.

## 7. Pull requests

| PR  | Branch                       | Depends on                | Executor | Review before the push (§5)  |
| --- | ---------------------------- | ------------------------- | -------- | ---------------------------- |
| 1   | `p16-01-small-fixes`         | nothing                   | weaker   | none                         |
| 2   | `p16-02-typed-answers`       | M2 before the merge       | strong   | `/code-review high`, advisor |
| 3   | `p16-03-track-places`        | PR 2, M2 before the merge | strong   | `/code-review high`, advisor |
| 4   | `p16-04-forecast-and-counts` | PR 3, M2 before the merge | strong   | `/code-review high`, advisor |
| 5   | `p16-05-task-screen`         | PR 1, PR 2, M1            | strong   | `/code-review medium`        |
| 6   | `p16-06-back`                | nothing                   | strong   | `/code-review high`          |
| 7   | `p16-07-progress`            | PR 4, PR 5                | weaker   | `/code-review medium`        |
| 8   | `p16-08-home-and-word-card`  | PR 4, PR 5                | weaker   | `/code-review medium`        |
| 9   | `p16-09-results-and-texts`   | PR 5                      | weaker   | `/code-review medium`        |
| 10  | `p16-10-close`               | PRs 6, 7, 8, 9            | strong   | none                         |

PRs 1, 2, 6 and M1 can start at once. PRs 7, 8 and 9 can be worked on side by side.

### PR 1 — Small fixes

- **Branch:** `p16-01-small-fixes`. **Depends on:** nothing.
- **Goal:** D27.
- **Done when:**
  - unit tests: the tooltip and the figure of the chart get sizes in `px`; the Russian text for 2, 3, 5 and 21 kana; the words of a new kana stand before those that only a new rule made readable; `mousedown` on a language button is prevented;
  - preview: the tooltip of "answer time" stands over its bar, with the mouse and the arrow keys; after a click on `ru` Enter starts the session.
- **Spec:** learning.md: "Tracks"; the order of the words in "`/` screen" and "Session summary". metrics.md, "Data model" (the order of introduction).
- **Size:** about 250 lines.

### PR 2 — Typed answers

- **Branch:** `p16-02-typed-answers`. **Depends on:** nothing; M2 before the merge.
- **Goal:** D3, D4, D5 and D6.
- **Done when:**
  - unit tests (acceptance: the typo):
    - な typed `n`, `e`, Backspace, `a` is a slip in a recall, a build, a word, a run and a row of the test; without the Backspace it names ね;
    - め typed `n`, Backspace, `me` keeps ぬ while ぬ and not ね is introduced; two rejected keys and a reveal are errors as before; the marks stay when the task starts over;
    - っ and ー with one wrong letter erased at once have no rule error;
    - ひ typed `f`, `u` names ふ, also in a row of the test; a tie of similar kana still names none;
  - unit tests of the model and the store: a slip in a build is "hard" with its credit and an error "again"; a build is logged with its time, and its intervals go into K; an answer of 0 ms moves no pace;
  - the digests of `fold.digest.test.ts` do not change;
  - the output of `p9` and `p11`, and the reviews of §5;
  - preview: in a session な typed `ne`, Backspace, `a` goes on without an error screen.
- **Spec:** learning.md: "Recall", "A rejected key, Backspace and Esc", "Recording is deferred", "After an answer", and the row of the test. metrics.md: "Error", "Typing interval", "Grade", "Backspace". ADR 117 (the slip of a build) and ADR 132 (the keys after the first, the typo): Status and index.
- **Size:** about 650 lines.

### PR 3 — Places for the selected track

- **Branch:** `p16-03-track-places`. **Depends on:** PR 2; M2 before the merge.
- **Goal:** D1 and D2.
- **Done when:**
  - unit tests of the planner (acceptance: the places): with five hiragana learning the katakana track gets two new katakana and no third; the rule of `TRACK_LAG` takes no kept place; at full pressure one place is kept; a learner of one track gets the tasks of `main`;
  - unit tests of the store (acceptance: an empty session): a session left without an event writes neither `start` nor `end`, and "since the last session" still lists the kana of a test taken before it; the `start` comes right before the first event, at its `at`; a test after such a session writes no `start`;
  - the digests of `fold.digest.test.ts` and `fold.format3.test.ts` are recorded again, and no file of the fold (`fold.ts`, `grade.ts`, `stats.ts`) is in the diff: only the input changed. Their comments say so. `synthetic-log.test.ts` expects at least 95 hiragana, with the reason beside it;
  - the output of `p9` and `p11`, and the reviews of §5;
  - preview: with five hiragana learning, a katakana session introduces two katakana.
- **Spec:** learning.md: "Tracks", "Unlocking", "Learning session" (the events of a session), "Constants". metrics.md: "What learning writes". ADR 109 (the places by track): Status and index.
- **Size:** about 450 lines.

### PR 4 — The forecast, the outline and the counts

- **Branch:** `p16-04-forecast-and-counts`. **Depends on:** PR 3; M2 before the merge.
- **Goal:** D13, D14 and D16, and the model's part of D15 (`Outline.rows`) and D21 (`dayTasks`). No text changes.
- **Done when:**
  - unit tests of the model:
    - the forecast of one log is the same at any moment of the hour after its last task, and then at any moment up to a day after the learner's usual gap (acceptance: the forecast); after a test alone too;
    - the outline lists its rows once, in the order met;
    - three right typed answers in a row end the sign of mix-ups, an error starts the count again, a right choice leaves it, and the sign of accuracy stays;
    - a word, a run and a row of the test add one task to their day, a task across two events counts once, and a day of an introduction alone has a task and no answer;
  - unit tests of the home: a re-plan plays the outline again, sets the signal only when it differs, and does nothing for an older version or another track (acceptance: one moment);
  - of the digests only those of the forecast move. The two new maps stay out of the digests and have the tests above. The cost of the fold and of the forecast, before and after, is in the description;
  - the output of `p9` and `p11`, and the reviews of §5;
  - preview: the forecast stays the same after several reloads within the hour.
- **Spec:** learning.md: "`/` screen" (the reason and the outline), "Forecast", "Constants" (`WEAK_CLEAR`). metrics.md: "Weak kana", "Data model" (`dayTasks`, `rightInARow`).
- **Size:** about 700 lines.

### PR 5 — The task screen

- **Branch:** `p16-05-task-screen`. **Depends on:** PR 1, PR 2, M1.
- **Goal:** D7, D8, D9, D10 and D11. It copies the export in, with the decisions up to its last in `docs/design/README.md`, and edits this plan (§5).
- **Done when:**
  - unit tests:
    - Enter shows the answer only with a red letter on screen, under the guards of D7, in a recall, a build, a word, a run and a row of the test, and does nothing in an introduction (acceptance: Enter);
    - the key line shows the right one of its three hints; Backspace takes one red letter a press, and a reveal all of them;
    - the mnemonic shows after a reveal, for the kana at the caret, gives way to a notice and goes with the caret;
    - after a wrong choice the two cards have their romaji, after a right one none (acceptance: the choice);
    - a click on the feedback and one that ends a selection do not go on;
  - a rejected key, a reveal and a Backspace render nothing (`session-screen.test.tsx`), and `pnpm run e2e:latency` holds (acceptance: the hot path);
  - every state fits 280 px at 360 px: the checks of `learn-session.spec.ts`, `learn-words.spec.ts` and `fluency.spec.ts`, and the new states in them;
  - the budgets before and after, and the code review of §5;
  - preview: a wrong letter, then Enter; Esc on a kana with a mnemonic; a wrong choice; a selection in an error's text.
- **Spec:** learning.md: "Mnemonics", "Recall", "A rejected key, Backspace and Esc", "Recognition", "Contrast", "Transfer", "After an answer". frontend.md: the keys of a session.
- **Size:** about 800 lines, without the export.

### PR 6 — "Back"

- **Branch:** `p16-06-back`. **Depends on:** nothing.
- **Goal:** D12.
- **Done when:**
  - unit tests of the router: every case of `navigate`, `openLayer` and `popstate` in D12, a jump of several entries and a reload on a layer's entry included;
  - unit tests of the learn page and of `Dialog`: "Back" leaves a session as its button does, a test with a recorded row shows its result first, an end screen gives the home, the `learn` link does the same, and a dialog whose request runs stays;
  - an e2e, which needs a real history (acceptance: "Back"): from a session to the home with its answers kept, from a summary to the home, from a dialog on "Progress" to "Progress", then back out to the page before the app. The first of them also runs on `webkit-mobile` (`@mobile`);
  - the budgets before and after, and the code review of §5;
  - preview, on a phone too: the gesture "back" in a session, on its summary and over a word card.
- **Spec:** frontend.md: the routes and the history. learning.md: "Learning session" (leaving it). metrics.md: "One dialog at a time".
- **Size:** about 500 lines.

### PR 7 — "Progress"

- **Branch:** `p16-07-progress`. **Depends on:** PR 4, PR 5.
- **Goal:** D20, D21, D22 and D23.
- **Done when:**
  - unit tests:
    - the statistics stand over the words, and a request for the words still focuses their heading (acceptance: "Progress");
    - the folds and the track are there after the page is left and opened again, and the track is dropped once the home's track changes;
    - the number of a day is its tasks, a day of a test included, and a day without an answer is empty; the first column has its month;
    - every row has both numbers in its cells and its name; the words that wait for a rule stand under their own caption, with ッ for katakana;
    - the table, the path and the words call a row by one name, and every accuracy names its window;
  - the code review of §5;
  - preview: the number of today equals the tasks of today's sessions, their rounds included.
- **Spec:** metrics.md: "Screens" (the order, the table, the words by row, the kana details, the activity). frontend.md: the names of rows. ADR 111 (the track of the page): Status and index.
- **Size:** about 750 lines.

### PR 8 — The home and the word card

- **Branch:** `p16-08-home-and-word-card`. **Depends on:** PR 4, PR 5.
- **Goal:** D15, D17, D18 and D19.
- **Done when:**
  - unit tests:
    - the reason names the rows after only when the outline holds another row of its track, for the vowels too, and reads as before until the outline and the part `home` are in (acceptance: one moment);
    - the forecast line counts only words not readable yet, from 20 on; the summary's line counts the words the session made readable;
    - the card shows its meaning at once and hides its reading at every opening;
    - the y row has its empty places, the counts of the path do not change, and no caret stands on the path or in the table of the test result;
  - `home-cost.spec.ts` reports the home's times; the budgets before and after; the code review of §5;
  - preview: the home with a new row ahead, a word card, the y row of the path.
- **Spec:** learning.md: "`/` screen", "Session summary", the test result (the caret). metrics.md: "The word card".
- **Size:** about 500 lines.

### PR 9 — Results and texts

- **Branch:** `p16-09-results-and-texts`. **Depends on:** PR 5.
- **Goal:** D24, D25 and D26.
- **Done when:**
  - unit tests:
    - a first test shows one number, a continued one the total and its own, a continued one that placed nothing the total and 0; the kana not counted are named in track order (acceptance: the test result);
    - the opening screen names the first row the test asks, with and without a row to continue from, and from the vowels reads as before;
    - two mix-ups of one pair in opposite directions give one line;
    - a reading session promises a return in the reading, a session in the session;
    - a reset shows its notice, and a failed one the other;
  - the code review of §5;
  - preview: a test continued from "Progress", its opening and its result; the summary of a session with a mix-up.
- **Spec:** learning.md: "The placement test", "The reading session", "Session summary". content.md: the mnemonics. storage-sync.md: the reset.
- **Size:** about 650 lines.

### PR 10 — Close P16

- **Branch:** `p16-10-close`. **Depends on:** PRs 6, 7, 8 and 9.
- **Goal:**
  - check every acceptance item of P16 in [phases.md](docs/spec/phases.md) with its test, and every item of the report on the production build against §1;
  - check that the code matches the export;
  - write the "Closed" line, and move this plan to `docs/archive/` and take its row out of `docs/README.md`.
- **Done when:** the description names the test or check of each acceptance item and the outcome of each item of the report, with the budgets and the costs of the phase ("End of P16" in quality.md). `docs/architecture/` describes P16.
- **Spec:** phases.md: P16 closed. quality.md: the figures.
- **Size:** about 250 lines.

## 8. Risks

- **The model teaches at another pace.** D1 lets up to two more kana learn at once. Every line of P9 and P11 is checked in each of PRs 2, 3 and 4, and M2 stands before each merge.
- **The simulator does not play D3.** It knows slips, not erased letters. A typo takes the grade a slip has today, "hard", so a kana forgiven by mistake comes back soon, and the kana that look alike are not forgiven.
- **The digests of the fold move with D1,** because the planner plays their logs. So no pull request changes both: PR 3 records them again and leaves the fold alone, and PRs 2 and 4 change the fold and leave them as they are.
- **Two rules of a typo.** One kana and a stream keep their own code for a typo (D3). The tests of PR 2 run the same answers through both.
- **The history differs between browsers.** The entries are numbered and a jump is answered by its length (D12). The e2e runs on Chromium and WebKit; Firefox was checked on the prototype, and PR 6 checks it by hand.
- **A phone's 280 px.** D9 makes the notice line higher and D10 the cards of a choice. M1 checks every state before any code, and the e2e of the layout holds it.
- **The session runtime nears its line,** at 20.62 of 25 KB, and D7–D10 add to it. An executor whose figure would pass the line stops and asks (guide, "Deviations").
- **A tab of the version before** goes on writing `start` when a session is entered and builds of 0 ms. Both are valid events, and the fold reads them as it did.
- **Texts in two languages.** M1 approves them in the design system, and the parity test of the dictionaries holds the keys.
