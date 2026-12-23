# Progress screen

The `/progress` screen and the two dialogs that open over it and over other screens: the details of a kana and the card of a word. What the figures mean is in [Metrics](metrics.md#learning-metrics). Decided in ADR 076, ADR 093, [ADR 108](../adr/108-p8-design-export.md) and [ADR 111](../adr/111-progress-and-kana-details.md).

## The page

The page is the learning progress, all of the screen: no section switch and no URL hash. `/stats`, its address until P8, leads here. The title has one track switch (hiragana, katakana) on its right.

The switch is view-only: it starts at the learning track of `/` and never writes it. While the tab lives, never stored, the page remembers the track shown, as long as the learning track of `/` is the one it was chosen beside, and the rows folded or unfolded below (design decision 216).

Under the title, top to bottom: the kana table of the shown track, its words in kana, the statistics, then its words by row. With no answer and no started session the table is there with every kana locked, and one empty state with an action to `/` stands under it instead of zeros.

- **The kana table:** the chart of the shown track with the four states of a kana and the due mark. The tooltip and the accessible name of a cell give the kana and its romaji, the state with the next review, and the median answer time and the accuracy of its last recall answers with their number; a locked kana shows no romaji. Activating a kana that is not locked (click, `Enter`, `Space`) opens its details; a locked kana opens nothing.
- **The placement test** (design decision 180), under the table, while the shown track has a kana not introduced: `Know more than the chart shows? A row-by-row test marks the kana you know.` / `Знаете больше, чем показывает таблица? Тест по рядам отметит знакомые каны.` with `take the test` / `пройти тест`, which tests the track from its first row with a new kana. While the view has a row to continue from (`continueFrom`), instead: `The last test stopped at the h row. The rows from m on were not checked.` / `Прошлый тест остановился на ряду h. Ряды начиная с m не проверены.` (`the vowels` / `на гласных` for the first row) with `continue the test from the m row` / `продолжить тест с ряда m` before `take the test`. Both buttons lead to `/`, where [the test](learning-placement.md) starts.
- **The words in kana** (P13, design decisions 238–240), under the table and its test entry, for the shown track: `words in kana` / `слова каной` with a line that says what the set is, `Frequent words that are usually written in kana. Words with kanji are not here.` / `Частые слова, которые обычно пишут каной. Слов с кандзи здесь нет.`, the number learned out of the track's words of [the set](learning-words.md#the-set), and beside it the number for both tracks. The section shows from the first answer on, and is left out when the set or the words cannot be loaded. The statistics and the words by row are drawn once it has loaded or failed, so that nothing jumps.
  - The words stand in rows that fold, by state: `being learned` / `изучаются` (unfolded from the start; those said to be known first, then the most right checks, then the next check), `learned` / `выучены` (by the next check; the row says how many are mastered, which stand under `mastered` / `освоены`) and `not started` / `ещё не начаты` (the words the learner can read, then the rest under `need more kana` as a line of dim words); equal words keep the order of the set. An empty row is left out, a folded row renders none of its words, and the folding lasts while the tab lives.
  - A word is a tile with its meaning, and a button to its card. A word being learned has four ticks under its meaning, one for each right check, which a screen reader hears as `2 of 4` / `2 из 4`; a word said to be known has `one more check` / `ещё одна проверка`; a learned word that is due has `check due` / `пора проверить`.
- **The words by row** (P12, design decision 202), the last block, for the shown track: `words by row` / `слова по рядам` over the rows of the track that open a word, in track order. A word belongs to the row of its kana that comes last in track order. The list shows once the track's word index has loaded, and is left out when it cannot be.
  - Each row is a button that folds and unfolds it, with the row's name, its kana and two numbers, always both (design decision 218): the words of the row the learner can read and the words of the row, `0 / 24` for a row not started. The button is named with both in full (`the m row: 87 words, 29 you can read`).
  - When the list first shows a track, the last `ROWS_OPEN` = 2 rows in track order with a kana introduced start unfolded and every other row folded. The learner folds and unfolds any row; the choice lasts while the tab lives and is not stored. A folded row renders none of its words.
  - Unfolded, the readable words are tiles, each a button to its card, the shortest first. The words whose kana are all introduced but whose rule is not stand next, under `need the rule of っ or ー` / `нужно правило っ или ー` (ッ for katakana), and the rest under `need more kana` / `нужны ещё каны`, both as lines of dim words without meanings, not buttons. When every word of the track can be read, a line under the heading says so.
  - Asked for its words (`and N more`), the page shows that track and gives the list's heading the focus once the list is there, unless the learner has moved the focus meanwhile.

## Statistics

The statistics stand on four equal columns (two below 640 px), so the width of a block comes from the screen, never from the data (design decision 137).

- **Streak and activity:** column 1 holds the current streak as the large number, the best streak and the count of active days in the last `ACTIVE_WINDOW` = 30 days (a fixed window); columns 2–4 hold the activity map.
  - _Activity by day:_ a calendar grid that fills its width: as many weeks as fit at 16 px, at most 26, the cells growing to 28 px at most. The weeks before the first answer are empty cells, so the frame does not depend on the history. A day's fill is its number of tasks, as a session counts them (design decision 217): a word, a run and a row of the test are one task each, introductions included, and the number is in the day's tooltip. The five steps are 1–9, 10–24, 25–49, 50–99, 100 and more. A day without an answer stays empty, as it is no active day. The first column names its month when no other month name stands within 3 columns of it. The days counted by the current streak carry a dot; today has a border.
- **Totals:** four figures: mastered kana of hiragana and of katakana, `kana sessions started` / `сессий каны начато` and `kana sessions finished` / `сессий каны закончено` (word sessions are not in them, design decision 243).
- **Answer time:** one bar per local day from the day's exact recall times: the bar runs from the ⌈n / 4⌉-th to the ⌈3n / 4⌉-th shortest answer time, with a tick at the exact median. With more than `WEEKLY_OVER` = 45 days on the axis the times of a week (Monday to Sunday) are joined and drawn as one bar. The period is 7 days, 30 days (default) or all; lower is better. There is no target line: the line between good and hard is the learner's own pace (ADR 115). It follows the page's track switch: its caption starts with the track's name, and a track without answers says so ("no katakana answers yet") instead of a chart.
- Every value on a chart or a map is also in a tooltip and an accessible name; the chart and the map are reached and walked with the keyboard.

## Kana details

A dialog (design decision 147) with the kana and its romaji as its title and five rows under its strokes. A row without data says so.

- **State:** the state with the date of the next review, or "review due".
- **Memory:** the model's stability: "holds about n days", or "holds less than a day", then "mastered from 21 days" (`MASTERED_STABILITY_DAYS` = 21) until the kana is mastered, with a stroke that is full at 21 days.
- **Recall:** the median answer time and the accuracy over the last `RECENT_RECALLS` = 10 recall answers, the accuracy followed by its window, `over the last 5 answers` / `за последние 5 ответов`, also at 10 (design decision 219).
- **Mixed up with:** the kana it was mixed up with, most first.
- **Recognition:** the recognition accuracy, as `78% · 14 of 18, all time`.

Around the rows:

- **The strokes** (design decision 174, KanjiVG, [Content](content.md) "Strokes") stand over the rows: a numbered glyph in a box for each of its characters (a yōon, two; a small kana at 70% from the bottom left).
  - Opening the dialog draws the strokes one after another at one pen speed (0.16 units of the 109 box per ms, at least 260 ms a stroke, 140 ms between strokes), and "draw" ("как писать") draws them again; under reduced motion the dialog opens with every stroke in place and only "draw" draws them, since the learner asked for the motion and the drawing is what it teaches (design decision 188).
  - The stroke chunk of the kana's track loads when a dialog opens; until then, and after a failure, the place keeps its height and "draw" is disabled, and the next opening asks again.
- **The mnemonic.** Right of the strokes stands the kana's mnemonic under "how to remember" (design decision 186, P11), with "draw" under it; until the `mnemonics` part has loaded there is no such column.
- **Words with the kana** (P12, design decision 195): under everything else, after a rule, `words you can read` / `слова, которые можно прочитать` lists up to `WORDS_DETAILS` = 5 words with the kana that the learner can read ([the session plan](learning-session.md#the-session-plan)), the shortest first, then in chunk order. A word is a tile, its short meaning under it (design decision 192), and a button to its card. Every list of words shows the meanings this way (design decision 242): a word of the set has its own in the language of the interface, up to four lines and never cut; the others are English at two lines, and in the Russian interface one line over the list says so, `Часть значений на английском.` or, when all of them are, `Значения на английском.` The index of the kana's track loads when the dialog opens; until then, after a failure and with no such word there is no section.
- **Opening and closing.** The dialog opens from the table, the home, the summary and a word card, and never during a session. `Esc`, `✕` and the backdrop close it, and the focus returns to the opener.

## The word card

A dialog (P12, design decisions 193, 194, 215; the state of a word of the set on it is planned (P13), design decision 241) whose title is the word. It logs and grades nothing. It opens from the kana details, and from every list of words the phase adds, never during a session.

- Its full meaning shows from the start: the tile that opens the card has shown the meaning already. A word of the set has [its own meaning](learning-words.md#the-set) in the language of the interface; any other word's is English and in the Russian interface is marked `англ.`.
- Its reading (the romaji a word task shows, at the learner's strictness) is hidden at every opening, also of the same word, so that the learner reads the word first. In its place, whose height is kept, stands `show the reading` / `показать чтение`, which has the focus when the card opens: a click, `Enter`, or `Space` anywhere in the card shows it, also after a click beside its controls, and it takes the focus. It stays until the card closes.
- The word's kana, each once and in reading order, are cells with the fill of their state; each opens its details. The name of a cell gives its romaji only once the reading is shown. Under them the rules the word needs (っ / ッ, ー), each with what it does.
- `report a problem` / `сообщить об ошибке` opens the report dialog of this word over the card ([Frontend](frontend.md#loading)); closing it returns to the card.

## One dialog at a time

The details and the card are never open together, also while one is still loading: the later request wins. A kana of the card closes it and opens the details, and a word of the details closes them and opens its card. `Esc`, `✕`, the backdrop and the browser's "Back" close the one that is open, and the focus returns to the element that opened the first; "Back" never leaves the page from a dialog ([Screens and navigation](navigation.md#the-history-and-back)).
