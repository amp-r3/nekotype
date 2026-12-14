# Causes of the findings of the UX audit of 2026-12-13

This report explains 49 items: the 48 findings of a two-channel external audit of <https://nekotype.pages.dev> and one observation made before it. 36 of them follow from rules written in the spec, an ADR or a design decision. 9 are confirmed in part, 2 show code and documents that disagree, and 2 are bugs in the code. No item is wrong as a whole, but several claims inside the items did not hold. The report gives causes only: no fixes and no recommendations.

- **Version.** Commit `553b544` (#324); line numbers are those of this commit. Its local production build has the same file hashes as production (`index-CHTzqzPm.js`, `index-CrqZCESy.css`). Until 09:51 UTC on the day of the audit production served the commit before it, `cfb3116` (#323), which differs only in the text of the empty "since the last session" line.
- **Method.** The scenarios were repeated in Chromium on that build, 1280 px wide, in the Russian interface, and the event log was read from IndexedDB. The rules of the model and the engine were checked with direct calls of `packages/model` and `packages/engine`. The auditor's logs were not available: their states were rebuilt from the descriptions, and a synthetic log stood in where a learner with a history was needed. Nothing was measured on narrow screens. Unit tests, lint and e2e were not run, since no code changed.
- **IDs** are those of the audit: K1 and K2 are its two channels, P0–P2 its severity. EXTRA-01 is the observation made before the audit.
- **Paths.** A path that does not start with `packages/`, `docs/` or `apps/` is under `apps/web/src/`. `:N` without a name belongs to the file named last. "Decision N" is row N of `docs/design/source/decisions.md`.
- **Words** are those of the [spec](../spec/learning.md). A kana is introduced once its introduction is done or the placement test got it right; every other kana is locked. A recall types the romaji of one kana, a recognition picks the kana for a romaji, and a slip is a small typing error that does not spoil the answer.
- **Screen texts** are quoted in English, from the `en` dictionary, and in Russian where the finding is about the Russian text.

## Statistics

| Category                                      | Items | Which                                                                                    |
| --------------------------------------------- | ----: | ---------------------------------------------------------------------------------------- |
| Bug in the code                               |     2 | K2-P2-06; K2-P2-16 (one text of four)                                                    |
| Code and spec or ADR disagree                 |     2 | K1-P1-04, K1-P2-09                                                                       |
| As designed in the spec, an ADR or a decision |    36 | all the others, six of them with an asterisk\*                                           |
| Partly confirmed                              |     9 | K1-P1-03, K1-P2-07, K1-P2-08, K1-P2-15, K1-P2-17, K1-P2-20, K2-P2-11, K2-P2-17, K2-P2-18 |
| Not confirmed                                 |     0 | none as a whole; the claims that failed are below                                        |

\* The rule is written, but the documents do not name the case of the finding: it follows from the rule. These are K1-P1-05, K1-P2-06, K1-P2-10, K2-P0-01, K2-P2-05 and K2-P2-14.

Some claims of the audit did not hold. What was found instead:

- the carets and the caret of the logo do not blink (K1-P2-08, K2-P2-18);
- the input field has a name, "Kana answer input" (K1-P2-08);
- the choice questions use one font, and no recent PR changed it (K1-P2-07);
- a wrong option is marked on the screen when it is picked (K1-P1-03);
- the grid of words has no holes inside, only its last row has free cells (K2-P2-18);
- erasing is not what removes the "you typed" comparison (K2-P2-11).

## Summary table

Short statuses: "Designed" is as designed in the spec, an ADR or a decision; "Disagree" is code and spec or ADR disagree; "Partly" is partly confirmed.

| ID       | Finding                                           | Status     | Key files                                                       | Cause                                                                                           |
| -------- | ------------------------------------------------- | ---------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| K1-P1-01 | A typo corrected with Backspace is an error       | Designed   | `typed.ts`, `stream.ts`, `wrong-kana.ts`, `grade.ts`            | The first rejected key sets the verdict; Backspace changes only the screen                      |
| K1-P1-02 | The task waits after a wrong key                  | Designed   | `typed.ts`, `use-session-input.ts`                              | Only a kana typed in full ends the answer; Enter acts on the error screen only                  |
| K1-P1-03 | The kana picked and its reading are not seen      | Partly     | `session-screen.tsx`, `feedback.ts`                             | The option is marked, but the sentence with the reading is for screen readers only              |
| K1-P1-04 | "Strict IME" accepts `si` and `tu`                | Disagree   | `packages/engine/src/data/basic.ts`, `parts/profile/en.ts`      | They are strict spellings in the engine's table; the hint gives them to relaxed only            |
| K1-P1-05 | "Back" leaves the site and loses the summary      | Designed\* | `learn-page.tsx`, `router.ts`                                   | A session and its summary are local state of `/` and add no history entries                     |
| K1-P2-01 | The introduction does not show the wrong letter   | Designed   | `introduction.ts`, `task-controller.ts`                         | The letter due turns red; errors of an introduction are not recorded                            |
| K1-P2-02 | A click on the explanation goes on                | Designed   | `session-screen.tsx`                                            | On the error screen a click outside the buttons calls `advance()`                               |
| K1-P2-03 | No mnemonic after Esc, no mark in the test        | Designed   | `typed.ts`, `feedback.ts`, `stream.ts`                          | The mnemonic is part of the error screen, after the kana is typed; the test shows no errors     |
| K1-P2-04 | The cut-off line about a mix-up                   | Designed   | `summary-panel.tsx`, `session.ts`                               | It is the full caption; pairs are ordered, so あ→お and お→あ are two lines                     |
| K1-P2-05 | Texts of the summary and the home                 | Designed   | `ru.ts`, `en.ts`, `parts/home/*.ts`                             | Decisions 90, 142, 148, 196 and 197 set them                                                    |
| K1-P2-06 | "Ball" and "dot" for お                           | Designed\* | `parts/mnemonics/ru.ts`, `parts/session/ru.ts`                  | Two texts written by hand in two dictionaries; no rule makes them agree                         |
| K1-P2-07 | The letters of a choice question                  | Partly     | `kana-task.tsx`, `fonts.css`                                    | One font, JetBrains Mono; the likeness and the difference are the shapes of its letters         |
| K1-P2-08 | A caret where nothing is typed                    | Partly     | `index.css`, `home-path.tsx`, `kana-chart.tsx`, `lockup.svg`    | A still mark of the next kana and a part of the logo; no blinking, and the field has a name     |
| K1-P2-09 | The forecast jumps without answers                | Disagree   | `forecast.ts`, `insights.ts`, `insights-state.ts`               | The plays start from the current time; the spec promises the same numbers for the same log      |
| K1-P2-10 | The promise of the home changes                   | Designed\* | `pages/learn/model/home.ts`, `forecast.ts`, `planner.ts`        | The reason is computed every minute, the outline is a play from the moment it is computed       |
| K1-P2-11 | The "weak" kana are not the expected ones         | Designed   | `packages/model/src/home.ts`, `grade.ts`                        | Two mix-ups also make a kana weak, and right recalls do not remove them                         |
| K1-P2-12 | The number of answers does not add up             | Designed   | `activity.ts`, `packages/model/src/stats.ts`                    | The map counts recalls only, without choices, builds and words                                  |
| K1-P2-13 | "5 of 10 answers", 100% next to 33%               | Designed   | `features/kana-details/lib/lines.ts`                            | Accuracy is a window of 10 recalls, recognition has its own counter                             |
| K1-P2-14 | Kana shown, but "locked"                          | Designed   | `introduction.ts`, `packages/model/src/fold.ts`, `view.ts`      | A kana is introduced when typed in full; a wrong answer of the test leaves it new               |
| K1-P2-15 | The letters in a row of the test are not seen     | Partly     | `stream.ts`, `kana-word.tsx`                                    | They show until the kana is complete; a romaji of one letter completes it at once               |
| K1-P2-16 | Row headers are not in Russian                    | Designed   | `packages/engine/src/data/notation.ts`, `lib/chart.ts`          | Row names are romaji in every language (ADR 044)                                                |
| K1-P2-17 | `y` and `w` are not under their vowels            | Partly     | `path.ts`, `home-path.tsx`, `rows.ts`                           | The path drops the empty places of the `y` row; `w` has none in the table either                |
| K1-P2-18 | The meaning is on the tile, hidden in the card    | Designed   | `word-tiles.tsx`, `word-card-dialog.tsx`, `App.tsx`             | Decisions 192–194 say so; one dialog is open at a time                                          |
| K1-P2-19 | The captions do not match the numbers             | Designed   | `word-list.tsx`, `word-index.ts`                                | A started row has the left number, a row of 20 words or more the right one                      |
| K1-P2-20 | Focus ring, extra Tab stop, reset                 | Partly     | `home-screen.tsx`, `dialog.tsx`, `profile-page.tsx`             | The focus is set once; the extra stop is the browser's; there is no message                     |
| K2-P0-01 | Katakana sessions give hiragana                   | Designed\* | `planner.ts`, `packages/model/src/home.ts`, `learn-store.ts`    | The five places for learning are common to both tracks, and hiragana took them                  |
| K2-P1-01 | A continued test reports 29, not 44               | Designed   | `test-result.ts`, `pages/learn/model/session.ts`                | The result counts only the kana of this test                                                    |
| K2-P1-02 | Corrected input in the test and a session         | Designed   | `grade.ts`, `stream.ts`, `fold.ts`                              | The first rejected key named a kana, so the answer is wrong; the test does not say so           |
| K2-P1-03 | Reading promises a return "in the session"        | Designed   | `feedback.ts`, `session-reading.tsx`                            | Reading and learning share the error screens; only the last screen says it is practice          |
| K2-P1-04 | 100% accuracy for kana with errors                | Designed   | `widgets/kana-table/lib/chart.ts`, `stats.ts`                   | Accuracy is the last 10 recalls; choices and mix-ups are counted apart                          |
| K2-P2-01 | "you can read / words" without numbers            | Designed   | `word-list.tsx`                                                 | It is the heading of two columns, not a counter                                                 |
| K2-P2-02 | Incomplete numbers in "words by row"              | Designed   | `word-rows.ts`, `word-index.ts`, `home-forecast.tsx`            | Under 20 words no total shows; the rest wait for the rules of っ and ー; "101" is the whole row |
| K2-P2-03 | The unfolded rows are forgotten                   | Designed   | `word-list.tsx`                                                 | The folding lasts while the page is open                                                        |
| K2-P2-04 | The track of `/progress` is reset                 | Designed   | `progress-page.tsx`                                             | The switch is view-only and starts from the home's track                                        |
| K2-P2-05 | Dialogs and "Back"                                | Designed\* | `App.tsx`, `router.ts`                                          | One dialog is open at a time, and it adds no history entry                                      |
| K2-P2-06 | The tooltip of the chart is at the left edge      | Bug        | `stats-chart.tsx`, `stats.css`                                  | `left` and `top` are numbers without `px`, and the browser drops such values                    |
| K2-P2-07 | The map: June 15 and "July"                       | Designed   | `activity-map.tsx`, `activity.ts`                               | Only the week with the 1st of a month gets its name                                             |
| K2-P2-08 | There is a streak, but the cell says "no answers" | Designed   | `activity.ts`, `packages/model/src/stats.ts`                    | Any answer makes a day active; the number in the cell counts recalls only                       |
| K2-P2-09 | "next: the h row", but kana of h, m and g         | Designed   | `packages/model/src/home.ts`, `planner.ts`                      | The reason names the row of the first new kana, the outline counts all                          |
| K2-P2-10 | New words with っ, no こ in the round             | Designed   | `word-index.ts`, `packages/model/src/session.ts`                | The words of the last introduced rule come first; the round takes the first 5 errors            |
| K2-P2-11 | No "you typed" comparison                         | Partly     | `feedback.ts`, `wrong-kana.ts`                                  | It shows when the first rejected key named a kana; erasing has no effect                        |
| K2-P2-12 | Backspace behaves differently                     | Designed   | `typed.ts`, `stream.ts`                                         | Rejected letters go first, all at once; a typed kana is not erased                              |
| K2-P2-13 | Reading shows only `ara`                          | Designed   | `stream.ts`, `pages/learn/lib/constants.ts`                     | The screen keeps the last three rejected letters; Esc does not remove them                      |
| K2-P2-14 | "learn" does nothing on an end screen             | Designed\* | `router.ts`, `learn-page.tsx`                                   | A move to the same path does nothing, and the end screen is a state of `/`                      |
| K2-P2-15 | Katakana words wait for ー and ッ                 | Designed   | `word-rows.ts`, `packages/model/src/session.ts`                 | They are rules, not kana, and the test does not introduce them                                  |
| K2-P2-16 | Texts                                             | Bug        | `parts/session/ru.ts`, `session-screen.tsx`, `session-test.tsx` | "3 кан": the Russian text has no plural forms; the spec sets the other three                    |
| K2-P2-17 | Accessibility: row names, the buffer              | Partly     | `kana-chart.tsx`, `kana-word.tsx`                               | Row names are romaji; the buffer is inside the first kana, but hidden from screen readers       |
| K2-P2-18 | The caret, gaps in the grid, the reset            | Partly     | `lockup.svg`, `word-tiles.tsx`, `profile-page.tsx`              | No blinking and no holes inside the grid; there is indeed no message after a reset              |
| EXTRA-01 | "streak and activity" 5000 px down                | Designed   | `word-rows.ts`, `progress-page.tsx`                             | The last two started rows are unfolded: after 46 kana they are r and w, 262 tiles               |

## Shared mechanisms

The items below refer to these five descriptions.

### Typing an answer and its verdict

One kana is typed in `pages/learn/model/typed.ts`, a word and a row in `pages/learn/model/stream.ts`. The rules are the same.

1. Each key is matched at once against the spellings of the kana (`typed.ts:153-156`). A rejected key does not enter the answer: it sets `ok = false`, raises the `rejected` count and stays on the screen in red (`typed.ts:157-173`).
2. The accepted prefix plus the first rejected key is kept as `firstError`, once per answer (`typed.ts:161-163`).
3. Backspace first removes all the red letters at once, then takes back the accepted letters of the unfinished kana one by one (`typed.ts:196-216`, `stream.ts:174-208`). It does not touch `ok`, `rejected` or `firstError`.
4. The answer ends only when the kana is typed in full (`typed.ts:184`).
5. Then `namedKana` (`pages/learn/lib/wrong-kana.ts:58-84`) decides which kana `firstError` names: first an introduced kana that looks similar and has a spelling that starts so, then the kana spelled exactly so. When several similar kana fit, the rejected keys that follow narrow them down.
6. `verdictOf` (`packages/model/src/verdict.ts:14-18`) gives the verdict. A slip is exactly one rejected key that names no kana, without Esc (`packages/model/src/grade.ts:46-51`), and it looks like a right answer. Any other error is `wrong`: the error screen shows, and the kana comes back in the round. In the test a slip may have up to two rejected keys.

The rules are in `docs/spec/learning.md:33-34`, ADR 132 and decision 205: "An error made stays recorded; Backspace corrects the screen, not the answer".

### The state of the learn page

The home, a session, the test, reading and their end screens are one route, `/`. A local `useState` holds which of them is shown (`pages/learn/ui/learn-page.tsx:21`, `:28`), so moving between them adds nothing to the browser history. `navigate` writes to the history only when the path changes; for the same path it returns at once (`shared/lib/router.ts:22-24`).

### The planner

`nextTask` (`packages/model/src/planner.ts:81-147`) goes over the kana of both tracks and picks in this order:

1. a review that is due;
2. a learning kana whose step has passed;
3. a new kana, when fewer than `LEARN_MAX` = 5 kana are learning;
4. a learning kana whose step has not passed yet.

The count of learning kana is common to both tracks (`planner.ts:107`, `:135`). The selected track matters only for the choice of a new kana (`planner.ts:136`). From its introduction to `learned` a kana needs at least 15.5 minutes (`docs/spec/learning.md:118`).

### What the home computes

- **The reason** ("next: the k row") is the planner's first task. It is computed again after a new event of the log, on a change of track, on a return to the tab and once a minute (`pages/learn/model/home.ts:14`, `:70-101`).
- **The outline** ("about 30 tasks: …") and **the forecast** of a row are plays of the model from the current moment (`entities/learn/model/insights-state.ts:83-123`). They are computed once per version of the log and track (`:128-138`), so again only after a new event, a change of track or a page load.

### Answer counters

`noteAnswer` (`packages/model/src/stats.ts:152-174`) keeps four separate counters, and the screens show different ones:

- all answers of a day, those of the test included (`:161`);
- the recalls of a day by track (`:164`);
- the last 10 recalls of a kana (`:166-168`);
- all recognitions of a kana and the errors in them (`:170-172`).

## Channel 1, P1

Each item gives its status, the cause with its place in the code, the rule, and how it was checked. "Differs from the audit" stands only where the mechanics differ from the audit's description.

### K1-P1-01. A typo corrected with Backspace is an error

- **Status:** as designed.
- **Cause.** Every example follows [one rule](#typing-an-answer-and-its-verdict):
  - な: `n` is accepted, `e` is rejected, `firstError = 'ne'`. Backspace takes `e` off the screen, and `a` completes the kana. `ne` names ね, so this is no slip: the verdict is `wrong`, and the screen shows "you typed ね ne / な na" (`pages/learn/lib/feedback.ts:114-135`). に typed `nu` is the same with ぬ.
  - たとえ: `i` is rejected while the caret stands before え, and it names い. `e` completes the word, and え gets `wrong`.
  - う: `k`, `o` and `e` are rejected in a row and shown together. One Backspace removes the whole rejected piece (`typed.ts:200-204`). Three keys are no slip, and `k` names no kana, so there is no "you typed". え typed `ko` is the same with two keys.
  - あ: one key, `s`, is rejected, and it names no kana. That is a slip, which looks like a right answer (`typed.ts:131-132`).
- **The letter inside `た`.** The caret and the buffer are rendered once, inside the first character of the word (`shared/ui/kana-word.tsx:98`, `:109-117`), and `shared/ui/task-controller.ts:106-112` moves them under the current kana with `translate3d`. That way a key press renders nothing (`docs/spec/frontend.md:36`).
- **Differs from the audit.** The rule is not random: the outcome depends on whether the first rejected key named a kana and on how many keys were rejected. The error screen of う does explain the error, with "this is う u" and a mnemonic; only the comparison is missing.
- **Check.** All the examples reproduced in the browser. In the log な has `wrong=ね` and 1 rejected key, う no named kana and 3 keys, あ no named kana and 1 key. In たとえ only え is wrong, with `wrong=い`.

### K1-P1-02. The task waits after a wrong key

- **Status:** as designed.
- **Cause.** Only a kana typed in full ends the answer (`pages/learn/model/typed.ts:184`). Enter and Space act only in the `waiting` phase, on the error screen (`pages/learn/lib/use-session-input.ts:79-88`). While a kana is being typed the phase is another one, and these keys do nothing. No timer ends the answer.
- **Rule.** `docs/spec/learning.md:33`: "The answer ends when the kana is typed in full". Decision 205: "The answer never waits for Backspace or Enter: the next right key goes on as before".
- **Differs from the audit.** "esc I don't know this kana" stands under the task all the time. There is indeed no hint about what to do after a wrong letter. The letter need not be erased: the next right key is accepted at once.
- **Check.** Reproduced: え after `a` and Enter did not change for 4 seconds, に after `nu` and Enter for 1.5 seconds.

### K1-P1-03. A wrong choice: which kana was picked

- **Status:** partly confirmed.
- **Cause.** `choiceError` (`pages/learn/lib/feedback.ts:146-153`) leaves the comparison empty and gives only the pair as a sentence. `pages/learn/ui/session-screen.tsx:210-212` renders that sentence with the class `sr-only`. The options hold a kana without its romaji.
- **Rule.** Decision 160: "A choice keeps the marks of its options", and the pair as a sentence "stays in the status line for a screen reader only". `docs/spec/learning.md:55-56` says the same.
- **Differs from the audit.** The option picked is marked: a red frame, a red kana and a line under it (`pages/learn/ui/session.css:794-802`). The right option gets a light frame and a blue line. Only the reading of the kana picked is missing.
- **Check.** Reproduced, the marks seen on a screenshot.

### K1-P1-04. "Strict IME" accepts `si` and `tu`

- **Status:** code and spec or ADR disagree.
- **Cause.** In the engine's table `si` and `tu` are strict spellings: `しシ shi,si`, `つツ tsu,tu` (`packages/engine/src/data/basic.ts:8-9`). The engine's spec agrees: for し, ち, つ, ふ and じ strict IME accepts the `same` as relaxed, `si` and `tu` included (`docs/spec/engine.md:116`).
- **What disagrees.** The hint in the profile, "Relaxed also accepts «si» for し and «tu» for つ." (`shared/i18n/parts/profile/en.ts:7`, `shared/i18n/parts/profile/ru.ts:8`), comes word for word from decision 70. The code follows the engine's spec; the hint and decision 70 do not. The test of the profile checks that the hint is shown, not what it says.
- **What the modes really differ in.** In hiragana relaxed adds `o` for を, a single `n` for ん, `ji`, `zi` and `dzi` for ぢ, `zu` and `dzu` for づ, and `cya`, `cyu`, `cyo` for ちゃ, ちゅ, ちょ. It also takes a vowel instead of `-` for ー and more spellings of the extended katakana.
- **The term IME** stands in two texts of the interface: "strict IME" and "turn off the Japanese IME: …" (`shared/i18n/en.ts:134`). No dictionary explains it.
- **Check.** Reproduced: in both modes `si` and `tu` were logged as right, without a rejected key. As a control, strict rejected `o` for を and relaxed accepted it. The list of differences comes from comparing `spellingsFor` over all hiragana.

### K1-P1-05. "Back" on the summary and during a session

- **Status:** as designed; no document mentions the "Back" button.
- **Cause.** A session and its summary live in [the state of the learn page](#the-state-of-the-learn-page) and add no history entries. "Back" opens the entry before: an earlier route of the app, or the page that was in the tab before it. The page unmounts, `pages/learn/lib/use-session-input.ts:112-113` ends the session, and the model of the summary goes with its `useState` (`learn-page.tsx:31`).
- **Rule.** `docs/spec/learning.md:62`: a session cannot be resumed, and "the summary, held in memory, is lost". The recorded answers stay.
- **Differs from the audit.** `about:blank` is not an address of the app: it is the empty page the auditor's tab started with. If `/progress` was open before the session, "Back" leads there.
- **Check.** Reproduced: in a new tab "Back" during a session opened `about:blank`, and "Forward" brought the home, not the session. The summary was also lost after a visit to `/progress`.

## Channel 1, P2

### K1-P2-01. The introduction does not show the wrong letter

- **Status:** as designed.
- **Cause.** On a wrong key `pages/learn/model/introduction.ts:52-57` tells the controller, but an introduction has no buffer for letters. The controller only turns the letter due red (`shared/ui/task-controller.ts:135-140`). Once typed, the introduction returns `NOTHING_WRONG` with `miss: false` (`introduction.ts:9-16`), so its tick is an ordinary one.
- **Rule.** Decision 205: "In an introduction the letter of the ghost hint that was due turns `miss`". `docs/spec/learning.md:29`: "An introduction is not an answer: nothing is timed and errors are not recorded".
- **Check.** Reproduced: after `o` the text did not change, the letter `a` turned red, and the tick had the colour of a right answer.

### K1-P2-02. A click on the explanation goes to the next task

- **Status:** as designed.
- **Cause.** `onClick` is on the container of the whole task (`pages/learn/ui/session-screen.tsx:541-553`). On the error screen any click outside the buttons calls `session.advance()`. The handler does not check whether text is selected.
- **Rule.** Decision 160: a task answered wrong waits for "`Enter`, `Space` or a click"; `docs/spec/learning.md:53` says the same.
- **Differs from the audit.** The text can be selected while the mouse button is held. Releasing it makes a click, the screen changes, and the selection is gone.
- **Check.** A click and a selection by dragging reproduced: the task went from 11 to 12 of 30, and the selection was empty. A double click reproduced in reading: the first click went from word 1 to word 2, the second changed nothing more, and the selection was empty.

### K1-P2-03. No mnemonic after Esc, no mark in the test

- **Status:** as designed.
- **Cause.** Esc only shows the romaji and marks the answer as helped (`pages/learn/model/typed.ts:186-195`); the notice line says "revealed: i" (`session-screen.tsx:589-590`). The mnemonic comes with the error screen, once the kana is typed (`feedback.ts:120-127`). The notice line holds a mnemonic only in an introduction (`session-screen.tsx:524-525`).
- **In the test** `recordPlace` (`pages/learn/model/stream.ts:325-339`) returns neither an error nor a mark, and a typed kana gets only the class `is-typed` (`task-controller.ts:117-119`).
- **Rule.** `docs/spec/learning.md:32` gives the mnemonic to "the held error of a typed kana". For the test, `:98`: "Nothing is shown after a row, no tick turns `miss`" and "typed kana keep their colour".
- **Check.** Reproduced in a session and in a row of the test.

### K1-P2-04. The line about a mix-up in the summary

- **Status:** as designed.
- **Cause.** The whole line is two kana, an arrow and the caption "picked instead" / "выбрана вместо" (`pages/learn/ui/summary-panel.tsx:159-174`, `shared/i18n/en.ts:124`, `shared/i18n/ru.ts:126`). Nothing is cut off: no content is wider than its box.
- **Two lines for one pair.** `pages/learn/model/session.ts:684-687` keeps ordered pairs. "Asked あ, picked お" and "asked お, picked あ" are two records, each with its own line.
- **Rule.** Decisions 148 and 176: the caption `picked instead` with each wrong choice.
- **Differs from the audit.** The phrase is not cut off: this is its full text in both languages.
- **Check.** Reproduced in both languages: two errors in opposite directions gave two lines.

### K1-P2-05. Texts of the summary and the home

- **Status:** as designed.
- **Cause.** Decisions set all these texts:
  - "the vowels are fully open" / "гласные открыты целиком": the session completed a row (`pages/learn/ui/summary-forecast.tsx:19-31`); decision 148, `docs/spec/learning.md:192`;
  - "no forecast for the k row yet" / "для ряда k прогноза пока нет": the median of the plays is over 60 sessions (`entities/learn/model/insights.ts:136-138`); decisions 142 and 197;
  - "typed with errors" / "с ошибками": decision 90 shortened the Russian text from "набраны с ошибками" and did not touch the English one;
  - "words you can read now" / "слова, которые уже можно прочитать": decision 196 gives both.
- **Check.** The texts were seen in the browser; their origin was found in the decisions.

### K1-P2-06. "Ball" and "dot" for お

- **Status:** as designed; no rule makes these texts agree.
- **Cause.** They belong to two dictionaries:
  - the mnemonic: "…а справа вверху подброшенный мяч…", a tossed ball (`shared/i18n/parts/mnemonics/ru.ts:10`, #295); in English "a dot flying off at the top right" (`shared/i18n/parts/mnemonics/en.ts:12`);
  - the difference of the pair あ/お: "у お справа вверху точка", a dot (`shared/i18n/parts/session/ru.ts:87`, #265); in English "お has a dot at the top right" (`shared/i18n/parts/session/en.ts:98`).
- **Rule.** `docs/spec/content.md:82`: the mnemonics are written by hand for each language, and the maintainer reviews them as one table. The spec does not tie them to the texts of the pairs, and the tests check each dictionary on its own.
- **Check.** Only the code and the git history were read.

### K1-P2-07. The letters of a choice question

- **Status:** partly confirmed.
- **Cause.** One element with one style draws every question (`shared/ui/kana-task.tsx:313-320`): JetBrains Mono 400 at 72 px. The impression comes from the shapes of this monospaced font (sizes at 100 px):
  - `o` is a narrow oval, 44×57; zero is 44×75 with a dot inside;
  - `u` has no foot, so it repeats the shape of `U` and differs only in height: 42×56 against 42×74. A single letter in the middle of a card has nothing next to it to compare with;
  - `i` has a serif at the top and a wide base, 48 px, so `shi`, `ni` and `i` look unlike `na` and `a`.
- **Differs from the audit.** There is one font: the browser reported the file `JetBrainsMono-Regular` for `a`, `i`, `u`, `e`, `o`, `na`, `ni` and `shi`. The files of JetBrains Mono last changed on 2026-11-08 (#66), the font styles on 2026-11-20 (#184). The recent PRs that changed fonts changed others: #311 (Golos Text) and #274 (Noto Sans JP).
- **Check.** The font and the sizes were read from the browser.

### K1-P2-08. A caret where nothing is typed

- **Status:** partly confirmed.
- **Cause.** The same shape is used in four places:
  - the logo: a rectangle inside `assets/logo/lockup.svg`, which is shown as an image (`app/App.tsx:85`);
  - the path on the home: a mark before the kana that opens next (`pages/learn/ui/home/panels/home-path.tsx:46-47`, `:80`), decision 155;
  - the test result: a mark before the first locked kana of the row where learning starts (`shared/ui/kana-chart.tsx:136`, `:198-204`), decision 184;
  - the tasks: the caret to the left of the kana, with the typed letters below (`shared/ui/kana-task.tsx:198`), decision 43.
- **Differs from the audit.**
  - No caret blinks. These classes have no animation (`app/styles/index.css:58-67`, `:184-190`); decisions 128 and 134 removed the blinking.
  - The field has a name: its `aria-label`, "Kana answer input", is always there (`learn-page.tsx:151`). On the home the field is hidden from screen readers (`:153`); on the other screens it is the first thing in `main`.
- **Check.** Reproduced: six frames of the logo over two seconds were equal, and the page's list of animations was empty. The accessibility tree of reading, the session summary and the test result starts with this named field.

### K1-P2-09. The forecast of a row jumps

- **Status:** code and spec or ADR disagree.
- **What disagrees.** `docs/spec/learning.md:180`: the forecast is computed "with a fixed seed, so the same log gives the same numbers". The comment at `entities/learn/model/insights.ts:17` promises the same.
- **Cause.** The seed is fixed, but the current time goes into the computation:
  - `insights-state.ts:88` passes `now`, and each of the 10 plays starts from it (`packages/model/src/forecast.ts:207`);
  - after a recent task a play continues the current sitting, which began at `sittingStart` (`forecast.ts:223-232`). How many more sessions fit into its 5 minutes depends on `now`;
  - another `now` also changes which steps have passed, and with them how the random numbers are used. From there the whole play goes another way.
- **Different numbers on different screens.** The home shows the range from the 10th to the 90th percentile, the summary the median of the same computation (`pages/learn/ui/summary-forecast.tsx:33-65`; decision 148, ADR 108). With a median over 60 the line becomes "no forecast for the k row yet", and the top of the range is cut at 60 (`insights.ts:136-144`).
- **Why 1 kana took 1 session and 2 kana took 5.** Free places decide, not the size of the row. Right after the test no kana is learning, and し enters the next session. After that session all five places are taken, and a new kana waits until one of the five is learned.
- **Check.** In the browser one log of 32 events, reloaded every 21 seconds, gave 14–60, 20–42, 20–40, 12–44, 10–24 and 13–25. In the model the forecast changed within 15 minutes without answers for 216 of 240 synthetic logs. The audit's scenario repeated in the model gave 1 session for the s row, then 4 for the n row.

### K1-P2-10. The promise of the home changes and differs from the session

- **Status:** as designed; the documents do not describe a reason and an outline that contradict each other on one screen.
- **"1 new kana" → "2 new kana".** The outline is one play from the moment it is computed (`packages/model/src/forecast.ts:290-314`). A sign-in button leaves the page (`pages/profile/ui/profile-page.tsx:44`, `:52`, `entities/user/model/store.ts:99-113`), and on the return the app loads and computes the outline again, from another time. `docs/spec/learning.md:158`: "it is an outline, not a promise".
- **"next: the k row" → "practise 3 weak kana".** The reason is computed again every minute. When the step of a learning kana passes, the planner puts it before a new one (`planner.ts:133-138`). The rule is in `docs/spec/learning.md:156`. This timer does not compute the outline or the forecast, so the old outline stays next to the new reason.
- **"next: the s row", but the new kana were し つ な に ぬ.** The reason names the row of the first new kana (`packages/model/src/home.ts:50-52`), the outline counts all of them. In the s row only し was locked; つ, な, に and ぬ follow in track order.
- **Check.**
  - In the browser "next: the k row" became "practise 1 weak kana: う" at second 57, next to an unchanged "1 new kana". The log got no new events.
  - In the model, within 30 minutes without answers, the reason changed for 17 of 240 logs and the outline for 170. The sequence し つ な に ぬ came out exactly.
  - The sign-in itself was not run: that path was only read in the code.

### K1-P2-11. The "weak" kana do not match the recent answers

- **Status:** as designed.
- **Cause.** `isWeak` (`packages/model/src/home.ts:26-32`) calls only a learning kana weak, on either of two signs:
  - it has at least 5 recalls among the last 10, and their accuracy is under 80%;
  - its mix-ups with other kana add up to 2 or more.
- **Why the audit saw what it saw:**
  - お at 100%: the accuracy comes from recalls, and two wrong choices gave two mix-ups. Only a right answer in "which of the similar kana is it?" or "find the error" lowers a mix-up (`packages/model/src/grade.ts:200-204`); right recalls do not;
  - い after 6 of 7: 86% is over the line, but two different mix-ups add up to 2;
  - に and え with one error: fewer than five recalls and one mix-up;
  - う: an error that names no kana makes no mix-up, and there were fewer than five recalls.
- **Rule.** `docs/spec/metrics.md:20`, `docs/spec/learning.md:156`.
- **Differs from the audit.** The description is right, but "weak" is a state built up over time, not the outcome of the last session.
- **Check.** Each of the four cases repeated in the model. The browser also called お weak at 100% with two mix-ups.

### K1-P2-12. The number of answers on `/progress`

- **Status:** as designed.
- **Cause.** The number of a day is the sum of the recalls of both tracks (`pages/progress/lib/activity.ts:38`). Recognitions, similar kana, builds, words, runs and the test are not in it ([Answer counters](#answer-counters)). About one task in four on a learning kana is a recognition (`RECOGNITION_SHARE` = 0.25).
- **The sums.** 63 tasks without introductions gave 52, so eleven were not recalls. The next 15 gave 11, and the last 5 were all recalls.
- **Rule.** `docs/spec/metrics.md:98`: "A day's fill is its number of recall answers of both tracks".
- **Differs from the audit.** No answer is lost: all of them are recorded, but this number does not count them all.
- **Check.** Reproduced: the log of a session held 21 recalls, 5 choices and 5 introductions, and the cell said "21 answers".

### K1-P2-13. "5 of 10 answers", and 100% next to 33%

- **Status:** as designed.
- **Cause.** The median and the accuracy come from the last 10 recalls of the kana. While there are fewer, the card adds "n of 10 answers" (`features/kana-details/lib/lines.ts:54-63`). "recognition" counts every choice ever made (`:77-94`), so 100% in recall and 33% in recognition do not contradict each other.
- **Rule.** `docs/spec/metrics.md:15-18` and `:90` (`with "n of 10 answers" while fewer`), decision 147. They also set the words "median" and "ms"; the interface does not explain them.
- **Check.** Reproduced with the same texts and numbers: "accuracy 100% · 5 of 10 answers", "recognition 33% (1 of 3)".

### K1-P2-14. Kana shown in a session, but "locked" in the tables

- **Status:** as designed.
- **Cause.**
  - か: the `intro` event is written only when the romaji is typed in full (`pages/learn/model/introduction.ts:61-69`). Leaving earlier puts nothing into the log.
  - し and つ in the test: a wrong answer leaves the kana new (`packages/model/src/fold.ts:909-912`).
  - "opens next" goes to one kana per track: the first locked one whose parts are all learned (`packages/model/src/view.ts:139-148`). So し has it and つ does not.
- **Rule.** `docs/spec/learning.md:29` and `:122`, ADR 137, point 5.
- **Check.** Leaving on the introduction of か and the errors in the test reproduced.

### K1-P2-15. The letters in a row of the test, and "these kana"

- **Status:** partly confirmed.
- **Cause.** The buffer stands under the current kana, and an accepted letter shows there. When the kana is complete, the buffer empties and the caret moves on (`pages/learn/model/stream.ts:141-148`). One letter types a vowel and completes it at once, so no letter ever shows under a vowel.
- **"The next days start with reviews of these kana."** stands under the number of kana marked; the kana themselves are in the table below (`pages/learn/ui/session-test-result.tsx:113`, `:116-120`). Decision 184 sets this order.
- **Differs from the audit.** The letters do show, but briefly: `k` stays under か until `a`.
- **Check.** Reproduced, `k` seen on a screenshot.

### K1-P2-16. Row headers for a screen reader

- **Status:** as designed.
- **Cause.** The name of a row is made of the spellings of its kana: `Ka - Ki - Ku - Ke - Ko` (`packages/engine/src/data/notation.ts:34-39`). Only "vowels" is translated; the others take `row.name` (`widgets/kana-table/lib/chart.ts:64`), which becomes the `aria-label` of the header (`shared/ui/kana-chart.tsx:140-147`).
- **Rule.** ADR 044 and `docs/spec/frontend.md:90`: row names are romaji, the same in every language.
- **Differs from the audit.** This is romaji, not English. ADR 044 gives the short names `k`, `s`, `ky`, while the table announces the long one. The list of words on the same page calls the same row "the k row" (`pages/progress/ui/word-list.tsx:25-33`).
- **Check.** Reproduced on `/progress` and on the test result.

### K1-P2-17. The `y` and `w` rows of the path

- **Status:** partly confirmed.
- **Cause.** The table on `/progress` puts や ゆ よ in columns 1, 3 and 5 (`entities/learn/lib/rows.ts:20`, `:36-42`). The path takes the same rows, drops their empty places (`entities/learn/lib/path.ts:53`) and lists the kana one after another (`pages/learn/ui/home/panels/home-path.tsx:71-84`).
- **Differs from the audit.** For `w` there is no difference from `/progress`. Only the `y` row has empty places; わ を ん stand one after another in the table too, を under い and ん under う.
- **Rule.** Decision 155 describes the look of the path and says nothing about lining up with the vowels.
- **Check.** Reproduced by comparing the coordinates of the kana on both screens.

### K1-P2-18. The meaning on a tile and in the word card

- **Status:** as designed.
- **Cause.** A tile shows the short meaning of its word (`shared/ui/word-tiles.tsx`, decisions 192 and 196). The card hides the reading and the meaning each time it opens (`features/word-card/ui/word-card-dialog.tsx`, decision 193). A click on a kana of the card closes it and opens the kana details (`app/App.tsx:53-58`). Esc closes the dialog, and the focus goes back to the tile it all started from (`shared/ui/dialog.tsx:55-63`).
- **Rule.** `docs/spec/metrics.md:93`: the meaning is hidden "so that the learner reads it first"; `:96`: "One dialog at a time".
- **Check.** Reproduced.

### K1-P2-19. The column captions of "words by row"

- **Status:** as designed.
- **Cause.** The captions always stand over the list, but the numbers are conditional (`pages/progress/ui/word-list.tsx:75-81`). The left one shows when a kana of the row is introduced, the right one when the row has at least 20 words (`entities/prompt/model/word-index.ts:35-40`).
- **The numbers.** The vowels are introduced and have 8 words: only the left number. The s row is not started and has 24: only the right one. The k row (13 words) and the h row (17) are not started and have too few: nothing.
- **Rule.** Decision 202: "an empty cell is a number not shown"; `docs/spec/metrics.md:86`.
- **Check.** The same numbers reproduced.

### K1-P2-20. The focus ring, the extra Tab stop, the reset

- **Status:** partly confirmed.
- **The ring.** An effect puts the focus on the main button, and it runs only when `focusTarget` changes (`pages/learn/ui/home/home-screen.tsx:106-111`). A click on `ru` moves the focus to the language button (`app/lang-switch.tsx:18-24`). A new language does not change `focusTarget`, so the focus stays there. After a mouse click the browser draws no ring on the language button, so there is none anywhere. After a switch with the keyboard the ring is on the language button.
- **The extra Tab stop.** The card is a native `<dialog>` opened with `showModal()` (`shared/ui/dialog.tsx:40-51`, `:103`). After the last button the browser takes the focus out of the page, into its own interface, and only then back to "close". No element of the app stands there.
- **The reset.** The button resets the log and closes the dialog (`pages/profile/ui/profile-page.tsx:104-107`); the code shows no message. The spec asks only for a confirmation dialog (`docs/spec/storage-sync.md:99`).
- **Differs from the audit.** The "invisible stop" is the browser, not the app. The rest is confirmed.
- **Check.** All of it reproduced: after the last button `BODY` is active, and the profile page does not change after the reset.

## Channel 2, P0

### K2-P0-01. On the katakana track the sessions give hiragana

- **Status:** as designed; the documents do not name the case where the other track takes all five places.
- **Cause.** See [the planner](#the-planner).
  - Five hiragana were learning by then: ひ み が ぎ ぐ. The planner counts the learning kana of both tracks together, so the limit of 5 was reached, and it never came to the choice of a new katakana (`packages/model/src/planner.ts:107`, `:135-138`).
  - The 15 katakana of the test were learned already, with reviews due in 1–3 days. So the whole session was made of the five hiragana.
  - `き ゛` and the choice among `は/ひ/ほ/ふ` are the same five kana as a build and a recognition (`packages/model/src/session.ts:414-439`).
  - Words come only from the selected track (`session.ts:186`). After the rows a, k, s of katakana 14 can be read, and words need 25.
  - A place frees up no sooner than 15.5 minutes after the introduction of its kana, so several short sessions in a row change nothing.
- **The home.** The reason collects the weak kana of both tracks (`packages/model/src/home.ts:60-66`), hence "practise 1 weak kana: み".
- **"since the last session".** The block compares the current state with the state before the last `start` (`entities/learn/model/learn-store.ts:269-275`, `docs/spec/learning.md:186`). Entering a session writes `start` (`learn-store.ts:502-506`). Entering and leaving without an answer moved the point of comparison past the test, and the 15 kana were no longer new.
- **Rule.** `docs/spec/learning.md:7`: the track is "the one new kana come from; a session reviews the due kana of both tracks". `:14`: a new kana comes "when fewer than `LEARN_MAX` = 5 kana are learning", with no word about the track. ADR 100, point 5; ADR 109. The open question O14 (`docs/spec/decisions.md:87`) is close, but it is about another rule, `TRACK_LAG`.
- **Check.** Reproduced: "start from zero" on katakana gave 30 tasks on み が ぎ ぐ ひ only. Four full sessions in a row introduced no katakana. After entering and leaving without an answer the block said "no kana got stronger".

## Channel 2, P1

### K2-P1-01. A continued test reports 29, not 44

- **Status:** as designed.
- **Cause.** A continuation is a new test with its own list of asked kana: `asked` is cleared at the start (`pages/learn/model/session.ts:854`). The result counts only the kana of that list that the test introduced (`pages/learn/lib/test-result.ts:36-38`). The table under the numbers shows the whole track.
- **Rule.** `docs/spec/learning.md:101`: "the number of kana the test asked and introduced"; `:102`: the button "starts a new test from that row".
- **The number next to it,** "you can read", has another base: all introduced kana of the track (`pages/learn/ui/session-test-result.tsx:37-53`).
- **Check.** Reproduced: "29 kana" next to "492 words", with 44 learned cells in the table.

### K2-P1-02. Corrected input in the test, a session and reading

- **Status:** as designed. The cause is that of K1-P1-01, but the test behaves in its own way.
- **The test.**
  - ひ: `h` is accepted, `u` is rejected, and `hu` names ふ. The answer is wrong, and the kana stays new (`packages/model/src/fold.ts:909-912`). み typed `mu` is the same with む.
  - つ: one key, `x`, is rejected, and it names no kana. That is a slip, and in the test a slip is a right answer (`packages/model/src/grade.ts:48-50`), so つ becomes learned at once.
  - After a row the test says nothing (`pages/learn/model/stream.ts:325-339`), and the result shows only numbers and the table. The kana that did not count appear there only as locked.
- **A session and reading.** `fu` for ひ and `ta` for だ are two rejected keys each, which is no slip. Reading uses the same word tasks (`docs/spec/learning.md:108`).
- **Rule.** `docs/spec/learning.md:34`: "a rejected key it takes away is still an error"; `:98`, `:122`; ADR 132; ADR 137, point 5; decision 205.
- **Check.** The test and the session reproduced: in the log ひ has `wrong=ふ`, み `wrong=む`, つ no named kana. `ta` → `darui` was only read in the code; in the browser reading was checked on another word, おのずから.

### K2-P1-03. Reading promises a return "at the end of the session"

- **Status:** as designed.
- **Cause.** Reading runs on the core of a session, and the same function builds the promise (`pages/learn/lib/feedback.ts:248-256`). The promise is kept: the kana comes back in the round of the reading. Nothing goes into the log, because the answers go to a sandbox (`pages/learn/model/session.ts:864-873`).
- **Where this is said.** Only on the last screen (`pages/learn/ui/session-reading.tsx:61`). Decision 198 turned down a line under the button: "No line under it: the end of reading says it is practice (201)".
- **Rule.** `docs/spec/learning.md:108-111`: the errors are shown "the same way" as in a session.
- **Check.** Reproduced: a whole reading added 0 events to the log.

### K2-P1-04. 100% accuracy for kana with errors

- **Status:** as designed.
- **Cause.** The accuracy in the table is the share of right answers among the last 10 recalls (`widgets/kana-table/lib/chart.ts:46-52`). Wrong choices are not in it, a slip counts as right, and an old error leaves the window after ten new recalls. The card shows other counters next to it: the mix-ups and all the choices.
- **Why only み is weak.** Two mix-ups with む make it weak (see K1-P2-11). ひ at 80% is not under the line. わ at 67% does not meet the rule if it has fewer than five recalls or is no longer learning; without the auditor's log it is not known which of the two it was.
- **Rule.** `docs/spec/metrics.md:16`, `:18`, `:20`.
- **Check.** Reproduced: after two errors and eleven right recalls み had 100% in the table, "mixed up with む ×2" and "recognition 0% (0 of 1)" in its card, and the home called it weak.

## Channel 2, P2

### K2-P2-01. "you can read / words" without numbers

- **Status:** as designed. This is the element of K1-P2-19.
- **Cause.** It is the heading of the two columns on the right. It stands on a line of its own over the list and is hidden from screen readers (`pages/progress/ui/word-list.tsx:171-175`). The numbers are in the rows.
- **Rule.** Decision 202: the caption `you can read / words` "over the numbers".
- **Differs from the audit.** This is no counter and never holds a value.
- **Check.** Reproduced.

### K2-P2-02. Incomplete numbers in "words by row"

- **Status:** as designed.
- **Cause.**
  - No total: the row has fewer than 20 words, and `shownCount` returns `null` (`entities/prompt/model/word-index.ts:35-40`).
  - No rows ny, my, ry and by: they open no word of the dictionary, and such rows are skipped (`pages/progress/lib/word-rows.ts:38-39`).
  - The hy row with 0: its only word needs the rule of っ or ー.
  - 17/24, 47/61 and 12/25 after all 104 kana: the other words need the same rules. The test introduces kana only; a rule comes in a session, before a word (`docs/spec/learning.md:73`). The caption "need more kana" stands over every word that cannot be read, these included (`word-list.tsx:88-102`).
  - "101 words" for the g row: the home counts every word of the row, the ones already readable too (`pages/learn/ui/home/panels/home-forecast.tsx:23-24`).
- **Rule.** Decisions 197 and 202; `docs/spec/learning.md:69`, `:164`, `:167`; `docs/spec/metrics.md:85-88`.
- **Check.** The numbers of the rows reproduced in the browser after a test of all 104 kana. In the word file of the build the g row has 101 words: 74 do without げ and ご, 27 do not. が, ぎ and ぐ were introduced by then, hence the 74 readable words.

### K2-P2-03. `/progress` forgets the unfolded rows

- **Status:** as designed.
- **Cause.** A `useState` of the list holds the folding (`pages/progress/ui/word-list.tsx:120`). Leaving the page unmounts the list, and on the return the last two started rows are unfolded again.
- **Rule.** `docs/spec/metrics.md:87`: "the choice lasts while the page is shown and is not stored".
- **Check.** Reproduced.

### K2-P2-04. `/progress` resets the track

- **Status:** as designed.
- **Cause.** The track of the page is local state that starts from the home's track (`pages/progress/ui/progress-page.tsx:61-63`).
- **Rule.** `docs/spec/metrics.md:82`: the switch is "view-only", "never writes it, and is forgotten on leaving the page"; decision 146.
- **Check.** Reproduced.

### K2-P2-05. Dialogs and "Back" on `/progress`

- **Status:** as designed; the documents do not describe "Back" with a dialog open.
- **Cause.** A click on a kana of the word card closes it and opens the kana details (`app/App.tsx:53-58`). Nothing remembers the dialog before. Dialogs add no history entries, so "Back" changes the route.
- **Rule.** `docs/spec/metrics.md:96`: "One dialog at a time… A kana of the card closes it and opens the details".
- **Check.** Reproduced: the history did not grow when one dialog replaced another, and "Back" opened `/`.

### K2-P2-06. The tooltip of the chart stands at the left edge

- **Status:** bug in the code.
- **Cause.**
  1. The position of the tooltip is given in numbers: `style={{ left: cursorX, top: … }}` (`pages/progress/ui/stats-chart.tsx:214`).
  2. Preact 11.1.0 assigns the value as it is, without a unit (`apps/web/node_modules/preact/src/diff/props.js:9-16`).
  3. For `left` and `top` a number without a unit is not a valid CSS value, and the browser drops it. The `style` attribute of the tooltip stays empty.
  4. With `position: absolute` the tooltip falls back to its place in the flow: the left edge, under the chart. Then `transform: translate(-50%, -100%)` moves it left by half its width (`pages/progress/ui/stats.css:36-48`), up to the edge of the window. For the last bars the shift is almost its whole width (`:54-56`), and it goes past the edge.
- **Why the mouse and the keyboard give the same.** Both change the same `current`, and one element draws the tooltip.
- **Since when.** The code came with #138 (2026-11-14), and Preact 11 has been in the project from the start. The tooltip has never stood in its place.
- **Check.** Reproduced: the computed `left` was 0, and the left edge of the tooltip was at 1, 4 and −90 px for different bars and ways to pick them.

### K2-P2-07. The first cell of the map and the name of the month

- **Status:** as designed.
- **Cause.** The grid starts on a Monday and holds 26 weeks at 1280 px (`pages/progress/lib/activity.ts:75-87`). For 2026-12-13 that Monday is June 15. Only a column with the 1st of a month gets its name (`pages/progress/ui/activity-map.tsx:71-80`). June 1 is outside the grid, so the first name is July.
- **Rule.** `docs/design/source/components/ActivityMap/README.md:17`: "Month names over the first week of a month"; decision 137 (at most 26 weeks).
- **Check.** Reproduced: on 2026-12-14 the first cell was June 22 and the first name July.

### K2-P2-08. The streak and the activity do not match the answers

- **Status:** as designed.
- **Cause.** Any answer makes a day active, an answer of the test too (`packages/model/src/stats.ts:161`, `pages/progress/lib/activity.ts:35-42`). The number in the cell counts recalls only. After one test there are none, so the cell says "no answers" (`activity-map.tsx:65`), although it has the first step of the fill (`activity.ts:66-69`). "19 answers" after a session of 30+5 are 19 recalls of 35 tasks (see K1-P2-12).
- **Rule.** `docs/spec/metrics.md:35`: "A day is active when it has at least one answer"; `:98`: "A day with an answer and no recall answer is drawn at the first step"; `docs/spec/learning.md:122`: after the test "its day is active"; decision 130 sets the text "no answers".
- **Check.** Reproduced: after one test the streak was 1, the active days were 1, and the cell said "no answers, current streak, today".

### K2-P2-09. "next: the h row" and five new kana

- **Status:** as designed. The cause is that of the third part of K1-P2-10.
- **Cause.** The reason names the row of the first new kana (`packages/model/src/home.ts:50-52`). The outline counts all new kana of the session. After ひ the planner takes the next kana of the track whose parts are learned: み, が, ぎ, ぐ (`planner.ts:54-62`).
- **Rule.** `docs/spec/learning.md:146` ("a label of what the session does first") and `:153`.
- **Check.** Reproduced: the session introduced ひ み が ぎ ぐ.

### K2-P2-10. The summary: words with っ, こ, the cut-off line

- **Status:** as designed.
- **Words with っ.** The list starts with the words that became readable last (`entities/prompt/model/word-index.ts:71-79`). The moment of a word is the latest of the moments of its kana and rules. The session introduced the rule of っ after its new kana, so all the words with っ came first and took all 12 places (`pages/learn/ui/word-buttons.tsx:13`, `:35`). The words with ひ, み and が stayed behind "and … more", 155 of them in the reproduction. The rule is in `docs/spec/learning.md:201`.
- **こ.** The round takes the first five kana answered wrong (`packages/model/src/session.ts:474`, `ROUND_MAX`; `docs/spec/learning.md:72`). "typed with errors" lists them all (`pages/learn/model/session.ts:680-683`). By this rule こ was the sixth or later. For such a kana the error screen does not promise a return either.
- **"み → む picked instead".** See K1-P2-04.
- **Check.** Reproduced: 12 words, all with っ. In a session with eight kana answered wrong the first five got the promise, the round had 5 kana, and the summary named all eight.

### K2-P2-11. No "you typed" comparison and no romaji of the kana picked

- **Status:** partly confirmed.
- **Cause.** The comparison shows only if the accepted prefix plus the first rejected key names a kana (`pages/learn/lib/feedback.ts:120-134`). Otherwise the screen holds only the right kana and a mnemonic.
- **Differs from the audit.** Erasing has no effect on it: な typed `ne` → Backspace → `a` shows "you typed ね ne" (K1-P1-01). In the cases channel 2 describes, the first rejected key names no kana: `f` for ひ, `t` for だ, `s` for ず in おのずから.
- **The romaji of the kana picked** is indeed not on the screen, see K1-P1-03.
- **Rule.** `docs/spec/learning.md:33` and `:55`, ADR 132.
- **Check.** Both outcomes reproduced.

### K2-P2-12. Backspace behaves differently

- **Status:** as designed.
- **Cause.** There is [one rule](#typing-an-answer-and-its-verdict), but the examples meet different steps of it:
  - `fu` for ひ: both letters are rejected, and one Backspace removes them together;
  - `o` in a word: one letter is rejected, and it goes;
  - in a word, after a typed kana, there is nothing to erase: `stream.ts:184-187` returns when the buffer of the current kana is empty.
- **Rule.** Decision 205: "a kana typed in full stays, in a word and a run too"; `docs/spec/learning.md:34`.
- **Differs from the audit.** A single kana and a word do not differ: two letters rejected in a row go together in a word too.
- **Check.** Reproduced: one Backspace removed `qx` in a word at once, and two Backspaces after a typed kana changed nothing.

### K2-P2-13. Reading shows only the last three letters

- **Status:** as designed.
- **Cause.** The screen keeps the last three rejected letters: `MISSED_SHOWN` = 3 (`pages/learn/lib/constants.ts:10`, `pages/learn/model/stream.ts:133`). Enter does nothing while a kana is being typed (K1-P1-02). Esc shows the answer and leaves the red letters (`stream.ts:167-173`): only an accepted key or Backspace removes them.
- **Rule.** Decision 205: "the last 3 at most"; `docs/spec/learning.md:34`: "until the next accepted key or Backspace".
- **Check.** Reproduced letter by letter: `s`, `su`, `suk`, `uka`, `kar`, `ara`. After Enter and Esc `ara` was still there; after `z` the letters were gone.

### K2-P2-14. "learn" and the logo do nothing on an end screen

- **Status:** as designed; the documents do not describe a click on the link of the screen already open.
- **Cause.** Both links lead to `/`, and the test result and the end of reading are shown on the same `/`. For the same path `navigate` returns at once (`shared/lib/router.ts:22-24`), so the state of the page does not change. "Back" opens the history entry before, and the end screen is lost for the reason given in K1-P1-05.
- **Rule.** Decision 184: the test result is a page with "`learn` open"; by `docs/spec/learning.md:101` its button `go home` returns to `/`.
- **Check.** Reproduced on both screens. "Back" from the end of reading opened `/progress`, "Forward" the home without the end screen.

### K2-P2-15. Katakana words wait only for ー or ッ

- **Status:** as designed.
- **Cause.** っ and ー are rules, not kana of a track (`docs/spec/learning.md:10`). A word can be read when both its kana and its rules are introduced (`:68-69`). The test introduces no rules. A rule comes in a session, before a word, and words start at 25 readable ones (`packages/model/src/session.ts:214`, `:308-333`). After the rows a, k, s of katakana there are 14. One caption, "need more kana", stands over all the words that cannot be read (`pages/progress/ui/word-list.tsx:88-90`).
- **Check.** Reproduced: in the k row ケーキ, コック, クッキー and カッコイイ stand under this caption.

### K2-P2-16. Texts

- **Status:** bug in the code for one text of four; the spec sets the other three.
- **"наберите 3 кан подряд": the bug.** The Russian text for screen readers, `session.ask.run`, is "наберите {count} кан подряд" without plural forms (`shared/i18n/parts/session/ru.ts:32`). `t` writes it, not `tPlural` (`pages/learn/ui/session-screen.tsx:78`). It is right for 5 kana and wrong for 2, 3 and 4.
- **"The basic hiragana are learned."** The suggestion of katakana shows when the 46 basic kana are learned and no katakana is introduced (`packages/model/src/view.ts:149-157`, `pages/learn/model/home.ts:124-132`). One text serves every case: `docs/spec/learning.md:161`.
- **The opening screen of a continued test.** `testOpenStage` gets the track, not the row (`pages/learn/ui/session-test.tsx:54-58`). `docs/spec/learning.md:97`: the screen stands before every test, "a continued one too".
- **"… comes back at the end of the session" in reading.** See K2-P1-03.
- **Check.** All four texts were seen in the browser; "наберите 3 кан подряд" on the row ゆ や よ.

### K2-P2-17. Accessibility

- **Status:** partly confirmed.
- **Row headers.** The cause is that of K1-P2-16: romaji by ADR 044, not English.
- **The buffer inside the first kana.** This is how a word is marked up: the caret and the buffer stand once, in the first character, and the controller moves them on the screen (K1-P1-01).
- **Differs from the audit.** It does not change what a screen reader reads. Each character, its buffer included, is hidden with `aria-hidden` (`shared/ui/kana-word.tsx:96`), and an `aria-label` names the whole word (`:86`).
- **Check.** The place of the buffer reproduced on たとえ. In the accessibility tree of the word なくす, after `qx`, these letters are absent; there is only "type the romaji of なくす".

### K2-P2-18. The caret, empty places in the grid, the reset

- **Status:** partly confirmed.
- **The caret.** It does not blink in the logo or in the table of the test result, see K1-P2-08. The mark between は and ひ stands before the first locked kana of the h row.
- **The grid of words.** A word of 6 characters or more takes two cells (`shared/ui/word-tiles.tsx:27`, `:58`), and the grid packs densely (`:44`). It has no holes inside. What looks empty is the second cell of a wide tile, that of じゃぶじゃぶ too. The only free cells are at the end of the last row.
- **The reset.** There is indeed no message, see K1-P2-20.
- **Check.** Reproduced. The grid was measured after a test of all 104 kana at widths from 1024 to 1920 px: 6 or 7 columns, with the next word or the end of the row right after じゃぶじゃぶ.

## Before the audit

### EXTRA-01. "streak and activity" about 5000 px down

- **Status:** as designed.
- **Cause.** The list of words stands between the table and the statistics (`pages/progress/ui/progress-page.tsx:98-110`). When the list first shows, the last two started rows are unfolded (`pages/progress/lib/word-rows.ts:7`, `:51-56`). After a test of 46 kana these are r and w, with 197 and 65 readable words: 262 tiles.
- **Rule.** `docs/spec/metrics.md:82` (the order of the blocks) and `:87` ("the last 2 rows", "start unfolded"), decision 202.
- **Check.** Reproduced at 1280 px: the list takes 3987 px, and the block starts at 4971 px. After all 104 kana the last rows are short, and the block starts at 2167 px.

## Other observations

These were seen during the investigation and are not in the audit.

1. **The minimum height of the chart has no effect either.** `pages/progress/ui/stats-chart.tsx:123` gives `minHeight` as a number, like the position of the tooltip in K2-P2-06. Its computed value is `auto`. No other size in a `style` is given as a number.
2. **The code and the spec disagree on a slip in a build.** By `docs/spec/learning.md:38` a slip in a build waits for the pause and goes on, as a right answer does. The code takes any rejected key in a build as an error (`packages/model/src/grade.ts:67-75`), and a test holds it to that (`packages/model/src/verdict.test.ts:42`). Checked with a call of `verdictOf`.
3. **The reason and the outline of the home can contradict each other.** The reason is computed every minute, the outline only after a new event. In the browser "practise 1 weak kana: う" stood next to "1 new kana".
4. **Two numbers of the test result have different bases.** "marked as learned" counts the kana of this test, "you can read" the words of all introduced kana of the track. Hence "29 kana" next to "492 words".
5. **On `/progress` one row has two names for a screen reader:** `Ka - Ki - Ku - Ke - Ko` in the table and "the k row" in the list of words. ADR 044 gives the short form.
6. **The class `is-done` stays on the next task.** `shared/ui/task-controller.ts:232` puts it on the root, and only `reset()` removes it (`:245`). Between two recalls in a row it stays. Nothing shows on the screen: no style uses the class on the root.
7. **The spec contradicts itself on the katakana suggestion.** `docs/spec/learning.md:8` says that nothing shows it yet, and `:161` describes how the home shows it.
