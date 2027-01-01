# Pages and shared UI

Part of the [architecture description](README.md) of the current code. The learning screen (`pages/learn`) has two files of its own: [learn-screens.md](learn-screens.md), the home and what a session and its summary draw, and [learn-session.md](learn-session.md), the core of a session, its mechanics, the placement test, the reading session and the chunks.

## The progress screen (`pages/progress`)

- `pages/progress` (a lazy route at `/progress`, P8; before it `pages/stats` at `/stats`, which is redirected here; ADR 076, ADR 111, design decisions 130, 137, 146 and 216) is the learning progress, all of the screen: the kana table of the shown track, the words in kana, the statistics, then the words by row; no section switch, no URL hash.
- It reads `learnView` of the learn store (the fold of the log: `LearnView.mastered` and `LogStats`, P7), shapes the data in `lib/` (pure functions with tests) and draws it in `ui/`.

### The page

- `ui/progress-page.tsx` draws the `h1` with the track switch on its right, then the status of the learn store.
- The switch is the page's local state (`useState`, never written back): it decides the track of the table, of the words in kana, of the answer-time chart and of the words by row. It starts at the track of a waiting `wordListRequest`, else at the one `model/memory.ts` remembers, else at `settings.learn.track`. That module is plain state of the tab, never stored: the chosen track, given while the learning track is the one it was chosen beside, and the rows of the two lists of words that the learner folded or unfolded.
- Once the store is ready: the table (`KanaTable` of `widgets/kana-table`; its styles ship with the route chunk, while the cell and its four states stay in the initial stylesheet because the home draws them too), the entry to the placement test (`ui/test-entry.tsx`: `requestPlacement` and `navigate('/')`), then, from the first answer on, the words in kana and the statistics.
- Loading shows `loading…`, an error the message with `retry` (`retryLearn`); with no answer and no started session the table stays (every kana locked) and one `EmptyState` with an action to `/` stands under it instead of the blocks.
- Only the page reads the clock (`defaultClock`); the section gets `today` as a prop.

### The statistics

