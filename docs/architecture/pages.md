# Pages and shared UI

Part of the [architecture description](README.md) of the current code. The learning screen and the dialogs have files of their own:

- [learn-home.md](learn-home.md): the home of `pages/learn`.
- [learn-session.md](learn-session.md): the core of a session, its mechanics, the placement test, the reading session, the chunks.
- [learn-session-screen.md](learn-session-screen.md): what a session and its summary draw.
- [dialogs.md](dialogs.md): the kana details, the word card and the report dialog.

## The progress screen (`pages/progress`)

- `pages/progress` (a lazy route at `/progress`, P8; before it `pages/stats` at `/stats`, which is redirected here; ADR 076, ADR 111, design decisions 130, 137, 146 and 216) is the learning progress, all of the screen: the kana table of the shown track, then the statistics, then the words by row; no section switch, no URL hash.
- It reads `learnView` of the learn store (the fold of the log: `LearnView.mastered` and `LogStats`, P7), shapes the data in `lib/` (pure functions with tests) and draws it in `ui/`.

### The page

- `ui/progress-page.tsx` draws the `h1` with the track switch on its right, then the status of the learn store.
- The switch is the page's local state (`useState`, never written back): it decides the track of the table, of the answer-time chart and of the words. It starts at the track of a waiting `wordListRequest`, else at the one `model/memory.ts` remembers, else at `settings.learn.track`. That module is plain state of the tab, never stored: the chosen track, given while the learning track is the one it was chosen beside, and the rows the learner folded or unfolded.
- Once the store is ready: the table (`KanaTable` of `widgets/kana-table`; its styles ship with the route chunk, while the cell and its four states stay in the initial stylesheet because the home draws them too), the entry to the placement test (`ui/test-entry.tsx`: `requestPlacement` and `navigate('/')`), then the statistics.
- Loading shows `loading…`, an error the message with `retry` (`retryLearn`); with no answer and no started session the table stays (every kana locked) and one `EmptyState` with an action to `/` stands under it instead of the blocks.
- Only the page reads the clock (`defaultClock`); the section gets `today` as a prop.

### The statistics

- `ui/learning-section.tsx` is a grid of four equal columns, two below 640 px.
- `streak and activity`: column 1 is the current streak in the large mono face, the best streak (`streaks` of `entities/learn`, from the keys of `LogStats.days`) and the active days of the last 30 (`activeDaysIn`, a fixed window), columns 2–4 the activity map.
- Then four `Stat`s: mastered kana of both tracks, sessions started, sessions finished.
- Then `answer time` across the page for the shown track (its caption starts with the track's name; a track without recall answers shows `no {track} answers yet` instead of the chart and the period switch). The period `Segmented` is 7 / 30 days or all, 30 by default.
- `lib/answer-time.ts` holds:
  - `dayBars` (one bar per day from the exact times of `DayLog.recall` through `quartilesOf`: the ⌈n/4⌉-th and ⌈3n/4⌉-th shortest time and the exact median; one bar per Monday-to-Sunday week above 45 days on the axis; no day is dropped);
  - `msAxis` (covers the bars, and never goes above `ANSWER_TIME_CAP_MS`, so a bar at the cap touches the top: design decision 204).
- A period without answers shows a notice with `show all time`.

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
- `ui/*.test.tsx` are per widget and page (`progress-page`, `progress-page-error`, `learning-section`, `learning-section-data`, `stats-chart`, `activity-map`).
- `e2e/progress.spec.ts` seeds a log and checks the map on a phone and on a desktop, the streak, totals and chart, and the table: a cell opens the details by mouse, `Enter` and `Space`, `Esc` and `✕` give the focus back, and the switch leaves the learning track alone.

## The about screen (`pages/about`)

- `pages/about` (a lazy route; ADR 066) shows the sources of the shipped data (`ui/sources-section.tsx`: JMdict and KanjiVG) and the terms of Nekotype (`ui/terms-section.tsx`: code, name and cat, fonts): no phrase authors, no lazy chunk beyond the route, because no phrase is shipped.
- The kana audio (P10) and stored data (P14) sections are not rendered yet.

## The profile screen (`pages/profile`)

- `pages/profile` (a lazy route, `ui/profile-page.tsx`) is the person first (design decisions 189–191): the "you" block (`ui/parts.tsx` `YouBlock`: the cat mark, the name, what is under it, sign-out on the right), then the `Learning` section (the learning strictness as a `Segmented`), then the account. Each row (`SettingRow`) has the name and what it does on the left and the control on the right, under the text below 640 px; its optional reserved line says why a control is disabled.
- A guest's page is in the route chunk and imports `entities/user` only: the block named `guest` with the sign-in buttons (none on a preview), then `Data` (reset progress, with a confirmation `Dialog` and a `Notice` of its outcome under the row).
- A signed-in user's page loads `ui/account-panel.tsx`, a chunk with the sync engine ([sync.md](sync.md)); it frames the learning section, so until it has loaded only the title shows and nothing moves when it arrives. `Select` is in `shared/ui` and out of its barrel; no screen uses it now.

## Presentational components (`shared/ui`)

- `shared/ui` holds `KanaTask`, `KanaWord`, `KanaParts`, `Strokes` and `StrokeOrder`, `createTaskController`, `OptionCard`, `KanaChart` and the cell's state class (`kana-cell.ts`) as presentational components: data, states and strings come as props, and they import nothing from `entities` or `pages`. The input source (`shared/lib/input`) serves the learning session.

## SVG in components

- SVG attributes are written in kebab-case (`stroke-width`, `text-anchor`): Preact core writes JSX names as they are, and the browser ignores a camelCase one. `app/svg-attributes.test.ts` fails on a camelCase attribute.
