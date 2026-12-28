Nekotype teaches hiragana and katakana from scratch, one kana at a time, and shows how fast and how reliably you recall each one. It is a learning app; frequent words that are usually written in kana are learned with their meanings. There is no kanji in the interface; the one exception is the origin kanji of a katakana, drawn from its strokes in a transfer (decision 169).

The product's symbol is a white fluffy cat with blue eyes, and the palette comes from her: the fur is the text, the eyes are the only accent, the night around her is the background.

## Principles

1. **The kana is the hero.** On any screen with kana, the largest and highest-contrast element is the kana of the task. During a learning task, the screen holds only what the task needs: navigation and the footer are not rendered (see "Learning session").
2. **One accent.** `eye` marks "where you are now": the caret, the romaji buffer, the counter, the selected item (segments, the track switch, the open page in the navigation), the current row of the path and the current task's tick, focus, the revealed romaji and the mastered-kana mark. It never fills an area larger than a switch knob. The due mark is not `eye`.
3. **Structure through spacing.** Blocks are separated by `space-12` or more, not by cards, borders or fills. A line appears only where groups would otherwise run together (table rows). Exceptions with a surface: fields and dialogs (`bg-raised`); the kana details are a dialog (decision 147); the task of a learning session lies on a card (decision 159).
4. **Nothing without a function.** Every element either shows a state or performs an action. There is no confetti, no colour-coded judgement of results, no praise for a correct answer, and a new kana is not celebrated: progress shows as state, not as words.

## Tone and copy

- The interface is in English and Russian. Every string, including `aria-label`, comes from i18n; components take strings through `labels`. Examples in this system come in pairs: `continue` / `продолжить`.
- Lower case in buttons, segments, navigation and metric labels — in both languages: `continue` / `продолжить`, `answer time` / `время ответа`. Screen titles take a capital: `Profile` / `Профиль`.
- Russian strings are 20–30% longer, so no width is ever fixed to fit text — only padding.
- Calm and short, no exclamation marks, no praise: `No answers yet` / `Ответов пока нет`, `the task started over: the tab was hidden` / `задание заново: вкладка была скрыта`. No emoji in the interface.
- Descriptions address the user politely (Russian «вы»); labels are impersonal.
- Numbers up to 10 000 are written without a separator (`1050 ms` / `1050 мс`): the subsets have no non-breaking spaces.
- Keys go through `Kbd`, in lower case: `enter`, `esc`, `1`–`4`.

## Colour

One theme — dark (`dark`). Every colour is a token; pages define no colours of their own, so themes can be added without changing the structure.

- Background: `bg` (page) → `bg-raised` (fields, dialogs, switch track) → `bg-hover` (hover). `scrim` sits under a modal dialog.
- Lines: `line` — decorative divider; `line-strong` — control boundary and learning kana (≥ 3:1).
- Text: `fur` (main, the kana of a learning task, a typed letter) → `fur-dim` (secondary, placeholders, loading) → `untyped` (the ghost hint of an introduction task — only ≥ 24px) → `fur-faint` (disabled and locked only).
- Error — `miss`, the underline under an error — `miss-dim`. `miss` means only an error or a blocked action. There is no green in the system.

States of a learning task (`KanaTask`):