- `ui/learning-section.tsx` is a grid of four equal columns, two below 640 px.
- `streak and activity`: column 1 is the current streak in the large mono face, the best streak (`streaks` of `entities/learn`, from the keys of `LogStats.days`) and the active days of the last 30 (`activeDaysIn`, a fixed window), columns 2–4 the activity map.
- Then four `Stat`s: mastered kana of both tracks, kana sessions started and finished.
- Then `answer time` across the page for the shown track (its caption starts with the track's name; a track without recall answers shows `no {track} answers yet` instead of the chart and the period switch). The period `Segmented` is 7 / 30 days or all, 30 by default.
- `lib/answer-time.ts` holds:
  - `dayBars` (one bar per day from the exact times of `DayLog.recall` through `quartilesOf`: the ⌈n/4⌉-th and ⌈3n/4⌉-th shortest time and the exact median; one bar per Monday-to-Sunday week above 45 days on the axis; no day is dropped);
  - `msAxis` (covers the bars, and never goes above `ANSWER_TIME_CAP_MS`, so a bar at the cap touches the top: design decision 204).
- A period without answers shows a notice with `show all time`.

### The words in kana

- `ui/word-set.tsx` (P13 PR 12, design decisions 238–240) is a chunk of its own: it reads `@nekotype/model` and the chunk of the set. `loadWordSetData` loads the set and the word indexes of both tracks together, so that the switch of the track waits for nothing. The page draws the statistics and the words by row once that has settled; after a failure it leaves the section out.
- `lib/word-states.ts` (`wordStates`) places the words of a track by the fold's live state (`liveModelState`) and the clock: being learned, learned, mastered, and the two parts of those not started.
- The ticks of a word being learned are `CheckTicks` of `shared/ui`, a `note` of its tile in `WordTiles`. `ui/dim-words.tsx` is shared with the words by row.

### The chart

- `ui/stats-chart.tsx` draws `ranges` (a bar from the first to the third quartile of a day or a week with a tick at its median) at the container's real width.
- Axes: `axisOf` in `lib/trend.ts` picks the smallest step of a list for which the snapped domain has at most four intervals, so every axis ends on a tick; `timeAxis` follows the period.
- Hover picks the nearest bar; ← → `Home` `End` `Esc` walk them; the tooltip lines are built only for the bar under the cursor, and the tooltip is the chart's `aria-describedby`.

### The activity map

- `ui/activity-map.tsx` draws a column per Monday-first week and a button per day up to today.
- The map measures its own width (`ResizeObserver`) and `fitMap` in `lib/activity.ts` gives the frame: as many weeks as fit at 16 px, at most 26, cells growing to 28 px (not rounded, so the last column reaches the edge); without a width it draws 12 weeks.
- `activityDays` gives every day with an answer its tasks (`LogStats.dayTasks`), marks it active and the days of the current streak (while it ends today or yesterday: the cells with a dot, `is-run`); `levelOf` gives the fill step 0–5 at 1 / 10 / 25 / 50 / 100 tasks (an active day without one is 1).
- One Tab stop (today until a cell is chosen) with the arrows by day and week, `Home` / `End`; focus or hover shows the tooltip (the date, the tasks, `current streak`, `today`).
- The first column is named after its month unless another month name stands within 3 columns of it.

### Styles and shared parts

- `ui/period-switch.tsx` (`PeriodSwitch`) and `ui/track-switch.tsx` (`TrackSwitch`, labelled `track shown`); `lib/days.ts` holds `DAY_MS`, `HALF_DAY_MS`, `MIN_DAYS_ALL`, `mondayOf` and the `Period` type.
- The screen's styles (`.nk-rc*`, `.nk-am*`) are in the lazy `ui/stats.css`, not in the initial stylesheet.
- `Stat`, `Cat` and `EmptyState` are in `shared/ui` and out of its barrel, so they stay in the lazy chunk.

### The words by row

- `ui/word-list.tsx` with `word-list.css` (P12 PR 5, design decision 202) is a chunk of its own that the page imports dynamically, because it reads `@nekotype/model` through `entities/prompt` and no route chunk may.
- `lib/word-rows.ts` (`wordRows(index, stats)`) gives the rows in the order of `chartRows`, each with its readable words, the words that wait for a rule only and the rest, the rows that start unfolded and whether every word can be read. A row is named by `rowLabel` of `entities/learn`, as in the kana table, the home and the session.
- The folding is read from and written to `model/memory.ts`. The page takes a waiting `wordListRequest` as its first track and has the list focus its heading once.

### The tests

- `lib/*.test.ts` cover the pure functions.
- `ui/*.test.tsx` are per widget and page (`progress-page`, `progress-page-error`, `learning-section`, `learning-section-data`, `stats-chart`, `activity-map`, `word-set`, `word-list`).
- `e2e/progress.spec.ts` seeds a log and checks the map on a phone and on a desktop, and the table: a cell opens the details by mouse, `Enter` and `Space`, `Esc` and `✕` give the focus back, and the strokes are drawn. The streak, the totals, the chart and the track switch are in the unit tests (`learning-section-data.test.tsx`).

## The kana details (`features/kana-details`)

- The dialog of design decision 147 (P8, ADR 111), a feature slice because `pages/learn` and `pages/progress` both open it and pages do not import each other.
- `index.ts` exports `KanaDetailsHost`, `openKanaDetails(key)`, `closeKanaDetails`, `openKanaKey` (a signal) and `prefetchKanaDetails`. The host takes `onOpenWord`, which `App.tsx` composes with the word card.
- `model/open.ts`: the open key as a signal. `openKanaDetails` does nothing while `immersive` is on, so a session never opens it.
- `ui/kana-details-host.tsx` (in the initial chunk, rendered once by `App.tsx`): loads `ui/kana-details-dialog.tsx` and the dictionary part `details` through `lib/loader.ts` when the first key opens (they are also prefetched on idle) and draws nothing until then. Once loaded the dialog stays mounted and only opens and closes (`open={key !== null}`), so a close by `✕` or the backdrop returns the focus to the opener like `Esc` does.
- `ui/kana-details-dialog.tsx` (lazy): the shared `Dialog` (its title takes nodes: the kana in `jp-test-sm` and its romaji) with a `dl` of the rows from `lib/lines.ts` (`detailsRows(KanaView, now)`: state, memory with its 2 px stroke, recall, mixups, recognition, by ear). It reads `learnView.kana`, so a locked kana has no details.
- Over the rows is the stroke order (`ui/kana-strokes.tsx`, one for each kana by `key`): when the dialog opens it asks `loadStrokes(track)` of `entities/prompt` (a dynamic import of the track's stroke chunk) and draws a glyph for each character; until then, and after a failure, the place is empty, and the next opening asks again.
- Right of the stroke order, `StrokeOrder aside` holds the mnemonic (`mnemonicOf`, `shared/ui/mnemonic.tsx`) once its part is in; `lib/loader.ts` and the session loader ask for the part (`requestMnemonics`) and wait for neither.
- In a session the `introduction` view and `TaskError` carry the text (P11 PR 6).
- `ui/kana-words.tsx` (P12 PR 4, design decision 195): the words with the kana, under the rows. It asks `loadWordIndex(track)` when the dialog opens; `wordsWithKana(index, stats, key)` of `lib/words.ts` takes the first `WORDS_DETAILS` = 5 readable words of `byKana` with the statistics of `logStats()`, and the view tells the component when they have changed. The tiles are `shared/ui/word-tiles.tsx`, each made by `wordTile` of `entities/prompt` under its `MeaningsNote`, as in every list of words.
- `ui/kana-listen.tsx`: `listen`, handed to `StrokeOrder` through `KanaStrokes`. When the dialog opens it calls `loadSounds(learnVoice.peek())` and `load([key])`; it is enabled once `has(key)`, a press calls `openAudio()` and then `play(key, () => true)`, and closing the dialog stops the sound.
- `check-budget.mjs` fails when the dialog's chunk (`DETAILS_ENTRY`) is missing from the manifest, in the initial chunk or a static import of a route chunk.

### The strokes

- `shared/ui/strokes.tsx` (design decisions 169, 174) holds `Strokes` (also the origin kanji of a transfer, P9 PR 19), `StrokeOrder`, `PEN`, the types `StrokeGlyph` and `StrokeChunk` and `readStrokeChunk`.
- The drawing is CSS: the component only sets each stroke's delay and duration from its length (`getTotalLength`), with no timer. A `run` above 0 (`draw`) adds `is-asked`, which the stylesheet's reduced-motion rule leaves animated (design decision 188).
- Its styles are `shared/ui/strokes.css`, which is in no first load: the user of the component links its address through `shared/ui/stylesheet.ts` (ADR 121); the dialog's loader waits for it (`loadDialogStyles`).

## The word card (`features/word-card`)

- The card of a word (P12 PR 4, design decisions 193, 194, 215), built as the kana details are.
- `index.ts` exports `WordCardHost`, `openWordCard({ track, id })`, `closeWordCard`, `wordCard` (a signal) and `prefetchWordCard`.
- `model/open.ts`: the open word as a signal, a new object for each opening. `openWordCard` does nothing while `immersive` is on.
- `ui/word-card-host.tsx` (in the initial chunk, rendered once by `App.tsx`): loads the dialog with the dictionary part `details` and the word from the index of its track (`lib/loader.ts`). Each opening is a new card by `key`, so its reading starts hidden; a closed card stays mounted until the next one, so closing gives the focus back.
- `ui/word-card-dialog.tsx` (lazy): the shared `Dialog` with the word as its title; the meaning (`shownMeaning`, with `англ.` after an English one whose translation did not load), and above it the reading (`wordReading`) behind a button; the kana as `KanaCellButton`s with their state from `learnView`; the rules. A word of the set has its hint, its other spelling and its state too: `lib/word-state-lines.ts` reads the live model state (`liveModelState`, with `learnView` for the subscription).
- `ui/use-report.ts` loads the report dialog of `entities/prompt` at the first press, and it is drawn beside the card's dialog, not in it.
- **One dialog at a time.** `App.tsx` gives each host the function that closes its dialog and opens the other. The shared `Dialog` closes in a layout effect and opens in an effect, so the first has given the focus back to its opener before the second takes note of it. Two effects of `App.tsx` drop the pending request of one when the other is asked for, since a dialog that is loading does not block the page.
- `check-budget.mjs` keeps the dialog's chunk (`WORD_CARD_ENTRY`) lazy, as it does `DETAILS_ENTRY`.
- Shared by the lists of words and the card: `shared/ui/word-tiles.tsx` (`WordTiles`, the word in a list, design decision 192), `kana-cell-button.tsx` (`KanaCellButton`, also the home's and the summary's) and `opener.ts` (`focusThen`: Safari does not focus a button on a click).

## The report dialog

- `ui/report-dialog.tsx` of `entities/prompt` (design decisions 114–117, 127, 167, ADR 092, P9 PR 9) is built apart from the session, so the word card shares it. A session opens it from a word's last screen and from the translation of a sentence. It takes the item (`ReportItem`: `id` and `text`, with the `meaning` and `set` of a word or the `translation` of a sentence, which also has a title of its own), `contentVersion` and `onClose`. The caller gives it a new `key` for every opening and gives the keyboard back to its field in `onClose`.
- Its `api/reports.ts` sends `POST /api/reports`; its `lib/turnstile.ts` adds Cloudflare's script on the first opening and chooses the site key by host.
- `ui/session-report.tsx` of `pages/learn` holds the action (`ReportAction`, disabled offline) and `SessionReport`, which loads the dialog (`loadReportDialog`) and `contentVersion` on the first press, renders it outside the task (a click in it is no click on the session), keeps it mounted once closed and focuses the session's field in `onClose`.
- A load that fails shows a notice next to the action until the next press. A press whose load ends after the learner went on opens nothing. `use-session-input.ts` leaves every key alone while a dialog is open, the digits too.
- The dialog's strings are `session.report.*` of the part `session`, and its styles, with those of the radio group and the textarea, are `ui/report-dialog.css` of the slice; `loadReportDialog` loads both with the dialog.
- `shared/ui/radio-group.tsx` and `textarea.tsx` are imported from their own files.
- The `.nk-dialog` class on this dialog gives it what the shared `Dialog` lacks of the design's, in `ui/report-dialog.css`: the body alone scrolls (`nk-dialog__body`), a field is filled with `bg`, and a notice's action wraps under its text.

## The about screen (`pages/about`)

- `pages/about` (a lazy route; ADR 066) shows the sources of the shipped data (`ui/sources-section.tsx`: JMdict, the JLPT lists and their mapping, KanjiVG, Tatoeba), the voices of the sounds (`ui/voices-section.tsx`), the terms of Nekotype (`ui/terms-section.tsx`: code, name and cat, fonts) and, last, the credit of each sentence (`ui/sentence-credits.tsx`, design decision 254). All four are made of one row (`ui/row.tsx`): a name, what stands at its right, and a line under both.
- The list of credits is closed at first. Its button imports `entities/prompt` and calls `loadSentences()`, so the route has no lazy chunk until then. A button that goes away or turns off under the focus hands it on: `show the list` and `retry` to the section's heading, `previous` and `next` at an end to the range. The import is dynamic because the slice's chunk imports the model, which `check-budget.mjs` keeps out of a route's static imports.
- The stored data section (P14) is not rendered yet.

## The profile screen (`pages/profile`)

- `pages/profile` (a lazy route, `ui/profile-page.tsx`) is the person first (design decisions 189–191): the "you" block (`ui/parts.tsx` `YouBlock`: the cat mark, the name, what is under it, sign-out on the right), then the `Learning` section (the learning strictness as a `Segmented`, the sound as a `Switch`, the voice as a `Segmented`), then the account. Each row (`SettingRow`) has the name and what it does on the left and the control on the right, under the text below 640 px; its optional reserved line says why a control is disabled.
- A guest's page is in the route chunk and imports `entities/user` only: the block named `guest` with the sign-in buttons (none on a preview), then `Data` (reset progress, with a confirmation `Dialog` and a `Notice` of its outcome under the row).
- A signed-in user's page loads `ui/account-panel.tsx`, a chunk with the sync engine ([sync.md](sync.md)); it frames the learning section, so until it has loaded only the title shows and nothing moves when it arrives.
- A press on a voice plays か in it, the chosen one too (`onPress` of `Segmented`): `ui/use-voice-sample.ts` opens the audio inside the press and loads `ui/voice-sample.ts` by `import()`, a chunk that imports `loadSounds` statically. The profile itself imports neither: statically it would bring the model into its chunk, and by `import()` of `entities/prompt` the bundler merged the chunks of the home and of the report dialog. The last press wins, and leaving the page counts as one.

## Presentational components (`shared/ui`)

- `shared/ui` holds `KanaTask`, `KanaWord`, `KanaParts`, `Strokes` and `StrokeOrder`, `createTaskController`, `OptionCard`, `KanaChart` and the cell's state class (`kana-cell.ts`) as presentational components: data, states and strings come as props, and they import nothing from `entities` or `pages`. The input source (`shared/lib/input`) serves the learning session.

## SVG in components

- SVG attributes are written in kebab-case (`stroke-width`, `text-anchor`): Preact core writes JSX names as they are, and the browser ignores a camelCase one. `app/svg-attributes.test.ts` fails on a camelCase attribute.
