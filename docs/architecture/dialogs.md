# The dialogs of a kana and a word

Part of the [architecture description](README.md) of the current code. The kana details, the word card and the report dialog.

## The kana details (`features/kana-details`)

- The dialog of design decision 147 (P8, ADR 111), a feature slice because `pages/learn` and `pages/progress` both open it and pages do not import each other.
- `index.ts` exports `KanaDetailsHost`, `openKanaDetails(key)`, `closeKanaDetails`, `openKanaKey` (a signal) and `prefetchKanaDetails`. The host takes `onOpenWord`, which `App.tsx` composes with the word card.
- `model/open.ts`: the open key as a signal. `openKanaDetails` does nothing while `immersive` is on, so a session never opens it.
- `ui/kana-details-host.tsx` (in the initial chunk, rendered once by `App.tsx`): loads `ui/kana-details-dialog.tsx` and the dictionary part `details` through `lib/loader.ts` when the first key opens (they are also prefetched on idle) and draws nothing until then. Once loaded the dialog stays mounted and only opens and closes (`open={key !== null}`), so a close by `✕` or the backdrop returns the focus to the opener like `Esc` does.
- `ui/kana-details-dialog.tsx` (lazy): the shared `Dialog` (its title takes nodes: the kana in `jp-test-sm` and its romaji) with a `dl` of the rows from `lib/lines.ts` (`detailsRows(KanaView, now)`: state, memory with its 2 px stroke, recall, mixups, recognition). It reads `learnView.kana`, so a locked kana has no details.
- Over the rows is the stroke order (`ui/kana-strokes.tsx`, one for each kana by `key`): when the dialog opens it asks `loadStrokes(track)` of `entities/prompt` (a dynamic import of the track's stroke chunk) and draws a glyph for each character; until then, and after a failure, the place is empty, and the next opening asks again.
- Right of the stroke order, `StrokeOrder aside` holds the mnemonic (`mnemonicOf`, `shared/ui/mnemonic.tsx`) once its part is in; `lib/loader.ts` and the session loader ask for the part (`requestMnemonics`) and wait for neither.
- In a session the `introduction` view and `TaskError` carry the text (P11 PR 6).
- `ui/kana-words.tsx` (P12 PR 4, design decision 195): the words with the kana, under the rows. It asks `loadWordIndex(track)` when the dialog opens; `wordsWithKana(index, stats, key)` of `lib/words.ts` takes the first `WORDS_DETAILS` = 5 readable words of `byKana` with the statistics of `logStats()`, and the view tells the component when they have changed. The tiles are `shared/ui/word-tiles.tsx`.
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
- `ui/word-card-dialog.tsx` (lazy): the shared `Dialog` with the word as its title; the meaning, and above it the reading (`wordReading`) behind a button; the kana as `KanaCellButton`s with their state from `learnView`; the rules.
- `ui/use-report.ts` loads the report dialog of `entities/prompt` at the first press, and it is drawn beside the card's dialog, not in it.
- **One dialog at a time.** `App.tsx` gives each host the function that closes its dialog and opens the other. The shared `Dialog` closes in a layout effect and opens in an effect, so the first has given the focus back to its opener before the second takes note of it. Two effects of `App.tsx` drop the pending request of one when the other is asked for, since a dialog that is loading does not block the page.
- `check-budget.mjs` keeps the dialog's chunk (`WORD_CARD_ENTRY`) lazy, as it does `DETAILS_ENTRY`.
- Shared by the lists of words and the card: `shared/ui/word-tiles.tsx` (`WordTiles`, the word in a list, design decision 192), `kana-cell-button.tsx` (`KanaCellButton`, also the home's and the summary's) and `opener.ts` (`focusThen`: Safari does not focus a button on a click).

## The report dialog

- `ui/report-dialog.tsx` of `entities/prompt` (design decisions 114–117, 127, 167, ADR 092, P9 PR 9) is built apart from the session, so the word card shares it. A session opens it from a word's last screen. It takes the word (`id`, `text`, `meaning`), `contentVersion` and `onClose`. The caller gives it a new `key` for every opening and gives the keyboard back to its field in `onClose`.
- Its `api/reports.ts` sends `POST /api/reports`; its `lib/turnstile.ts` adds Cloudflare's script on the first opening and chooses the site key by host.
- `ui/session-report.tsx` of `pages/learn` holds the action (`ReportAction`, disabled offline) and `SessionReport`, which loads the dialog (`loadReportDialog`) and `contentVersion` on the first press, renders it outside the task (a click in it is no click on the session), keeps it mounted once closed and focuses the session's field in `onClose`.
- A load that fails shows a notice next to the action until the next press. A press whose load ends after the learner went on opens nothing. `use-session-input.ts` leaves Enter and Space alone while a dialog is open.
- The dialog's strings are `session.report.*` of the part `session`, and its styles, with those of the radio group and the textarea, are `ui/report-dialog.css` of the slice; `loadReportDialog` loads both with the dialog.
- `shared/ui/radio-group.tsx` and `textarea.tsx` are imported from their own files.
- The `.nk-dialog` class on this dialog gives it what the shared `Dialog` lacks of the design's, in `ui/report-dialog.css`: the body alone scrolls (`nk-dialog__body`), a field is filled with `bg`, and a notice's action wraps under its text.