| what | token |
| --- | --- |
| the kana of the task (introduction, recall) | `fur` |
| ghost hint letter not typed yet (introduction) | `untyped`; typed — `fur` |
| answer with an error, held 400ms | `miss` + `miss-dim` underline |
| current position, romaji buffer | `eye` caret and buffer |
| rejected key | caret flashes `miss` for `dur-reject`; the key stays after the buffer in `miss` until the next accepted key or Backspace, one a press (decisions 205, 209) |
| revealed romaji (the task's notice line; after `Esc` a kana with a mnemonic shows its mnemonic there, decision 210) | `eye` |
| a tick of the session line (decision 149) | done `fur-dim`, current `eye`, the rest `line-strong`, answered with an error `miss` |

Kana table states (`KanaChart`):

| state | marker | contrast |
| --- | --- | --- |
| locked | no border, no fill, `fur-faint` kana | 2.78:1 — disabled, exempt |
| learning | `line-strong` border | kana 13.82:1, border 3.31:1 |
| learned | `heat-fur-3` fill | kana `fur` 5.28:1 |
| mastered | `heat-fur-4` fill + 2px `eye` mark under the cell | kana `on-fur` 6.10:1, mark 9.47:1 |

Over learned or mastered a kana can carry the **review due** mark — a folded corner in the cell's ink (5.28:1 on learned, 6.10:1 on mastered). It is a mark, not a fifth state: learning and locked kana never carry it.

- The chart (`/progress` only): day bars `heat-fur-3`, the median tick `chart-median`, grid `chart-grid`, cursor `chart-cursor`. One y scale.
- Heat scale (`/progress` only, decision 108): `heat-fur-1…5` — the tasks of a day in the activity map (decision 217). A value is never colour alone: an empty cell is an outline, and the number is in the tooltip and the `aria-label`.
- Hover lightens one step (`fur` → `fur-bright`, `eye` → `eye-bright`, transparent → `bg-hover`). Text on a `fur` fill is `on-fur`. Focus is a solid `stroke-mark` outline in `focus` with a 2px offset.

## Typography

Three families, set up as tokens — a font changes in one place (`type.families`). Font files live in `fonts/` (the production subsets, ADR 032, 034) and are connected through `type.fonts`; no font CDN.

| family | weights | subset | size |
| --- | --- | --- | --- |
| `jp` — Noto Sans JP | 400 | every kana of the table, every glyph of the words and phrases, plus `ーっッゃゅょャュョァィゥェォ、。・？！０–９`; no kanji | 20.93 KB |
| `mono` — JetBrains Mono | 400, 500 | U+0020–007E, Cyrillic А–я, Ёё, `← → ✕` | 10.66 + 10.69 KB |
| `ui` — Golos Text | 400, 500 | the same Latin and Cyrillic, plus `ū ō é ← → · … — – « » × №` | 9.38 + 9.55 KB |

61.05 KB of fonts in total; every file ≤ 45 KB; the whole first load ≤ 160 KB. Noto is the fallback in `ui` and `mono`, so kana inside interface text is drawn with it.

**Glyphs to add to the subsets** at implementation (decisions.md, "Glyphs to add to subsets"): `·` and `⌘` in Mono, `−` (U+2212), non-breaking spaces U+00A0 and U+202F. Until then they fall back to the system font; the system uses them as they are.

**Other glyphs outside the subsets** — `↑ ↓ ✓ ≤ ≥ ± Δ`, `！ ？`, curly quotes `“ ” ‘ ’`: avoid them in interface strings. Any new glyph is named in decisions.md (which glyph, which font, why).

Styles:
- Learning task: `jp-solo` 72/96; below 640px `jp-solo-sm` 48/72 (a kana prompt of a choice on a 56px line, decision 161). A word: up to 4 kana `jp-solo`, up to 7 `jp-solo-sm`, longer `jp-test-sm`; the run `jp-test-sm`, below 640px 22px (decisions 163, 173).
- Kana in the interface: `jp-test-sm` 32/48 (a recognition option, the title of the kana details), `jp-cell` 22/28 (one kana in a table cell), `jp-cell-sm` 18/24 (two-character kana in a 44px cell: きゃ, ティ), `jp-body` 16/28 (lists, mixups, the path's kana, words).
- Numbers and prompts: `mono-hero` 72 (the romaji prompt of recognition, the current streak on `/progress`; `mono-hero-sm` 56 on a narrow screen) — one per screen; `mono-stat` 32 — the `Stat` numbers of `/progress` and the forecast change of the summary; `mono-counter` 24 — the ghost hint.
- Romaji: `mono-romaji` 16 (buffer, revealed romaji, numbers inside labels), `mono-small` 12 (keys, axes, the session line `7 of 30`, the path's counts `31/46`).
- Interface: `ui-title` 24 → `ui-heading` 17 → `ui-body` 15 → `ui-label` 14 → `ui-caption` 12. Weights 400 and 500 only.

## Grid, spacing, shapes

- 4px step: `space-1` … `space-24`. Between the blocks of a screen — `space-12` (`space-8` below 640px).
- Centred column: content up to `layout-max` (1120); a learning task up to 640px. Page padding `space-8`, `space-4` on a narrow screen.
- Narrow screen — below `bp-narrow` (640px): `*-sm` styles, a setting's control under its text, navigation in two rows, the home and the kana table in one column.
- Touch targets under `pointer: coarse` — at least `touch-min` (44px).
- Radii: `radius-xs` (2) — caret, indicators, cells; `radius-sm` (4) — buttons, fields, tooltip; `radius-md` (6) — dialogs. Never more than 6px.
- Lines: `stroke-hair` (1px) — dividers and borders; `stroke-mark` (2px) — caret, selection indicator, mastered-kana mark, the ticks of the path and of the session line, the memory stroke of the kana details, focus. The caret and the selection mark are one and the same shape: this is the system's signature.
- No shadows. Layers differ by background lightness, the tooltip by inverted colour.
- New sizes, colours and durations exist only as tokens: the code generates classes from tokens alone.

## Motion

Micro-animations only, no springs or bounces. Only `transform` and `opacity` animate; a colour on the hot path changes instantly. The one exception is the drawing of strokes (`stroke-dashoffset` and the stroke's colour), outside the hot path: in the kana details and an introduction (decision 177).

| what | duration | curve |
| --- | --- | --- |
| caret to the next letter (introduction) | `dur-caret` 90ms | `ease-out` |
| caret after a relayout (resize, fonts) | none — it snaps | — |
| rejected key: caret flash | `dur-reject` 120ms | `ease-in` |
| hover, focus, tooltip, `click to focus` | `dur-hover` 120ms | `ease-out` (leaving — `ease-in`) |
| a task dims when the window loses focus | `dur-fade` 200ms | `ease-out` |
| dialog | `dur-reveal` 240ms | `ease-out`, 4px rise |
| the next task's card slides in (decision 159) | `dur-reveal` 240ms | `ease-out`, from 24px right |
| strokes draw (decisions 169, 174) | the stroke's length / 0.16 units per ms, at least 260ms; 140ms between strokes | linear |

The 400ms hold after an answer in a learning task is not motion: colours switch instantly and stay. Loading text does not pulse. Under `prefers-reduced-motion: reduce` there is no animation: durations are 0, the reject flash holds for 120ms without a transition. One exception: `draw` in the kana details draws the strokes when pressed, since the learner asked for it and the drawing is what it teaches; the dialog still opens with every stroke in place (decision 188). The caret does not blink. `/` has no animations, charts or new illustrations: it is in the initial JS chunk.

## Progress (`/progress`, lazy route)

`/stats` leads here (decision 146). Levels: the screen title (`ui-title`), block titles (`ui-heading`), captions (`ui-caption`, `fur-dim`). Blocks are `space-12` apart (`space-8` below 640px); a block's title, caption, controls and content are `space-4` apart. No lines, no cards.

The title `Progress` / `Прогресс` with one track switch on its right (`track shown` / `показать дорожку`). It only shows a track: the learning track of `/` never changes from here. Under it, top to bottom (decisions 216, 239): the table with the test entry, the words in kana, the statistics (or the empty state), the words by row. The page remembers its track and the rows folded or unfolded while the tab lives, never stored; a request for the words gives their heading the focus.

1. **The kana table** of the shown track — `KanaChart`. On a desktop its blocks (basic · voiced · combinations · extended) stand side by side across `layout-max`, with the legend under them; below 640px they stack (decision 93). The tooltip stays; activating an introduced kana opens the kana details (below).
   **The test** (decision 180), under the table of the shown track: while it has a kana not introduced, `Know more than the chart shows? A row-by-row test marks the kana you know.` / `Знаете больше, чем показывает таблица? Тест по рядам отметит знакомые каны.` (`ui-body`, `fur-dim`) with `take the test` / `пройти тест` (`secondary`, `sm`); after a test that stopped early, `The last test stopped at the h row. The rows from m on were not checked.` / `Прошлый тест остановился на ряду h. Ряды начиная с m не проверены.` with `continue the test from the m row` / `продолжить тест с ряда m` (`secondary`, `sm`) and `take the test` (`text`, `sm`). Nothing once every kana of the track is introduced. Both lead to `/`, where the test starts.
2. **`words in kana` / `слова каной`** (decisions 238–240), the words of the set of the shown track. A line under the heading: `Frequent words that are usually written in kana. Words with kanji are not here.` / `Частые слова, которые обычно пишут каной. Слов с кандзи здесь нет.` (`ui-body`, `fur-dim`). The number as a `Stat`, `learned · hiragana` over `96` `of 213` / `выучено · хирагана`, `из 213`; beside it, dim, both tracks: `130 of 372 in all` / `всего 130 из 372`. Under it the words by state as unfolding rows, as `words by row` has them: `being learned` / `изучаются` (unfolded from the start, the nearest to learned first), `learned` / `выучены` (`12 mastered` / `освоено 12` in the row; inside, the mastered ones under `mastered` / `освоены`), `not started` / `ещё не начаты` (the readable ones as tiles, then `need more kana` as a line of words). An empty row is left out. The folds are kept while the tab lives.
   **The checks** (240): a word being learned has four ticks under its meaning, 12 × 3px with 3px between, `fur` for a right check, `line-strong` for the rest; a screen reader hears `2 of 4` / `2 из 4`. A word said to be known has `one more check` / `ещё одна проверка` instead, a learned word that is due `check due` / `пора проверить`.
   The section is left out when its words cannot be loaded, and before the first answer.
3. **The statistics on a fixed grid** (decision 137): four equal columns across `layout-max` (two below 640px), `space-12` apart. Every block takes whole columns, so its width comes from the screen, never from the data.
   - **`streak and activity` / `серия и активность`**, caption `fill: tasks of the day · dot: a day of the current streak` / `заливка: задания за день · точка: день текущей серии` (decision 217: a word, a run and a row of the test are one task each). Column 1 is the streak: `current streak` / `текущая серия` (`ui-caption`), the number in `mono-hero` (`mono-hero-sm` below 640px), `days in a row` / `дней подряд` (`ui-label`, `fur-dim`), then two `ui-label` lines with the numbers in `mono-romaji` `fur`: `best: 15 days` / `лучшая: 15 дней` and `active days in the last 30: 21` / `активных дней за последние 30: 21` (a fixed window). Columns 2–4 hold the `ActivityMap`, which fills them: up to 26 weeks, cells up to 28px; the days of the current streak carry a dot. Below 640px the streak is one row and the map takes the full width under it.
   - **The totals:** four `Stat`s, one per column (two by two below 640px) — `mastered · hiragana` `7` `of 104`, `mastered · katakana` `0` `of 125`, `kana sessions started` / `сессий каны начато` `41`, `kana sessions finished` / `сессий каны закончено` `36` (decision 243). Both tracks always.
   - **`answer time` / `время ответа`** across all four columns, for the shown track (`ResultChart`: one bar per day, `lower is better`); the caption starts with the track's name. Its one control is the period (`7 days` · `30 days` · `all` / `7 дней` · `30 дней` · `всё`; 30 by default). A track without answers: `no katakana answers yet` / `ответов по катакане пока нет`. A period without answers: `no answers in this period` / `за этот период ответов нет` with `show all time` / `показать всё время`.

**Before the first answer** (decision 130): the table with every kana locked (the first vowel opens next), and under it one `EmptyState` (`sleep`) — `No answers yet` / `Ответов пока нет`, `Finish a learning session: the streak, the activity and the answer times will appear here.` / `Закончите сессию обучения: здесь появятся серия, активность и время ответа.`, one action `to learning` / `к обучению` (`primary`, to `/`). While the data loads, the place under the title holds `loading…` / `загрузка…`; on failure the error with `retry`.

Keyboard: `Tab` goes through the track switch, the table (one stop, arrows inside, `Enter` or `Space` opens the details), the activity map (one stop, arrows inside), the period and the chart (one stop: ← → `Home` `End` between bars, `Esc`). No global keys.

### Kana details

A `Dialog` (decision 147), a lazy chunk, opened from a table cell on `/progress`, a kana of "since the last session" on `/` and a kana of the session summary; never during a session. The title is the kana (`jp-test-sm`) and its romaji (`mono-romaji`, `fur-dim`); a screen reader announces both. `Esc` and `✕` close it and give the focus back to the opener. The rows — a `ui-caption` caption on the left, the value in `ui-body` on the right:

| row | value |
| --- | --- |
| `state` / `состояние` | `learned · next review: 9 Nov` / `выучена · повторение: 9 нояб.`, `review due` / `пора повторить`; learning alone |
| `memory` / `память` | `holds about 12 days · mastered from 21 days` / `держится около 12 дней · освоена — от 21 дня`; under a day `holds less than a day` / `держится меньше дня`; under it a 2px stroke (`line-strong`, filled `fur-dim`) that is full at 21 days, `fur` once mastered. It is the model's stability |
| `recall` / `вспоминание` | `median 1720 ms · accuracy 70% over the last 10 answers` / `медиана 1720 мс · точность 70% за последние 10 ответов`, the window named always (decision 219): `over the last 6 answers`, `over 1 answer` / `за 1 ответ`; or `no recall answers yet` |
| `mixed up with` / `путали с` | `め ×4, ね ×2`, most first; or `none yet` / `пока нет` |
| `recognition` / `узнавание` | `78% · 14 of 18, all time` / `78% · 14 из 18 за всё время` (219); or `no answers yet` / `ответов пока нет` |

Over the rows, what is about the kana itself: on the left the stroke order (`StrokeOrder`, decision 174) — each glyph in a 112px box (88px below 640px), the strokes numbered at their start, drawn one after another when the dialog opens at one pen speed, the current stroke `eye`; `draw` / `как писать` (`secondary`, `sm`, the `play` icon) draws them again, under reduced motion too (decision 188); while the stroke chunk loads or after a failure the place keeps its size. Right of it the mnemonic (decision 186): `how to remember` / `как запомнить` (`ui-caption`), the text (`Mnemonic`), and `draw` under them, so the column is as high as the box; while the `mnemonics` part has not loaded, no column. `listen` / `послушать` (P10) will stand beside `draw` — see "Later phases".

## Profile (`/profile`, lazy route)

`/settings` leads here (decision 189). The person first, then learning, the account at the bottom (decisions 189–191); stats stay on `/progress`. Title `Profile` / `Профиль`, then one column up to 640px, its blocks `space-12` apart (`space-8` below 640px).

1. **You** (decisions 123, 190). The cat mark (48px; no avatar image) and beside it the name line (`ui-heading`): the display name; without one, the email (it wraps, it is never cut); without both, `account` / `аккаунт`. Under the name one line that wraps by words: `via GitHub · ` / `через GitHub · ` or `via Google · ` (`ui-label`, `fur-dim`) and the sync status in a `Notice` — `synced`, `pending`, `offline`, `session expired` with the `sign in again` button (in the line; under it below 640px), blocked in `miss`. On the right of the block `sign out` (`secondary`; under the block below 640px): a `Dialog` only with unsent data (`Some progress has not been sent yet. If you sign out now, it will be lost.`, decision 133). It needs the server: offline it is disabled and has no reason line of its own, the status beside it says `offline`; with an expired session it works (the dialog about unsent data as usual).
   **A guest** (decision 191): the same block — the cat mark, `guest` / `гость`, under it `progress lives in this browser only` / `прогресс хранится только в этом браузере` (`ui-label`, `fur-dim`), then `Sign in to sync your progress across devices.` / `Войдите, чтобы прогресс был на всех устройствах.` (`ui-body`, `fur-dim`) and `sign in with Google` / `войти через Google`, `sign in with GitHub` / `войти через GitHub` (`secondary`). A preview host offers no sign-in: neither these buttons nor the navigation's `sign in` (decision 65).
2. **Learning** / **Обучение.** Rows: label and consequence-description on the left, the control on the right (below 640px: the control under the text). `learning strictness` / `строгость в обучении` (`Segmented` relaxed / strict IME), its hint naming what the modes differ in and what an IME is (decision 222): `Relaxed also accepts «o» for を, a single «n» for ん and «ji», «zu» for ぢ, づ. Strict IME takes only what a Japanese input method (IME) turns into kana.` / `Мягкая также принимает «o» для を, одну «n» для ん и «ji», «zu» для ぢ, づ. Строгая IME принимает только то, что превращает в кану японский метод ввода (IME).` Answer time has no setting: the line between good and hard answers follows the learner's pace on each device (ADR 115). From P10 a second row, `kana sound` / `звук каны` (`Switch`): `The kana is heard after each task and in listening tasks.` / `Кана звучит после каждого задания и в заданиях на слух.` It is not rendered before P10 (decisions 72, 151, 156).
3. **At the bottom**, a signed-in user's **Account** / **Аккаунт**: one row, `delete account` / `удалить аккаунт` — `Your account and learning progress will be deleted on every device.` / `Аккаунт и прогресс обучения будут удалены на всех устройствах.` — with the `danger` button `delete` / `удалить` → `Dialog`, disabled until the word is typed. It needs the server: offline it is disabled with `Needs a connection.` / `Нужна сеть.`, with an expired session with `Sign in again to delete the account.` / `Войдите снова, чтобы удалить аккаунт.` — a `ui-caption` `fur-dim` line under the description whose place is reserved (decisions 121, 190). While the account is being deleted the dialog's field and both actions are disabled, the button reads `deleting…` / `удаление…` and the dialog cannot be closed; a failure shows in the dialog's reserved `Notice` line in `miss`.
   A guest's **Data** / **Данные**: `reset progress` (`danger` → `Dialog`), the hint `Erases learning progress stored in this browser.` / `Стирает прогресс обучения в этом браузере.`; the dialog `Learning progress in this browser will be erased. This cannot be undone.` / `Прогресс обучения в этом браузере будет стёрт. Это нельзя отменить.` After it a reserved `Notice` under the row says `progress is reset` / `прогресс сброшен`, or in `miss` `failed to reset. try again.` / `не удалось сбросить. попробуйте ещё раз.`, until the next navigation (decision 222). A signed-in user's `reset learning` on every device stays deferred to v1.1 (decision 91, spec decision A45).

While the session is expired the navigation shows `sign in again` / `войти снова` on every screen and leads here (decision 120).

## About (`/about`, lazy route)

Reached only from the `Footer` link `about` / `о проекте`. Title `About` / `О проекте`, then three sections (decisions 132, 175, 254):

**Sources** / **Источники**: `JMdict` — CC BY-SA 4.0, under it `Electronic Dictionary Research and Development Group (EDRDG) · words and their meanings` / `· слова и их значения`; `JLPT N5 and N4 word lists` / `Списки слов JLPT N5 и N4` — `CC BY, version not stated` / `CC BY, версия не указана` (plain text, no link), under it `Jonathan Waller · the words to learn` / `· слова для изучения`; `yomitan-jlpt-vocab` — CC BY-SA 4.0, under it `stephenmk · the dictionary entry of each word in the lists` / `· статья словаря для каждого слова из списков` (decision 243); `KanjiVG` — CC BY-SA 3.0, under it `Ulrich Apel · stroke order and origin kanji` / `· порядок черт и иероглифы-предки`; `Tatoeba` — CC BY 2.0 FR, under it `the authors in the list below · we added the spaces between words; a translation without a name is ours` / `авторы — в списке ниже · пробелы между словами добавили мы; перевод без имени — наш` (decision 254). Each row comes with the first screen that shows its data.

**Nekotype**, rows separated by `line`: `code` / `код` — AGPL-3.0-only, under it `Copyright (C) 2026 amp-r3 · source code: github.com/amp-r3/nekotype` (the link is the offer of the source, AGPL section 13); `name, logos and cat` / `название, логотипы и кошка` — `all rights reserved` / `все права защищены` (plain text, `fur-dim`); `fonts` / `шрифты` — OFL-1.1, under it Golos Text, JetBrains Mono, Noto Sans JP. A row: the name (`ui-label`) on the left, the licence as a link to its text on the right, the holder under both (`ui-caption`, `fur-dim`).

**Sentences and their authors** / **Предложения и их авторы** (decision 254), the last section: `show the list` / `показать список` (`secondary`, `sm`) loads and opens it; `loading…` and the error with `retry` stand in its place alone. Then, over the list, `51–75 of 120` / `51–75 из 120` (`ui-label`, `fur-dim`) with `previous` / `предыдущие` and `next` / `следующие` (`secondary`, `sm`; disabled at the ends): the pager stays under the pointer while the page of 25 changes below it. An entry is a row as above: the sentence (`jp-body`), its number in Tatoeba as a link on the right (`mono-small`), under both `author tommy_san` / `автор tommy_san` and, where a translation is Tatoeba's, `English CK` / `английский CK`, `Russian marafon` / `русский marafon` (`ui-caption`, the name `fur`).

Reserved, not rendered: *Kana audio* / *Звук каны* — P10 (the recordings, their author and licence); *Data on this device* / *Данные на устройстве* — P14 (what is stored in the browser and, after sign-in, on the server; how to erase it).

The list of sentences is the only lazy content chunk of the page. No cat, no primary button, no global keys. Keyboard: `Tab` goes through the licence links, the source code link, the list of sentences and the footer.

## Loading and errors

Loading and errors (ADR 046, 057). The session summary and the kana details are lazy chunks; `/progress`, `/profile` and `/about` are lazy routes. While a chunk loads, its place shows `loading…` / `загрузка…`; on failure `failed to load. check the connection and try again.` / `не удалось загрузить. проверьте соединение.` with a `retry` button. The primary button (`continue`) and `Enter` work in both states; a screen without a primary button (`/about`) keeps its title.

## Learning home (`/`)

`/` answers "what now" (decisions 140, 153). On a desktop two bands over `layout-max`: on top the action (left half) and "since the last session" (right half), under them the path with the forecast across the whole width. The home takes the window between the navigation and the footer and stands at two fifths of the free height, so the free space falls above and below it, not under it alone. Below 640px one column: the action, the path, since the last session. No kana table here: it is on `/progress`.

1. **At the top:** the track switch — `Segmented`: `hiragana` / `хирагана`, `katakana` / `катакана`; the choice is saved and the reason, the path and the forecast follow it. On the right `streak: 6 days` / `серия: 6 дней` (the number in `mono-romaji`, `fur`); hidden until the first answer, after that a zero shows as it is. The streak is shared by both tracks. Russian forms: `1 день`, `3 дня`, `6 дней`, `0 дней`.
2. **The action.** The reason — what the session does first — in `ui-title`: `5 kana are due for review` / `5 кан ждут повторения`; `practise 1 weak kana: ぬ` / `потренировать 1 слабую кану: ぬ`; `finish learning 2 kana` / `доучить 2 каны`; `next: the m row` / `дальше: ряд m`, and when the session's outline introduces a kana of a row after it, `next: the m row and the rows after` / `дальше: ряд m и следующие` (`the vowels and the rows after` / `гласные и следующие ряды`; decision 213); `next: the vowels, katakana` / `дальше: гласные, катакана`. Under it `continue` / `продолжить` (`primary`, `lg`, `Kbd enter`; disabled until the progress has loaded) and the outline of the session, `about 30 tasks: 6 reviews, 2 new kana, 5 words to read` / `около 30 заданий: 6 повторений, 2 новые каны, 5 слов на чтение` (`ui-label`, numbers `fur`; `about`, since `≈` is not in the subsets). **The words** (decision 235) are the second action, a row of its own under the outline: `learn words` / `учить слова` (`secondary`, `lg`) and beside it what one word session holds, `8 to review, 3 new` / `8 повторить, 3 новых` (`ui-label`, numbers `fur`; a part at 0 is left out). With the words done for today a dim line stands there, `words: next check tomorrow` / `слова: проверка завтра`; while they load their place is held; before the first word can be learned there is nothing.
   **Nothing left for the kana, words waiting** (236): the words are the main action. Their numbers take the place of the reason, `words: 8 to review, 3 new` / `слова: 8 повторить, 3 новых`; `learn words` is `primary` with `Kbd enter`, `start katakana` stands second in its row when it can start; under them, dim, `kana: next review tomorrow at 9:15` / `каны: повторение завтра в 9:15`. No cat.
   **Nothing to do** at all (decisions 141, 237): the reason reads `nothing to review now` / `сейчас повторять нечего`, under it `next review: tomorrow at 9:15` / `следующее повторение: завтра в 9:15` (`at 18:40` today, `12 Nov, 9:15` later; `tomorrow` / `завтра` without an hour when a check of a word comes first), and there is no `continue`; the cat sleeps over the reason (`sleep`, 96px; decision 154), as in the empty states.
3. **The katakana suggestion** (decision 145): once the basic hiragana are learned, while hiragana is selected and katakana has not started — over the reason, `The basic hiragana are learned. You can start katakana.` / `Основная хирагана выучена. Можно начинать катакану.` with `start katakana` / `начать катакану` (`secondary`, `sm`); with nothing to do it comes after the reason and its button is the primary action, or the second one beside `learn words`. Its last sentence names the words: `Katakana opens 821 words, 159 of them to learn.` / `Катакана откроет 821 слово, из них 159 можно учить.` No dismiss; it ends once katakana has an introduced kana.
4. **A reserved `Notice` line** under the action: while loading — `loading your progress…` / `загрузка прогресса…` (static); `progress cannot be saved in this browser` / `прогресс не сохраняется в этом браузере`; on a load error — `failed to load your progress. check the connection and try again.` / `не удалось загрузить прогресс. проверьте соединение.` in `miss` with `retry` / `ещё раз`; after a sign-in that did not finish (decision 119) — `sign-in was cancelled` / `вход отменён`, or in `miss` `sign-in failed. try again in your profile.` / `вход не удался. повторите в профиле.`, until the next navigation; when the words did not load — `the words did not load. check the connection.` / `слова не загрузились. проверьте соединение.` in `miss` with `retry` (decision 237). One at a time, in this order: the load error, storage unavailable, the words, the sign-in notice.
5. **The path** (decisions 142, 143, 155) — `path · hiragana` / `путь · хирагана` (`ui-heading`). Under the title one forecast line: `the whole m row opens in 2–4 sessions` / `весь ряд m откроется через 2–4 сессии`, `in about 3 sessions` / `примерно через 3 сессии` when the range is one number; a forecast from the model or the learner's habits adds `A rough estimate for now. It gets more precise as you answer.` (`ui-caption`); `no forecast for the m row yet` / `для ряда m прогноза пока нет`; `every hiragana is open` / `вся хирагана открыта`; while the insights compute, the line keeps its height. From 20 words it names the words the row opens that the learner cannot read yet: `…, and with it 27 new words` / `…, а с ним 27 новых слов`, without a forecast `· it opens 27 new words` / `· он откроет 27 новых слов` (decision 213). Then the blocks as a chain of the kinds of kana, in the order they open: a `Segmented` (`blocks of the path` / `блоки пути`) whose items show the first kana of the block (`あ` basic, `が` voiced, `きゃ` combinations; katakana `ア ガ キャ ファ`) in `jp-test-sm` over the block's name and `31/46`, as the table names them; between two blocks `→` (Mono, `fur-faint`) in the middle of the gap. The kana is `fur` on the open block, `fur-dim` on a started one, `fur-faint` on a locked one; the open block has the `eye` mark of the switch, and `←` `→` move between blocks. Below 640px the kana is `jp-cell`, two blocks a line, no arrows. The open block (the current one by default) shows its rows as columns: the head over the kana, no line (current `eye`, done `fur-dim`, locked `fur-faint`); the kana downwards in `jp-cell` (`jp-body` below 640px; open `fur-dim`, locked `fur-faint`, the current row's open kana `fur`); the slots of the table stay, so や ゆ よ stand level with あ う お, an empty place hidden from a screen reader; `1/5` under the current row. No caret (decision 214): a caret stands only where the learner types, and in the logo. A row is done when every kana of it is introduced.
6. **Since the last session** (decision 144) — `since the last session` / `с прошлой сессии`: the kana as table cells under `new · learned · mastered · stronger` / `новые · выучены · освоены · окрепли`; each opens the kana details. No kana rose: `no kana got stronger` / `ни одна кана не окрепла` (decisions 207, 208). Not shown on the first visit.
7. **The first visit of a track** (decision 179) — while the selected track has no kana introduced and no test, in the place of the action: `Do you already know hiragana?` / `Вы уже знаете хирагану?` (`ui-title`, the track by name); `start from zero` / `начать с нуля` (`primary`, `lg`, `Kbd enter`; it starts a session as `continue` does, so due reviews of any track come first) and `take the test` / `пройти тест` (`secondary`, `lg`) in one row; under them `The test goes row by row and stops after two rows in a row you do not know. The kana you know count as learned.` / `Тест идёт по рядам и останавливается после двух незнакомых рядов подряд. Знакомые каны сразу станут выученными.` (`ui-body`, `fur-dim`), or with reviews due `5 kana are due for review; a session starts with them` / `5 кан ждут повторения, сессия начнётся с них`. On the first visit of katakana the row of the words stands under them (decision 237). On the very first visit (no answer on any track) the cat (`neutral`, 72px; 56px below 640px) stands over the question; when the learner is also signed out, a line under the caption offers `Learned on another device? Sign in and your progress comes here.` / `Уже учились на другом устройстве? Войдите, и прогресс перенесётся сюда.` (`Sign in` links to `/profile`). The first visit has no forecast: the path is a map of the track — no caret and no `1/5`, each block gives its size (`46`), the rows `fur-dim` — and the question takes the whole width while "since the last session" is not shown; the bands are `space-8` apart. The question comes back for katakana once katakana is selected, even while hiragana reviews are due.

Signing in to another account (decision 118). When a sign-in returns as a different user and the device holds unsent data of the previous account, a `Dialog` opens on `/` before anything of either account is shown: `Sign in to another account?` / `Войти в другой аккаунт?`, with `cancel` (focused; `Esc` and `✕` do the same) and `discard and continue` / `удалить и продолжить` (`danger`). Behind it the screen is in its loading state.

Keyboard: no global keys on `/`. When the screen is ready, the main action (`continue`, `learn words`, on a first visit `start from zero`) takes focus, so `Enter` starts the session. `Tab` order is the order of the screen (decision 153): the track switch, `continue`, `learn words`, then on a desktop the kana of "since the last session" (`Enter` or `Space` opens the details) and the path's blocks (`←` `→` between them), below 640px the path's blocks and then the kana; `Shift + Tab` from `continue` reaches the track switch.

## Learning session (`/`)

`continue` starts a learning session of kana, `learn words` a word session (below). Both hand focus to the hidden input in its click handler; the input keeps focus for the whole session, so a phone keeps its on-screen keyboard open.

- **Learning session** — up to 30 tasks, then the round. The session plan chooses each task when it is shown: the knowledge model's review, learning step or introduction, turned at times into another kind of task — contrast, transfer, build, hiragana or katakana? — and, once 25 words of the selected track are readable, a word after every 5 kana tasks, a rule introduction before the first word that needs っ or ー, find the error now and then, a fluency run as the 15th task and a word of the session's kana as the 30th. Then the round brings back up to 5 kana answered wrong, each once. The session ends early, with its summary, when the plan has nothing to offer.
- No session timer: no clock, no countdown, no answer time, no score or speed during a task.
- A session cannot be resumed. Leaving keeps every recorded answer (state is written after each answer) but loses the summary and the round.
- From P10 the kana sounds after each task. There is no sound UI on the task screen — no button, no indicator — only the setting in `/profile`. A task never waits for the sound.

**Layout** (`KanaTask`, decision 159), top to bottom: the session line `learning · 7 of 30` / `обучение · 7 из 30` (`mono-small`; numbers `fur`; in the round `round · 1 of 3` / `повтор · 1 из 3`) with `leave session` / `выйти` on the right (back to `/`, no confirmation); a 2px tick per task — done `fur-dim`, current `eye`, the rest `line-strong`, a task answered wrong `miss` (decision 149), the round's ticks after a gap; the task on a card (`bg-raised`, `line` border, `radius-md`): a caption naming the kind (`ui-caption`, `fur-dim`; recall has none, its line is reserved), the prompt, the options; under the card the feedback lines, one reserved notice line and the key line. Every new card slides in from the right. Navigation and footer are not rendered during a session; they return on the summary.

| kind | caption (en / ru) | prompt | answer |
| --- | --- | --- | --- |
| introduction | `new kana · the m row` / `новая кана · ряд m` | the kana, its row under the ghost hint | the shown romaji, once |
| recall | — | the kana | romaji, the buffer under the caret |
| recognition | `which kana is it?` / `какая это кана?` | the romaji | 4 options, `1`–`4` |
| word (163) | `word` / `слово` | the word, 2–10 kana | romaji per kana; then the reading and the meaning, `Enter` |
| closing word (165) | `a word of today's kana` / `слово из сегодняшних кан` | after a screen of its own | as a word |
| rule (166) | `rule` / `правило`, `rule · once more` / `правило · ещё раз` | the example word, the mark in `eye` | the shown romaji, once |
| contrast (168) | `which of the similar kana is it?` / `какая из похожих кан?` | the romaji | 2–4 similar kana, 48px |
| transfer (169) | `new katakana` / `новая катакана`; `the same kana in katakana` / `та же кана катаканой` | the origin kanji drawn → hiragana, katakana; the task: the hiragana | the shown romaji; 4 katakana |
| build (170) | `new kana`; `type the kana they make` / `наберите кану из частей` | `か + ゛ → が`; the parts | the shown romaji; romaji |
| find the error (171) | `find the error` / `найдите ошибку` | the word's kana as cards, each with the romaji it wears | the odd one, `1`–`9` |
| hiragana or katakana? (172) | `hiragana or katakana?` / `хирагана или катакана?` | the kana | `1` hiragana, `2` katakana |
| run (173) | `run: type them in a row` / `прогон: наберите подряд` | 12 kana in a line | romaji in one stream; `done` / `готово`, `Enter` |

**Feedback** (decision 160). Right: recall holds 400ms in `fur`, a choice marks its card; no words, no praise. A slip — one wrong key, answered quickly — looks right: the key showed in `miss` until the next one (decision 205), nothing else. Wrong: the card's border turns `miss-dim` and the task waits for `Enter`, `Space` or a click (`Kbd enter` + `next` / `дальше` in the key line; a `next` button under `pointer: coarse`); a click that ends a selection of text or falls on the feedback lines does nothing (decision 212). A choice gives the romaji of the option picked and of the right one under their kana (decision 211). One rejected key taken back with Backspace at once is a typo and looks right, unless it named a kana that looks like the one asked (decision 209). Recall compares in the stage: the right kana in its place with its romaji, the learner's kana smaller on its left in `miss` with `you typed` / `вы ввели`. Under the card the difference of a similar pair and `ぬ comes back at the end of the session` / `ぬ вернётся в конце сессии` while the round has room; a screen reader hears the pair as a sentence too. A word shows its first wrong kana this way, then the word (164); a rule error shows the rule. 400ms is a hold (the engine's constant), not an animation. Keys pressed before the next task appears are ignored.

**The round and the closing word** open with screens of their own: the cat, a title, the kana, one line and `start` (`Enter`) — decisions 162, 165.

**The word session** (decisions 226–234) — the words of the set with their meanings, up to 30 tasks: the checks that are due, of both tracks, and new words between them. The same frame, its line `words · 7 of 18` / `слова · 7 из 18`; the total grows by one when a word read wrong comes back.

| step | caption | what is there | then |
| --- | --- | --- | --- |
| a new word | `new word` / `новое слово` | the word, typed; then `show the meaning` / `показать значение` (`Enter`) and `I already know it` / `уже знаю` (`1`) | the meaning with its hint, `Enter`; after `1` the question at once |
| a check | `word` / `слово` | the word, typed | the question |
| the question | `what does it mean?` / `что это значит?` | the word without its reading, four meanings two by two, `I don't know` / `не знаю` (`Esc`) | right: 400ms and on; wrong: the chosen and the right meaning side by side under their names, the hint, `Enter`; `I don't know`: the right one alone, nothing red |

A reading typed wrong in a check shows `the meaning comes later` / `значение будет позже` and no question; at an introduction it shows the meaning at once. **The round** opens with one list — the kana read wrong, the new words, the words with a wrong meaning — under a title that says what is in it (`once more: new words and errors` / `ещё раз: новые слова и ошибки`), with `each comes back once, then the end` / `каждое вернётся один раз, затем конец`; its tasks are questions alone. The list is `jp-test-sm` while it takes one line, then `jp-cell`; below 640px `jp-cell-sm` from the fourth line, and the cat gives way to a list of two lines or more.

**The end of a word session** (`ScreenWords`, decisions 233, 234), a page as the summary: `words` / `слова`; `checked` / `проверено` over `14 words`; `next check: tomorrow` / `следующая проверка: завтра`, `today` / `сегодня` for a check due later the same day (with at least one word checked and nothing wrong `no errors · …` / `ошибок нет · …`; with more due `8 more words are waiting to be checked` / `ещё 8 слов ждут проверки`); at every 25 learned words, once, `75 words learned` / `выучено 75 слов` over it. Then `errors` / `ошибки`, `new` / `новые`, `learned` / `выучены`, an empty one left out. An error is a tile: the word, its meaning in `ui-label` `fur`, under it `your answer: to wait` / `ваш ответ: ждать` with the answer in `miss` (dim after `I don't know`). `go home` / `на главную` (`primary`, `Kbd enter`).

**The reading session** (decisions 201, 223, 247–252, 257–265) — practice, offered on `/` when nothing is due: up to five sentences made of learned words, then words, 20 tasks in all; `reading · 3 of 20` / `чтение · 3 из 20`. Nothing in it moves the schedule. With sentences it opens with a screen of its own, every time (decision 258): `now for sentences` / `теперь предложения`, what they are made of, what to do, what comes back, and `start` / `начать`.

| step of a sentence | what is there | then |
| --- | --- | --- |
| type | the line, its kana grouped by word, typed in one stream; the caption `sentence` / `предложение` (below 640px for a screen reader only) | the last kana |
| recall | the reading under each word; the cat asks `what does it mean?` / `что это значит?`, under it `recall it and check the translation` / `вспомните и сравните с переводом` (decision 259); a kana typed wrong is marked, with its promise | one wide card, `show the translation` / `показать перевод` (`Enter`; one pressed in the first 400ms acts when they end, 260) |
| answer | the translation in the interface's language (`ui-heading`); under it, in two columns, the kana and what it is: the changed form (`しています` · `from する: polite "-ing"` / `от する: вежливое «сейчас»`), a note, how a particle is read (261); then `is it clear now?` / `теперь понятно?` over two cards (257, 262) | `once more` / `ещё раз` — `at the end` / `в конце чтения` (`1`) or `got it` / `понятно` — `go on` / `идём дальше` (`2`), and the next task at once; `Enter` does nothing |

**A particle** は, へ or を is read as it is said, in both input modes, and one of the notes says so: `は` · `a particle: read wa` / `частица: читается wa`; in strict mode, where the keys differ, `a particle: read wa, typed ha` / `частица wa, вводится ha`. A word with a particle inside has a line under its meaning, `は is a particle here: read wa` / `は здесь частица: читается wa`, in strict mode `は is a particle: read wa, typed ha` / `は — частица: читается wa, вводится ha` (こんにちは, decision 252).

**The round** of a reading brings back the kana read wrong, then each sentence answered `once more`, with all its steps; there `1` is `not yet` / `пока нет` — `will be marked` / `отметим в итоге`, as it does not come back again (decision 263). With sentences in it the title is `once more` / `ещё раз`, under the kana `sentences that come back: 2` / `вернутся предложения: 2` (`ui-label`, `fur`), then `each comes back once, then the end` / `всё вернётся по одному разу, затем конец`; the session line counts `round · 5 tasks` / `повтор · 5 заданий`. Below 640px the cat gives way to the kana (decision 250).

**Report a problem** (decisions 167, 253): after a word's answer, and with the translation of a sentence, `report a problem` / `сообщить об ошибке` at the end of the key line opens the report dialog; the session waits.

**Mnemonics** (decision 185, `Mnemonic`): one or two lines of `ui-body`, `fur-dim`, centred, no caption; a kana in the text in its own font and `fur`. An introduction (plain, transfer, build) shows its kana's mnemonic in the notice line, reserved two lines high; a recall, a build, a word and a run reserve the same two lines from the start and show the mnemonic of the kana after `Esc`, `revealed: nu` kept for a screen reader (decision 210): a layout or IME notice takes the line instead, and while the part loads the line stays empty. Below 640px the introduction's row moves into the caption line (`new kana · ま み む め も`), so the mnemonic stays above the keyboard. The held error of a typed kana whose keys named no kana, or that was revealed, shows the right kana's mnemonic under the compare; an error that named another kana shows its pair's line and no mnemonic. A rule introduction, a reveal of っ or ー and a test row show none. Texts of the previews are samples: the project writes them, the maintainer checks them.

**A phone** with the on-screen keyboard open has 280px for the task; every state fits (decision 161, `ScreenLessonKeyboard`).

## Placement test (`/`)

`take the test` on `/` or on `/progress` starts the test of a track where sessions run (decisions 181–184). It is not a session: no summary, no round, no forecast.

- **The opening screen** (181), as the round's: the session line `test · hiragana` / `тест · хирагана` with a tick per row of the track and `leave the test` / `выйти из теста`; the cat (`neutral`), `Test: hiragana` / `Тест: хирагана`, three lines — how the test goes (a continued test names its first row: `The rows go in order, from the m row. Type the romaji of each kana.` / `Ряды идут по порядку, начиная с ряда m. Наберите ромадзи каждой каны.`, decision 220), `Do not guess. If you do not know a kana, press Esc and type the romaji it shows: the kana will be taught later.`, when it stops — and `start` / `начать` (`Kbd enter`). A continued test opens with it too.
- **A row** (182, 183): `test · hiragana · row 3 of 26` / `тест · хирагана · ряд 3 из 26` — never the row's name; below 640px `test · row 3 of 26`. One tick per row, never `miss`. The caption `type them in a row` / `наберите подряд`; the row's new kana, shuffled, in one line (`KanaWord place`): `jp-solo` from 640px (`jp-solo-sm` from 7 characters, `jp-test-sm` from 9), `jp-cell` below it. Typed kana keep `fur`; the caret and the buffer show the place. The key line: `Kbd esc` + `I don't know this kana` / `не знаю эту кану`, under `pointer: coarse` the button `I don't know` / `не знаю`: the romaji shows in the notice line and is typed. No feedback after a row; the next follows after 400ms. `leave the test` leads to the result once a row is recorded, to `/` before.
- **The result** (184), a page as the session summary: `test result · hiragana` / `итог теста · хирагана`; `marked as learned` over the total the track's tests placed, `44 kana` (`mono-stat`), with `29 in this test` / `29 в этом тесте` under it when this test placed fewer (decision 220), and `learning starts` over `from the n row`; `The next days start with reviews of the kana marked as learned.` / `Ближайшие дни начнутся с повторения отмеченных кан.` when a kana was placed; `Not counted: し つ` / `Не засчитано: し つ` — the kana the test asked and did not introduce, in track order; the track's `KanaChart` with the head of the row learning starts from in `eye` (`startRow`, no caret); the rows not checked with `continue the test from the m row`; `go home` / `на главную` (`primary`, `Kbd enter`). Nothing placed: no table, one line. Below 640px the line and the actions stand over the table.

Strictness is set in `/profile`: `relaxed` (default) also accepts `o` for を, a single `n` for ん and `ji`, `zu` for ぢ, づ; `strict IME` accepts only what a Japanese input method turns into kana (decision 222).

## Session summary

After the last task of a learning session. A lazy chunk: while it loads — `loading…` / `загрузка…`; on failure — `failed to load. check the connection and try again.` / `не удалось загрузить. проверьте соединение.` with `retry`. `continue` works in both states. Navigation and footer are back; `learn` is the open page.

Title `session summary` / `итог сессии` (`ui-heading`). Then, decision 148:

1. **The forecast change** of the current row, as medians: `the whole m row opens in about` / `весь ряд m откроется примерно через` (`ui-caption`, `fur-dim`), under it `3 → 2 sessions` / `3 → 2 сессии` — the numbers in `mono-stat`, the before and the arrow `fur-dim`, the unit `mono-romaji`. A screen reader reads `before the session: 3, now: 2 sessions`. A row opened in the session first says `the m row is fully open` / `ряд m открыт целиком`, then the next row's forecast; no forecast before the session — only the after; no forecast now — `no forecast for the m row yet`; the track open — `every hiragana is open`; while it computes, the place keeps its height. A forecast that grew carries no colour and no words. This one comparison shows medians (ADR 108); `/` keeps the range.
2. **What changed**, in sections — an empty one is not shown; titles in `ui-caption`, `fur-dim`; separated by spacing, no cards. Every kana is a button that opens its details.

| section | content | example |
| --- | --- | --- |
| `new` / `новые`, `learned` / `выучены` | table cells under the two captions, filled with the kana's state now (as "since the last session" on `/`) | み · ま ぬ |
| `faster` / `быстрее`, `slower` / `медленнее` | only kana with 10 recall answers at the start; the median of the last 10 answers at the start → at the end; changes from 100ms, at most 5 each way, largest first. Kana `jp-body`, times `mono-romaji`, the difference apart in `fur-dim` with `−` (U+2212) or `+` | `ぬ 1720 → 1380 ms  −340` |
| `errors` / `ошибки` | mix-ups — the kana picked instead of the right one in a choice (recognition, contrast, transfer, find the error) — once for each pair, whichever kana was asked; and kana with the verdict `wrong` — a recall or a word's kana; a slip is not listed (decisions 176, 221) | `ぬ め` mixed up / перепутаны; `ね ち み` typed with errors / набраны с ошибкой |

Faster and slower carry no colour: no green, and `miss` is for errors only. If every section is empty — one line: `no changes in this session. your answers are saved.` / `изменений нет. ответы сохранены.`

Actions. **With words waiting** (decision 236): `learn words` / `учить слова` — `primary`, `lg`, `Kbd enter` — with `8 to review, 3 new` beside it; under it `continue` / `продолжить` and `home` / `на главную` (`secondary`, `lg`). With nothing left for the kana there is no `continue`, and `kana: next review tomorrow at 9:15` stands under the buttons. **With no words:** `continue` — `primary`, `lg`, `Kbd enter`; starts a new learning session — and `home`. **Nothing left to do:** no `continue`; the line `nothing to review now · next review: tomorrow` and `home` as the primary action (`Kbd enter`). `Enter` = the primary action wherever focus is, except a link, a control or a dialog. No cat, no praise.

## Keyboard

Every screen can be completed with the keyboard alone.

- `Tab` is never intercepted.
- `Esc` in recall, a word, a build and a run — shows the answer of the current kana (its mnemonic, decision 210); counts as an error. `Enter` does the same while a rejected key stands after the buffer (decision 209). In a row of the test — the same, and the kana counts as not known (`I don't know this kana`).
- `1`–`4` — the option in recognition, contrast and transfer, from the number row and from the numeric keypad (`Digit1`–`4`, `Numpad1`–`4`); `1`–`4` for the meaning of a word; `1`–`2` in hiragana or katakana?; `1`–`9` in find the error.
- In a sentence of a reading `Enter` shows the translation, and one pressed too early, in the first 400ms, acts when they end (decision 260); then `1` — `once more` (in the round `not yet`), `2` — `got it`, and `Enter`, `Space` and `Esc` do nothing (decisions 249, 257, 262, 263). `Enter` on the screen before the first sentence — `start` (258).
- In the word session `Esc` in the question — `I don't know` (decision 228); `1` after the reading of a new word — `I already know it`, `Enter` there shows the meaning (230). `Enter` on its end — `go home`.
- `Enter` or `Space` after a wrong answer of any kind, after a word's meaning and at the end of a run — on to the next task; `Enter` on the screens of the round, of the closing word and of the test — `start`.
- `Enter` on the test's result — `go home`, wherever focus is, except a link, a control or a dialog.
- `Enter` on the session summary — its primary action (`learn words` with words waiting, else `continue`, or `home` when nothing is left to do), wherever focus is, except a link, a control or a dialog.
- `Enter` or `Space` on a kana of the table, of "since the last session" or of the summary opens its details; `Esc` closes them and the focus returns to the kana.
- Keys pressed during the 400ms hold after an answer are ignored.
- Under `pointer: coarse` the on-screen keyboard has no `Esc`: recall shows an `I don't know` / `не знаю` text button instead (decision 206); the option cards show no key numbers.
- Typing during a task while focus is outside the field returns focus to the field and counts the character.

The interface labels every key in this list with `Kbd` or `hint`.

## Later phases

A state of a later phase is drawn only when a brief asks for it, switched off and named with its phase (decision 152). Every screen preview has a `later` select in its preview strip: `P15 · this phase` (the default: what the app does after P15) or P10. The phase then turns its element on without redrawing the screen. Small elements of existing screens are sketched in their place and size; a new task type is only a place — a dashed box (`line-strong`, `radius-sm`) with its phase, its name and one line. Texts of mnemonics and words in the previews are samples.

| phase | where | what |
| --- | --- | --- |
| P10 | kana details | `listen` / `послушать` (`secondary`, `sm`) |
| P10 | session, `/profile` | places of listening, dictation and minimal pairs; the `kana sound` setting (decision 151) |

## Words you can read

Shipped in P12 (decisions 192–203) and on in every preview since decision 224; `ScreenReading` shows the end of a reading session.

| where | what |
| --- | --- |
| every list of words | a tile, the word over its short meaning, a button to its card: the word, its meaning, for a word of the set its hint or other spelling and its `state` / `состояние` (decision 241), `show the reading` / `показать чтение` (`space`) in the reading's place (decision 215), its kana as table cells, its rules, `report a problem` (decisions 192–194). A word of the set shows its own meaning in the interface's language, up to four lines, never cut; the others have theirs at two lines; when the Russian meanings did not load, they are in English and the list says so: `Часть значений на английском.` / `Значения на английском.` (242, 246) |
| kana details | `words you can read` / `слова, которые можно прочитать`: up to 5 readable words with the kana (decision 195) |
| `/` | `words you can read now` / `слова, которые уже можно прочитать`, a band between the top and the path, 12 tiles and `and 182 more` (196), without the words whose check is due or to come (237); the forecast line names the new words its row opens, the katakana suggestion the words of katakana (197, 213); `read` / `читать` when neither the kana nor the words have a task (198, 235, 255) |
| summary, test result | `new words you can read` across the grid after `new · learned`, and the words a row that opened made readable (199, 213); the figure `you can read · 106 words` (200) |
| session, `ScreenReading` | the reading session `reading · 12 of 20` and its round, `ぬ comes back at the end of the reading` / `ぬ вернётся в конце чтения` (223); its end: `read` — `5 sentences, 15 words` — and `read wrong` with their key, `For practice: the schedule stays as it was.` / `Для практики: расписание не изменилось.`, the sentences with their translations, those not clear first, in a box, `not clear yet` / `пока непонятно` with `worth reading once more with the translation` / `стоит перечитать с переводом`, the rest under `clear` / `понятно`, one plain list when all are clear (251, 265), then the words in the order read, a read-wrong word marked with a `miss` bar and a tooltip (201) |
| `/progress` | `words by row` / `слова по рядам` after the statistics (216): a row of a table per row of the track with both numbers, `0 / 24` for a row not started; unfolded, the readable words, then `need the rule of っ or ー` / `нужно правило っ или ー` (ッ for katakana) and `need more kana` / `нужны ещё каны` as lines of words (202, 218) |

## Cat

One style — `geometry`. She appears in eight places: the logo and favicon; empty states (`sleep`); `/` with nothing to do (`sleep`, over the reason; decision 154); the very first visit on `/` (`neutral`, over the question; decision 179); the test's opening screen (`neutral`, decision 181); 404 (`neutral`; drawn twice: the app's screen and the static `404.html` that Pages serves for unknown paths, ADR 077); the screen of the round (`neutral`, decision 162); the screen of the closing word (`content`, closed smiling eyes, decision 165). She is not on a learning task or a test row, not on `/` in any other state and not on `/about`. `grumpy` (half-closed eyes) is drawn and waits for a place — an error or a failure (decision 98).

## Prohibitions

- Japanese decoration: sakura, torii, Fuji, waves, the red circle, maneki-neko, kanji as ornament, paper textures. No kanji, except the origin kanji of a katakana drawn from its strokes in a transfer (decision 169).
- Gradients, glassmorphism, glow, shadows under blocks, radii of 8px and more, sparkle icons, emoji, hero blocks, confetti, shimmering skeletons, pulsing loaders.
- Cards for the sake of cards: borders and fills instead of spacing. The task of a session lies on one card (decision 159); nothing else on that screen does.
- A second accent colour, green for "correct", colour-coded judgement of results, praise for a correct answer, celebrating a new kana.
- Animating anything other than `transform` and `opacity` (except the drawing of strokes, decision 177); colour transitions on the hot path.
- Decorative elements without a function.

## Iconography

Two icons, from the code (ADR 055): `reset` — reset progress; `play` — `draw` of the stroke order (decision 188). Linear SVG on a 24 grid, stroke 2, round caps, colour inherited from the text, drawn at `space-4` next to a label — never alone. Everything else is text: navigation and actions are words, keys are `Kbd`, pagination arrows are the characters `←` `→`. A new icon follows the same rules and is recorded in decisions.md.
