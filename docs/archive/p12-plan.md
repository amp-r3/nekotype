> **Archived.** The working plan of phase P12 (words you can read), moved here by its last pull request, PR 9, when the phase was closed. It is no longer maintained. What it decided now lives in the [specification](../spec/README.md), the [design export](../design/source/README.md) and the [architecture description](../architecture/README.md); the closing line of P12 is in [phases.md](../spec/phases.md). Paths in the text are relative to the repository root, where the file lived.

# P12 plan: words you can read

Working file of phase P12 ([phases.md](../spec/phases.md), item 13), written by the [phase plans guide](../guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P12 shows the learner the words they can already read with the kana they know, and lets them read some when nothing is due.

- **The words the learner can read** of the selected track: the most recent on `/`, under "since the last session"; all of them on "Progress", under the row that opens them.
- **What a session or a row opens.** The session summary lists the words that became readable during the session. The forecast, the katakana suggestion and the summary's forecast name how many words a row, or katakana, opens. The result of the placement test names how many words the learner can read now.
- **A card for each word:** the word; its reading and English meaning, hidden until shown; its kana and rules; `report a problem`. It opens from `/`, the summary, the kana details and "Progress".
- **The kana details** list up to 5 readable words with the kana. A locked kana still opens nothing.
- **Reading when nothing is due:** 20 readable words of both tracks, then a round of the kana read wrong. It is a sandbox that logs nothing.
- **Short meanings** for the lists, built by the content pipeline, with an override file the maintainer reviews.

Not in P12:

- the sentences (P15);
- words as items of the model, tasks on their meanings and the vocabulary (P13);
- the sound (P10).

The log, the sync format and the IndexedDB schema do not change.

## 2. What was checked

Written on 2026-12-11 against `main` at 132efeb.

- `packages/model/src/words.ts`:
  - `wordEntry(text)` gives a word's kana in reading order (a merged っX gives X) and its rules. It is null for a word of one kana, a word of two scripts, or a word with a kana outside the table.
  - It keeps 1,067 of the 1,070 hiragana items and 821 of the 825 katakana ones, in 4.6 ms and 1.4 ms on the development machine.
  - `isReadable` adds the step wait of the session plan ([ADR 127](../adr/127-the-model-on-the-production-plan.md)).
  - The `session-plan` group of `apps/web/vite.config.ts` puts `words.ts` in one chunk with `session.ts` and `placement.ts`.
- `packages/model/src/fold.ts`:
  - A kana enters `state.items` only in `introduce()`: by an `intro`, by an answer that finds it new, or by a right `place` answer. `introduce()` calls `noteIntro`.
  - A rule enters `state.rules` on its `intro` or on its first answer, whichever the fold meets first; another device's clock can put the answer first.
  - Neither ever leaves the state.
  - No statistic orders kana and rules together, and `LearnView` holds no rules.
  - `fold.digest.test.ts` hashes only the statistics it names.
- The session core reaches the store only through `SessionStore`:
  - the store's `recordAnswer` and `recordTokens` return the verdicts of `verdictOf`, a pure function of the answer event;
  - `start()` writes `start`;
  - `finish()` writes `end` and calls `requestSync`.
- `entities/prompt` loads `words-<track>.json` (`WordItem {id, text, meaning}`) and caches it per track. It is never in the first load: the routes and the session runtime import it dynamically, and only lazy chunks import it statically. The session runtime prefetches the selected track's chunk once the store is ready (`pages/learn/lib/prefetch-words.ts`). A chunk is sorted by reading in code-point order (content.md, "Words", step 7).
- The romaji of a word task is `wordRomaji(matcher)` of `pages/learn/lib/token-romaji.ts`. Its only user is `stream.ts`, whose matcher comes from the session's engine binding (`pages/learn/lib/prompt/engine.ts`).
- The report dialog (`pages/learn/ui/report/`, with `api/reports.ts` and `lib/turnstile.ts`) imports only `shared`. It opens only from a session (`session-report.tsx`), with the strings `session.report.*`.
- `features/kana-details`:
  - an open signal, and a host in `App.tsx` that loads the dialog lazily and closes it on a path change;
  - it does not open while `immersive`;
  - the dialog opens only for a kana that is not `locked`; the chart's locked cells are `aria-disabled` and open nothing (`shared/ui/kana-chart.tsx`; metrics.md, "Screens").
- The home:
  - The action column is in the initial chunk (`home-action.tsx`). With the reason `none` it shows the sleeping cat and the next review, and the katakana suggestion as its primary action.
  - The forecast, the path and "since the last session" are the lazy panels (`home-loader.ts`).
  - `home-cost.spec.ts` times the forecast and "since" against the 300 ms of [ADR 113](../adr/113-lazy-home-panels-and-the-home-line.md).
  - "Progress" starts on the learning track of `/` and has a track switch of its own.
- The meaning of a word is the first gloss of each of its first 3 senses, joined with `; ` within 60 characters (content.md, "Words", steps 5–6). `packages/content/word-exclusions.json` holds 17 entries, each with its reason.
- Measured on the chunks at 132efeb:
  - The words a row opens: the r row opens 220 hiragana words, and each yōon row 0–18. In katakana, the p row opens 126, the b row 109 and the r row 97.
  - The first gloss of the first sense: 211 hiragana and 161 katakana short meanings have a bracket or more than 40 characters. The median lengths are 9 and 7 characters.
  - A short meaning written on every word would grow the chunks by about 4.4 KB gzip for hiragana and 3.3 KB for katakana. D2 writes it only where it differs from the meaning; PR 2 measures the result.
- Budgets at 132efeb, in KB gzip:
  - initial JavaScript 32.55 of 35;
  - CSS 7.11 of 10;
  - first load 101.21 of 160;
  - the session runtime 21.63 of 25;
  - the hiragana word chunk 22.95 of 40.

## 3. Decisions

### D1. Readable words in the model

- `LogStats` gains `introOrder: ReadonlyMap<LearnKanaKey | RuleKey, number>`. For each kana and rule of the state, it holds the number of the fold's task (`data.task.no`, the `lastTask` an item gets) at which the kana or rule first entered the state.
  - `noteIntro` gains the task number and notes a kana the first time it enters.
  - A new `noteRule(stats, key, task)` notes a rule the first time. It is called in both branches of `fold.ts` where a rule enters `data.rules`: its `intro` and its answer.
  - **Kana of one task share a number.** A row of the placement test (P11's `place` answers, one task at one `at`) introduces its kana in the order the learner typed the shuffled row, and they all get the row's task number. Words whose numbers tie are ordered by D3's rule: shortest first, then chunk order. So after a test, the 12 newest words on `/` depend on the log's tasks only, not on the order of a row's answers.
  - `emptyStats` and `copyStats` carry the map, so a published view keeps its own.
  - The digests of `fold.digest.test.ts` do not change.
- `words.ts` gains two functions:
  - `readableFrom(stats: LogStats, word: WordEntry): number | null`: the largest `introOrder` of the word's kana and rules, or null while one of them is missing. A word **can be read** when it is not null (phases.md, P12). `isReadable` stays: it is the session plan's test, with the step wait.
  - `openingKana(word: WordEntry): LearnKanaKey`: the word's kana that comes last in track order (the largest `KanaItem.index`). Its row is the row that opens the word.
- Exports and chunks:
  - `@nekotype/model` exports `wordEntry`, `readableFrom`, `openingKana` and the type `WordEntry`; `@nekotype/model/session` keeps its re-exports.
  - The `session-plan` group's test becomes `(session|placement)\.ts$`, so `words.ts` goes into the `model` chunk.
- Reason: the screens need one thing beyond the state, the order in which kana and rules first entered it. It gives the words most recently made readable, and the words a session made readable, whichever device the events came from. The home, the index and the summary read the `model` chunk, which the store has already loaded, and not the session plan's.

### D2. Short meanings

- A word item of the chunks gains an optional `short: { en: string }`: the first gloss its meaning is built from (content.md, "Words", steps 5–6), brackets kept. It is written only when it differs from `meaning.en`; otherwise the short meaning is the meaning itself, so a word of one gloss adds nothing to its chunk. `meaning` stays as it is, and phrases are unchanged.
- **Overrides.** `packages/content/word-meanings.json` holds `[{ "id": "w:<script>:<reading>", "short": "…", "reason": "…" }]` and is read by the build as `word-exclusions.json` is. An entry sets the short meaning of the word with that id. The build fails when:
  - an id names no word of the chunks;
  - an id appears twice;
  - `short` or `reason` is empty.
- **The audit list.** The build writes `packages/content/audit-meanings.md`. For each script it lists every short meaning with a bracket or over `SHORT_FLAG` = 40 characters, with the word, its full meaning and `override` where the file set it. The maintainer reads it (M2).
- **Added during PR 2** (the maintainer, 2026-12-11): an override may also set `meaning` (with `short`) and list the reviewed `homophones`; the audit list reports the words read like a `news1` or `ichi1` entry the chunks do not hold. content.md, "Words", step 10, has the format.
- Build checks: every word item's short meaning (`short.en`, else `meaning.en`) is not empty, and a written `short.en` differs from `meaning.en`. `contentVersion` changes with the chunks.
- In the app, `WordItem` gains `short: string`, which `readWord` reads as `short?.en ?? meaning.en`.
- Reason: a list shows one gloss and the card the full meaning (phases.md, P12). The override file keeps the chunks output of the pipeline (D19 of [the specification](../spec/README.md)).

### D3. The word index

`entities/prompt` gains `loadWordIndex(track: Track): Promise<WordIndex>`. It is cached per track as `loadWordItems` is, and a failure is not kept. It is built from the track's chunk with `@nekotype/model`:

```ts
type IndexedWord = {
  readonly id: string; // `w:<script>:<reading>`
  readonly track: Track;
  readonly text: string;
  readonly meaning: string; // the full meaning, English
  readonly short: string; // the short meaning, English
  readonly entry: WordEntry;
  readonly row: RowId; // the row of `openingKana(entry)`: the row that opens the word
};

type WordIndex = {
  readonly track: Track;
  readonly words: readonly IndexedWord[]; // the items `wordEntry` keeps, in chunk order
  readonly byId: ReadonlyMap<string, IndexedWord>;
  readonly byRow: ReadonlyMap<RowId, readonly IndexedWord[]>; // the words each row opens
  readonly byKana: ReadonlyMap<LearnKanaKey, readonly IndexedWord[]>; // the words whose `entry.keys` hold the kana
};
```

- A row or a kana with no word has no entry in `byRow` or `byKana`. The lists of `byRow` and `byKana` are shortest first (`text.length`), then in chunk order.
- `readableWords(index: WordIndex, stats: LogStats): readonly IndexedWord[]`: the words whose `readableFrom` is not null. The most recently made readable come first (`readableFrom` descending), then the shortest, then chunk order.
- `shownCount(n: number): number | null` gives `n` when it is at least `WORDS_COUNT_FROM` = 20, and null below. Every number of words that a row or katakana opens goes through it, so the number shows from 20 on and never below (phases.md, P12).
- **The words the index drops** are exactly those `wordEntry` rejects. In the chunks at 132efeb these are 7 words of fewer than 2 kana: あっ, え, にゃー, アッ, キー, グー and パー. A word of one kana is a recall, and the session leaves it out (content.md, "Words", step 7). A test checks that every dropped item has fewer than 2 kana, so a fault of the parser cannot drop a word silently.
- A route chunk (`pages/*/index.ts`) reaches the slice only through a dynamic import, as now: the slice now imports the model, which `check-budget.mjs` keeps out of route chunks.
- Reason: one index serves every screen of P12, and it is built once per track and page, in about 5 ms for hiragana on the development machine.

### D4. What the card shares with the session

- **The reading of a word.**
  - `pages/learn/lib/token-romaji.ts` and its test move to `entities/prompt/lib/word-romaji.ts`; `stream.ts` imports `wordRomaji` from `@/entities/prompt`.
  - The slice adds `wordReading(text: string, strictness: Strictness): string`, the romaji a word task shows. It is `wordRomaji` of the word compiled by an engine of its own, which is created on the first call.
- **The report dialog.**
  - The dialog, `api/reports.ts` and `lib/turnstile.ts` move from `pages/learn` into `entities/prompt` (`ui/report-dialog.tsx`, `api/reports.ts`, `lib/turnstile.ts`) with their tests.
  - The slice exports `loadReportDialog(): Promise<typeof ReportDialog>`. It loads the dialog, the dictionary part `session`, whose keys `session.report.*` the dialog keeps, and the dialog's stylesheet.
  - **Added during PR 3:** the styles of the dialog, of its radio group and of its textarea move from `pages/learn/ui/session.css` to `entities/prompt/ui/report-dialog.css`. The card opens the dialog on screens that never loaded the session's stylesheet.
  - `session-report.tsx` uses `loadReportDialog`.
- Reason: the card is a feature, so what it shares with the session must sit below both. The report concerns a content item, and the slice is never in the first load.

### D5. The word card

- A new slice `features/word-card`:
  - `openWordCard(word: { readonly track: Track; readonly id: string }): void`, `closeWordCard(): void`, and `wordCard: ReadonlySignal<{ readonly track: Track; readonly id: string } | null>`. Opening does nothing while `immersive`, so a running session never opens a card.
  - `WordCardHost({ onOpenKana }: { readonly onOpenKana: (key: LearnKanaKey) => void })` sits in `App.tsx` beside `KanaDetailsHost`. It closes the card on a path change, and it loads the dialog, the dictionary part `details` and the track's index lazily.
  - `prefetchWordCard()` joins the idle prefetch of `app/prefetch.ts`. It fetches the dialog and the dictionary part, not an index.
  - The dialog is `ui/word-card-dialog.tsx`, a lazy chunk built on `shared/ui/dialog.tsx`.
- The dialog shows:
  - the word (`lang="ja"`);
  - its reading (`wordReading`, with the learner's strictness) and its full meaning. Both are behind a button that has the focus when the card opens. Space, Enter or a click shows them, and they stay shown until the card closes. Every opening starts hidden;
  - the word's kana, each once and in reading order, each a button that opens its details;
  - the rules the word needs (`entry.rules`), by name;
  - `report a problem`, which opens the report dialog with `{ id, text, meaning }`.
- **One dialog at a time.** `App.tsx` composes the card's `onOpenKana` as `closeWordCard()` then `openKanaDetails(key)`, and the details' `onOpenWord` (D8) as `closeKanaDetails()` then `openWordCard(word)`. Each dialog closes before the next one opens, so the focus goes back to the element that opened the first.
- Meanings are English in both languages of the interface and are marked `lang="en"`. The card's strings are the keys `word.*` of the part `details`.
- The card logs and grades nothing.
- **Added during PR 4:**
  - Space shows the reading anywhere in the card, also on a kana (decision 193); Enter opens the kana.
  - The sizes of the word and the width of its tile go by its characters, not its kana: a small kana is as wide as a full one. A word of 8 characters is `jp-cell` on a phone, not `jp-test-sm` as in decision 193: it does not fit beside a `✕` of 44px at 360px.
  - The word in a list is `shared/ui/word-tiles.tsx`: `WordTiles({ words, onOpen })` (decision 192), in columns from 120px, the width of the kana details. PR 5 adds the 136px (128px below 640px) of the other lists.
  - A kana as a cell that opens its details is `shared/ui/kana-cell-button.tsx`, which the home and the summary use too.
  - The shared `Dialog` closes before the paint and opens after it, and each dialog has a title id of its own: two that are mounted at once no longer share a name.

### D6. The words on `/`

- **The block.** The home panels gain `HomeWords` (`ui/home/panels/home-words.tsx`, `data-testid="home-words"`). It is a band across the full width between the top (the action and "since the last session") and the path; below 640px it comes last, after "since the last session" (decision 196). It shows when the home is not a first visit (`first` is false), "since the last session" is not pending and the selected track has a readable word. It holds:
  - `words you can read now`, with their number;
  - the first `WORDS_LISTED` = 12 of `readableWords`, each a button to its card, with its short meaning;
  - `and N more` while more are readable: a button that calls `requestWordList(track)` with the selected track (D9) and navigates to `/progress`;
  - when every word of the index is readable, a line that says so in place of `and N more`.
- **Shared parts.** The list of words (`WordTiles` of `shared/ui/word-tiles.tsx`, D5) and `and N more` is `ui/word-buttons.tsx` of `pages/learn`, which exports `WORDS_LISTED`; the summary uses it too (D7). The panels read the index through `useWordIndex(track): WordIndex | null` (`ui/home/panels/use-word-index.ts`), which is null while the index loads and after a failed load.
- **When it is computed.** The panels load the selected track's index while the home is mounted and compute the block from `learnView`. Nothing is computed during a session, when the home is not mounted. Until the index has loaded the block is not shown, and a failed load leaves it out until the next visit.
- **What a row opens.** Each number goes through `shownCount`:
  - `HomeForecast`: the line names the words its row opens (`byRow`), also when the row has no forecast yet;
  - `HomePath` shows no number: one number in one place. **Changed by decision 197** in the design session; the plan had the number on the current row too;
  - the katakana suggestion names `words.length` of the katakana index.
- **Slots of `HomeAction`.** It gains `suggestNote: JSX.Element | null`, which the panels' `HomeSuggestWords` fills. That component loads the katakana index only while the suggestion shows. Without it, the suggestion stays as it is now. The second slot, `readOffer`, is for D10.
- **Strings:** the keys `home.words.*`, `home.forecast.opens` and `home.suggest.words` of the part `home`, one for each text of the export.
- **Changed during PR 6:** "since the last session" holds the block back only until it has computed for the track. While it computes again (a sync) the block stays: hiding it dropped the focus from a tile, or from the card opened from it.
- **Cost.** `home-cost.spec.ts` times `home-words` as it times the forecast and "since", against the same 300 ms. Until P14 a breach is a warning ([ADR 135](../adr/135-the-budgets-are-the-only-lines-and-cost-tests-report-until-p14.md)).
- **Changed during PR 7:** `useWordIndex` is shared with the summary, so it moved to `ui/use-word-index.ts` and takes `Track | null` (null loads nothing); `formatCount` moved to `lib/format-count.ts`, which the test result uses too.

### D7. The session summary and the test result

- **The summary.** The summary panel lists `new words you can read` after `new · learned`, as a row across the full width (decision 199).
  - The words are those of both tracks that are readable in the statistics of the view after the session and not in the view before it. `summaryWords(indexes: readonly WordIndex[], before: LogStats, after: LogStats): readonly IndexedWord[]` in `pages/learn/lib/summary-words.ts` computes them, in the order of `readableWords`.
  - They are shown by track, the session's track first. Each track's words use `ui/word-buttons.tsx` (D6): at most `WORDS_LISTED`, then an `and N more` of their own, which calls `requestWordList(track)` with that list's track and navigates to `/progress`. Each word opens its card. With no such word there is no section.
  - The panel loads the session track's index. It loads the other track's only when a kana of that track, or a rule, entered `introOrder` during the session.
- `SummaryForecast` names the words of the row the session opened, through `shownCount`.
- **The test result** names the number of words of its track that are readable after the test, `readableWords(index, after.stats).length`, when that number is not 0, as a third figure between the kana marked and the start (decision 200).
- Strings: `summary.words.*` in the part `home`; `test.words` in the part `session`.
- **Added during PR 7:** `SessionSummary` carries `stats: { before, after }` (null without a view), and `mayOpenWords` of `lib/summary-words.ts` decides whether the other track's index loads. The test result loads its index through a dynamic import, as the session runtime does.

### D8. The kana details

- **Words with the kana.** The dialog lists the first `WORDS_DETAILS` = 5 readable words of `byKana` in the index of the kana's track, shortest first. Each is a button to its card through `onOpenWord: (word: { readonly track: Track; readonly id: string }) => void`, a new prop of `KanaDetailsHost` (D5). With no such word there is no section.
- **A locked kana** keeps its behaviour: its cell opens nothing (metrics.md, "Screens"), and the details name no number of words for it. One kana rarely opens 20 words, and a number on the locked kana at the end of the table would mislead.
- Strings: `details.words.*` in the part `details`.

### D9. The words on "Progress"

- **The list.** `pages/progress/ui/word-list.tsx` sits under the chart and the test entry. It is for the track the page shows, and it loads that track's index through a dynamic import. It lists, in track order, the rows of `trackRows(track)` that open a word, each as an accordion:
  - **The row's button** has `aria-expanded`. It holds the row's name and the number of its words through `shownCount`. For a row with a kana introduced, it also holds how many of them are readable; that number is shown below 20 too (decision 202; the note in decision 203 that PR 7 settles it is out of date).
  - **Unfolded by default** are the last `ROWS_OPEN` = 2 rows in track order that have a kana introduced; every other row starts folded. The learner folds and unfolds any row; the choice lasts while the page is shown and is not stored.
  - A folded row renders none of its words, so a track learned to the end shows its rows, not 1,067 buttons.
  - In an unfolded row (`byRow`), a readable word is a button to its card, with its short meaning; the others follow under `need more kana` as a dense line of dim words without meanings, not buttons (decision 202).
- **The request from `/` and the summary.** `entities/learn` gains `requestWordList(track: Track): void`, `wordListRequest: ReadonlySignal<Track | null>` and `takeWordListRequest(): void`, like the placement request ([ADR 020](../adr/020-readonlysignal-export-pattern-for-store-state.md)). When "Progress" finds a request, it takes it and shows the request's track. Once the list is shown, it focuses the list's heading (`tabIndex={-1}`), which scrolls the list into view. A request does not survive a reload.
- Strings: `stats.words.*` in the part `progress`.

### D10. Reading when nothing is due

- **The offer.** The home panels' `ReadOffer` fills the `readOffer` slot of `HomeAction`, under the next review.
  - It shows `read words` as a secondary button when the reason is `none` and the readable words of both tracks number at least `WORDS_START` (the model's constant).
  - It loads the index of each track that has a kana introduced, and only while the reason is `none`.
  - Enter does not start it: the focus stays where the home puts it now.
- **The plan.** `createReadingPlan({ words, rng }: { readonly words: readonly WordEntry[]; readonly rng: Rng }): SessionPlan` is in `pages/learn/model/reading-plan.ts`.
  - It gives `READ_WORDS` = 20 words drawn with `rng` from `words`, none twice, as `word` tasks with `closing` false.
  - Then it gives a round of the kana read wrong (verdict `wrong`), in the order they were first read wrong, at most `ROUND_MAX`. They are recall tasks with `round: true`, as `LivePlan` gives its round.
  - `count`, `roundSize`, `roundKana`, `roundCount` and `seen` are as `LivePlan` gives them.
  - `READ_WORDS` goes into `pages/learn/lib/constants.ts`.
- **The sandbox.** `pages/learn/model/sandbox.ts` has `sandboxStore(store: SessionStore, verdictOf: (answer: AnswerEvent) => Verdict): SessionStore`.
  - It reads `view`, `liveModelState` and `stats` from the store.
  - `startSession`, `endSession` and `introduce` do nothing.
  - `recordAnswer` and `recordTokens` build the events the store would write and return their verdicts, leaving a rule's out as the store does. They write nothing.
  - The store's own record functions are never called, so the intervals of K do not move.
- **The core.** `LearnSession` gains `startReading(words: readonly WordEntry[])`. It works as `start()`, on `createReadingPlan` and `sandboxStore`, without the forecast before, the summary or `requestSync`.
  - When the plan ends, or on Leave after the first word, the phase is `'read'` with `read: readonly { readonly word: WordEntry; readonly wrong: boolean }[]`: the words in the order read, `wrong` when a kana of the word was read wrong.
  - Leave before the first word returns to `/`.
- **The runtime.**
  - `openReading()` in `session-runtime.tsx` loads the index of each track with a kana introduced and takes their readable words. It opens the core with their items, which the word view and its report read.
  - The learn page gains the view `'read'` and `startReading`, which focuses the input and loads the runtime as `startSession` does.
  - **The end** is a screen of its own, never the session summary, which would show an empty `new · learned`. It holds the number of words read, and of those read wrong, and the words in the order read, those read wrong marked with a `miss` bar and a tooltip (decision 201), each opening its card (id `w:<track>:<text>`). Enter, or its main button, returns to `/`. It shows no forecast, counters or kana that got stronger.
- **Added during PR 8:**
  - An item of `read` also holds the word's `item`: the end shows its short meaning without loading an index.
  - `openReading()` gives `{ session, words }`, and null when no word could be loaded: the home then says that the load failed. The page calls `session.startReading(words)`.
  - `LearnSession` says `reading`, from which the screen takes the name of its line and the line of the round.
  - Leave while a word is being judged waits for it, as a row of the test does, so the word is in the list.
  - The offer's string is `home.read`, in the part `home`: the panels show it, and the part `session` may not have loaded.
  - Enter on the end screens is `lib/use-enter-key.ts`, and their figure `ui/session-figure.tsx`: the summary and the test result had copies of their own.
- A keystroke renders nothing, as in a word task. The reading session is `immersive` until its end screen, as a session is until its summary.
- Strings: `read.*` in the part `session`.
- Reason: phases.md, "Reading when nothing is due". Answers on a day with nothing due are overlearning, and the sandbox keeps them out of the model, the streak and the counters.

### D11. Loading

- **In the first load,** P12 adds only these pieces:
  - the open signal of `features/word-card` and `WordCardHost`, as for the kana details;
  - the composition of the two dialogs in `App.tsx`;
  - the two slots of `HomeAction`;
  - the learn page's view `'read'` and `startReading`;
  - `requestWordList` and its signal.
- **Everything else is lazy:**
  - the index and the chunks;
  - the card's dialog;
  - the words of the panels, the summary and the details;
  - the list on "Progress" (its route chunk);
  - the reading session (the session runtime).
- `check-budget.mjs` keeps `features/word-card/ui/word-card-dialog.tsx` out of the initial chunk, as it keeps `DETAILS_ENTRY`.
- Reason: like the kana details, the card's host must live in `App.tsx` to open over any route. phases.md says so in its acceptance item.

## 4. Design

The design session (M1) is done: decisions 192–203 of [`docs/design/source/decisions.md`](../design/source/decisions.md), exported with PR 4. Each card of §7 names its decisions. Where a decision of §3 says less than the export, the export holds the layout and the texts; where the two differ, §3 has been edited and says so.

## 5. Rules of the phase

- **Models.** The column "Executor" of the table in §7 names the model for each pull request.
  - A strong model takes the pull requests where a mistake reaches stored data or sets what later pull requests build on (PRs 1, 4 and 8), the close (PR 9) and the design session (M1).
  - A weaker model takes the others, whose decisions this plan holds in full.
  - Every executor still calls the advisor before its first edit (`AGENTS.md`, "Advisor").
- **Reviews before the push.** PRs 1, 4, 6 and 8 are risky:
  - PR 1 changes `packages/model` and the chunk groups;
  - PR 4 changes the budget script;
  - PR 6 changes the home's cost test;
  - PR 8 must leave the log and the sync untouched: stored and synced data, the reason of [ADR 136](../adr/136-advisor-review-for-risky-changes-and-small-design-changes-in-the-design-system.md).

  In each of them, the executor runs the tests and commits. Then it runs `/code-review` on the branch at the level the table names, and fixes what the review confirms. Last, it prints `git diff origin/main...HEAD` and has the advisor review it (`AGENTS.md`, "Advisor"). The description lists what both reviews found and what was fixed. In a session without the advisor, `/code-review high` is the review.

- **PRs 3 and 5** run `/code-review medium` on the branch before the push, with no advisor review (ADR 136): the index of PR 3 is the base of PRs 5–7, and PR 5 holds the accordions, the kana chart and the focus. The description lists what the review found and what was fixed.
- **PRs 2, 7 and 9** are pushed without a review: their tests, the budget script, the preview and M2 cover them.
- No code of a P12 screen comes before M1 is done. PR 4 copies the export into `docs/design/source/` (decisions from 192). It also edits this plan: the design brief is out, and the decision numbers are in cards 4–8.
- Nothing of P12 computes in a key handler, or while a session runs, except the reading session's own plan.

## 6. Maintainer's manual steps

### M1. The design session

Done on 2026-12-11.

Approve the workbench's rounds in the chat, then its transfer into the design system. Blocks PRs 4–8.

### M2. The short meanings

Done on 2026-12-11.

Read `packages/content/audit-meanings.md` in PR 2: about 370 short meanings. Then approve it, or list the short meanings to change. Each change becomes an entry of `word-meanings.json` with its reason. Blocks the merge of PR 2.

## 7. Pull requests

| PR  | Branch                  | Depends on          | Executor | Review before the push (§5)    |
| --- | ----------------------- | ------------------- | -------- | ------------------------------ |
| 1   | `p12-01-readable-words` | nothing             | strong   | `/code-review high`, advisor   |
| 2   | `p12-02-short-meanings` | M2 before the merge | weaker   | none                           |
| 3   | `p12-03-word-index`     | PR 1, PR 2          | weaker   | `/code-review medium`          |
| 4   | `p12-04-word-card`      | PR 3, M1            | strong   | `/code-review medium`, advisor |
| 5   | `p12-05-progress-words` | PR 4                | weaker   | `/code-review medium`          |
| 6   | `p12-06-home-words`     | PR 5                | weaker   | `/code-review medium`, advisor |
| 7   | `p12-07-summary-words`  | PR 6                | weaker   | none                           |
| 8   | `p12-08-reading`        | PR 6                | strong   | `/code-review high`, advisor   |
| 9   | `p12-09-close`          | PR 7, PR 8          | strong   | none                           |

PRs 1, 2 and M1 can start at once. PRs 7 and 8 can be worked on side by side.

### PR 1 — Readable words in the model

- **Branch:** `p12-01-readable-words`. **Depends on:** nothing.
- **Goal:** D1.
- **Done when:**
  - unit tests (acceptance): a word can be read exactly when its kana and its rules are introduced. A kana entering by an `intro`, by an answer that finds it new and by a right `place` answer are each covered, and so is a rule entering by its `intro` and by an answer the fold meets before it. `readableFrom` is the number of the last of them to enter, and `openingKana` is the kana that comes last in track order;
  - a property test (acceptance: the set never shrinks): on random logs of two devices, the words readable after any prefix of the fold's order are readable after the whole log, also when the second device's events are inserted earlier;
  - a unit test: after a placement test row, `readableWords` gives the same order for any order of the row's answers (D1, kana of one task);
  - the move of `words.ts` pulls no code into the first load. The build shows the initial chunk unchanged against `main`. `session-plan` keeps `session.ts` and `placement.ts`, and no module but `words.ts` and the engine code it imports (`readingTokens`) moves into `model`. The chunk lists before and after are in the description, and `check-budget.mjs` passes;
  - the digests of `fold.digest.test.ts` do not change. The budgets before and after are in the description, and the code review and the advisor's review of §5 are done.
- **Spec:**
  - metrics.md, "Data model": `introOrder`;
  - learning.md, "The session plan": a word the learner can read, beside the readable word of the plan.
- **Size:** about 350 lines.

### PR 2 — Short meanings

- **Branch:** `p12-02-short-meanings`. **Depends on:** nothing; M2 before the merge.
- **Goal:** D2: the short meanings in the chunks, the override file, the audit list and `WordItem.short`.
- **Done when:**
  - build checks (acceptance), with a test for each: every word has a short meaning; an override fails the build when its id is unknown or repeated, or when its short meaning or reason is empty;
  - unit tests: the short meaning of a word of several senses, of a homonym, and of a word whose first gloss has brackets; `short` is written only when it differs from the meaning, and the app reads `short?.en ?? meaning.en`;
  - `audit-meanings.md` is committed and the maintainer has read it (M2). The description lists the overrides with their reasons and the chunk sizes before and after.
- **Spec:** content.md: "Words" (the short meaning and the override file), "Build checks", and "Output" (`short`).
- **Size:** about 400 lines, without the chunks and the audit list.

### PR 3 — The word index

- **Branch:** `p12-03-word-index`. **Depends on:** PR 1, PR 2.
- **Goal:** D3 and D4. No screen changes.
- **Done when:**
  - unit tests:
    - the index keeps the words `wordEntry` keeps, and every item it drops has fewer than 2 kana (the 7 words of D3);
    - `byRow` puts each word under the row of its kana that comes last in track order, so the r row opens 220 hiragana words;
    - `byRow` and `byKana` are shortest first;
    - `readableWords` orders by `readableFrom`;
    - `shownCount` gives null below 20 and the number from 20 on (acceptance);
  - the moved tests of `token-romaji` pass, and `wordReading` gives the reading a word task shows for a sample of words in both strictnesses;
  - the report dialog's tests pass at its new place, and a word is still reported from a session;
  - the budgets before and after are in the description, and the code review of §5 is done. Preview: nothing changes.
- **Spec:** frontend.md, "UI architecture": `entities/prompt` holds the index, the reading of a word and the report dialog.
- **Size:** about 500 lines, the moves not counted.

### PR 4 — The word card

- **Branch:** `p12-04-word-card`. **Depends on:** PR 3, M1.
- **Design:** decisions 192–195, 203.
- **Goal:** D5, the words of D8 in the kana details, and D11. It copies the export in and edits this plan (§5).
- **Done when:**
  - unit tests:
    - every opening hides the reading and the meaning, and Space or a click shows them;
    - a kana opens its details and the card closes first; a word of the details opens its card and the details close first;
    - the card does not open while `immersive` and writes nothing to the log;
    - in the Russian interface the meaning is English and marked `lang="en"` (acceptance);
  - an e2e, which needs a real browser for the focus and the top layer: from a kana's details, a word's card, Space, then one of its kana's details. Esc returns the focus to the element that opened the first dialog;
  - the card works from the keyboard and is named for screen readers (acceptance, the card);
  - `check-budget.mjs` keeps the dialog lazy. The budgets before and after are in the description, and the code review and the advisor's review of §5 are done;
  - preview: a kana's details on "Progress" list its words, and each opens its card.
- **Spec:** metrics.md, "Screens": the word card and the words in the kana details. frontend.md, "Loading" (the card's host) and "UI architecture" (`features/word-card`).
- **Size:** about 800 lines, without the export.

### PR 5 — The words on "Progress"

- **Branch:** `p12-05-progress-words`. **Depends on:** PR 4.
- **Design:** decisions 192, 202.
- **Goal:** D9.
- **Done when:**
  - unit tests:
    - the rows come in track order with their words, and rows with no word are left out;
    - only the last 2 rows with a kana introduced start unfolded, any row folds and unfolds, and a folded row renders no word;
    - an unfolded row has buttons for readable words and dim words for the others;
    - a row's button names its number of words from 20 on, and its readable words, however few, once it has a kana introduced;
    - a waiting request shows its track and focuses the list's heading;
  - the list works from the keyboard and is named for screen readers (acceptance, the list). The code review of §5 is done;
  - preview: "Progress" lists the words with the last rows unfolded, and a locked kana still opens nothing.
- **Spec:** metrics.md, "Screens": the word list.
- **Size:** about 600 lines.

### PR 6 — The words on `/`

- **Branch:** `p12-06-home-words`. **Depends on:** PR 5.
- **Design:** decisions 192, 196, 197.
- **Goal:** D6.
- **Done when:**
  - unit tests: the block's states (hidden on a first visit and with no readable word, up to 12 words, `and N more`, every word readable), its order, and `and N more` asking for the list; the numbers of the forecast and the katakana suggestion, from 20 on, and none on the path;
  - `home-cost.spec.ts` reports `home-words` (acceptance: within 300 ms of the store being ready, at 4× CPU and 40,000 answers; a warning until P14). The budgets before and after are in the description, and the code review and the advisor's review of §5 are done;
  - preview: after a session `/` shows the words, and `and N more` lands on the list of "Progress".
- **Spec:**
  - learning.md, "`/` screen": the words and the numbers of words;
  - quality.md: the home's line covers the words block.
- **Size:** about 700 lines.

### PR 7 — The words in the summary and the test result

- **Branch:** `p12-07-summary-words`. **Depends on:** PR 6.
- **Design:** decisions 192, 199, 200.
- **Goal:** D7.
- **Done when:**
  - unit tests:
    - the summary's words are those readable after the session and not before it, of both tracks (acceptance);
    - the other track's index is loaded only when needed;
    - the forecast names a row's words from 20 on;
    - the words are grouped by track, the session's first, and each track's `and N more` opens "Progress" on that track;
    - the test result names the words of its track;
  - an e2e (acceptance): `/`, a session, the summary's new words, a word card whose reading Space shows, then the details of one of its kana;
  - preview: a session that introduces a kana lists the words it made readable.
- **Spec:** learning.md: "Session summary", and the result in "The placement test".
- **Size:** about 500 lines.

### PR 8 — Reading when nothing is due

- **Branch:** `p12-08-reading`. **Depends on:** PR 6.
- **Design:** decisions 198, 201.
- **Goal:** D10.
- **Done when:**
  - unit tests (acceptance):
    - the offer shows only with the reason `none` and at least 25 readable words of both tracks, and Enter does not start it;
    - the plan gives 20 different readable words, then a round of the kana read wrong, at most `ROUND_MAX`;
    - with the real learn store, a reading session leaves the log, the view's version, the model state, the streak and the counters as they were, and calls no sync;
    - after the 20 words and the round, the phase is `'read'` and the end of D10 shows, never the session summary: the number of words read and the words, those read wrong marked; Enter returns to `/`;
  - a keystroke of a word renders nothing (`session-screen.test.tsx`), and the latency job holds (acceptance);
  - an e2e (acceptance): reading from `/` with nothing due, after which the log in IndexedDB is the same;
  - the offer, the session and its end work from the keyboard and are named for screen readers (acceptance, the reading session). The budgets before and after are in the description, and the code review and the advisor's review of §5 are done;
  - preview: with nothing due, `read words` runs 20 words, the round of the kana read wrong, and ends on its own screen with their list.
- **Spec:**
  - learning.md: "`/` screen" (there is now more than one kind of session), the reading session, and "Constants" (`READ_WORDS`);
  - frontend.md: the reading session in the session runtime.
- **Size:** about 850 lines.

### PR 9 — Close P12

- **Branch:** `p12-09-close`. **Depends on:** PR 7, PR 8.
- **Goal:**
  - check every acceptance item of P12 in [phases.md](../spec/phases.md) with its test, and check that the code matches the export;
  - write the phase's "Closed" line;
  - move this plan to `docs/archive/`, with its row in `docs/README.md`.
- **Done when:** the description names the test or check of each item, with the budgets and the home's times, and `docs/architecture/` describes P12.
- **Spec:** phases.md: P12 closed.
- **Size:** about 200 lines.

## 8. Risks

- **The home loads a word chunk.** `/` now fetches and indexes the selected track's chunk while the store loads: about 23–27 KB gzip after PR 2, which the runtime already prefetched for a session. `home-cost.spec.ts` reports the block's time, and the index is built once per page.
- **A long list on "Progress".** A track has up to 1,067 words. Only the 2 last rows with a kana introduced start unfolded, and a folded row renders no word.
- **The session runtime nears its line,** at 21.63 of 25 KB: the reading plan, the sandbox and the end screen add to it. An executor whose figure would pass the line stops and asks (guide, "Deviations").
- **The sandbox must never write.** The core gets it as its only store. A unit test on the real store and an e2e check the log, and PR 8 gets both reviews of §5.
- **One dialog replaces another.** The card and the details close each other before opening, and the e2e of PR 4 checks where the focus returns.
- **The short meanings are a matter of judgment.** M2 reads them before they ship, and an override changes one without code.
