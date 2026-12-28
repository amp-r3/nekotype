> **Archived.** The working plan of phase P15 (sentences), moved here by its last pull request, PR 9, when the phase was closed. It is no longer maintained. What it decided now lives in the [specification](../spec/learning-sentences.md), the [design export](../design/source/README.md) and the [architecture description](../architecture/learn-reading.md); how the phase closed is in its [history](../history/p15.md). Paths in the text are relative to the repository root, where the file lived, and `p15-spec.md` is now `docs/spec/learning-sentences.md`.

# P15 plan: sentences

Working file of phase P15 ([phases.md](../history/p15.md#scope-and-acceptance)), written by the [phase plans guide](../guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P15 opens the reading session with up to five short real sentences made only of learned words. Its rules, screens, storage and acceptance items are in [P15: Sentences](../spec/learning-sentences.md), "the spec" below. The plan says how they are built:

- **The particles** は, へ and を are read as they are said in both input modes, in words too (D1).
- **The content:** a reviewed table, the checks of its build and a chunk (D2, D3).
- **The model** says when a sentence is open, and the simulator on which day (D4, D5).
- **The reading:** the data (D6), the sentences read (D7), what a reading takes (D8), the core and the steps (D9, D10), the loading (D11).
- **The screens:** the screen before the first sentence (D17), the steps (D12), the round and the end (D13), the report (D14), the home (D15), the credits on `/about` (D16).

Not in the phase: what the spec leaves [out of scope](../history/p15.md#not-in-p15); any event of the log; any change of a schema, of D1 or of the settings; any new token or icon of the design system. The description of the stored data on `/about` comes with the release (P14), after this phase.

## 2. What was checked

Against commit 54f55f9, on 2026-12-26:

- **The draft of the table** (120 rows) passes every check of D3. Its texts and authors are those of the Japanese export that P4 pinned. A line has at most three parts, and no line has two different particle kana.
- **The days** (D5) meet the five lines of acceptance item 2, the second with nothing to spare: the 10th sentence opens on day 14, the last day it may.
- **A prototype** of all but D16 played a reading to its end in Chromium: by keys on a desktop, and by taps at 360 × 280 in both languages. There every line of the draft takes one row, and the sentence with three lines under its translation ends at 265px. The contracts below are its contracts.
- **A particle inside a word** is in four words only: こんにちは, こんばんは, ってことは and なくてはならない. こんにちは is of the set, so a word session shows it; the other three are not.
- **Budgets** (KB gzip): initial JavaScript 31.08 of 35, first load 100.76 of 160, `session-runtime` 23.82 of 25. The prototype adds 0.3 to the first load.
- **The bundler:** once a third chunk uses the stream mechanic, it takes that mechanic out of the runtime into a chunk of its own, which does not import the runtime, so there is no cycle ([ADR 129](../adr/129-the-stream-mechanic-in-the-session-runtime.md)).
- **The fonts:** the subset of Noto has no `？` and `！`, that of Golos no `“ ”`.
- **A report** takes any `itemId` of up to 64 characters, so `s:<id>` changes neither the API nor D1.
- **The code the phase builds on:**
  - a reading runs on the session core with a store that writes nothing (`startReading`, `model/sandbox.ts`), and its plan reads nothing of the model;
  - a word session already has a kit from a chunk of its own, whose types alone the core imports (`WordKit`), and two steps under one number (`Judged.then`);
  - `advance()` leaves a held answer, and digits answer in the phase `task` even while a dialog is open (`lib/use-session-input.ts`);
  - every way of deleting the log ends in the listeners of `onLearnReset`, in every tab.

For the changes after M3 (PRs 10–12), against commit b6780bd, on 2026-12-28:

- **The notes:** 33 rows of the table have one. 32 are already `term: text` in both languages, divided once; that of ここは どこ？ had no `: `.
- **The terms** are not all kana: `が at the end`, `どこにも … ない`, `literally`. In 31 of the 33 rows the term is the same in both languages.
- **Budgets** (KB gzip): `session-runtime` 21.16 of 25, `session-sentences` 2.35 of 25, initial JavaScript 31.18 of 35.
- **A name is taken:** the class `nk-task__ask`, which the export gives to the question over the answers, is the hint of Esc in the app.

## 3. Decisions

### D1. A particle is read as it is said

In `entities/prompt/lib/word-romaji.ts`:

- `tokenReading(matcher, index, hints = [])` is new: `learner[0]` of the hint at that token, else `tokenRomaji`. `wordRomaji(matcher, hints = [])` joins it, and `wordReading` passes the `readingHints` of the word. So the task, the word card and a line show the same reading in both modes.
- `tokenRomaji` stays what is typed: Esc, the mnemonic beside it and the letters of a rule's introduction keep it.

In `pages/learn/model/stream.ts`, `wordLine` gives `readings` by token and `particles` beside `tokens` and `reading`. The `word` view of `model/session.ts` gains `particles`, of a type that stands there:

```ts
/** A kana read otherwise than it is written; `typed` is null where the keys of the mode are the same. */
export type Particle = {
  readonly kana: string;
  readonly said: string;
  readonly typed: string | null;
};
```

- Each kana is there once, in the order of the line.
- **The line** of the spec stands under the meaning, on the last screen of a word read as practice, and the live region says it after the meaning. `KanaWord` takes it as `lines?: readonly ComponentChildren[]`, drawn once the word is done. The word card shows the reading alone.
- **In a word session** (こんにちは) the line stands under the meaning of a new word and after `I don't know`, and after a wrong meaning under the card, where a hint stands (design decision 252): the `meaning` view has `particles` too.
- **Its strings** are `session.particle.here` and `session.particle.typed` of the part `session`. A sentence uses them too.
- Strict こんにちは is `konnnichiwa`, not `konnichiwa` as the spec says: ん before に stays `nn` ([ADR 128](../adr/128-errors-and-romaji-inside-a-word.md)). PR 1 corrects the spec.

### D2. The table and its chunk

- **`packages/content/kana-sentences.tsv`** is the [draft](../research/2026-12-26-p15-sentences.tsv) as reviewed (M2), without its column `opens`, and with straight quotes: the interface font has no others. The items of `words` and of `forms` are separated by a space.
- **`packages/content/src/sentences.ts`** reads it with `readTable` and exports `SENTENCES_FILE` = `'kana-sentences.json'`, `readSentenceTable()` and `buildSentences(table, set, words)`, where `words` are the word chunks. It throws with the `id` and the text of the row.
- **A row of the chunk**, in table order, the absent fields left out:

```ts
type SentenceRow = {
  id: number;
  text: string;
  words: string[];
  readingHints?: ReadingHint[];
  forms?: { form: string; word: string; kind: FormKind }[];
  translation: { en: string; ru: string };
  note?: { term: { en: string; ru: string }; text: { en: string; ru: string } };
  author: string;
  translators?: { en?: string; ru?: string };
};
```

- **A note** stays one cell per language, `term: text`, as reviewed. The build divides it at `: ` and stops on a row whose note is not one term and one text; the app gets the two parts and reads no punctuation. Divided in the app, a note without its `: ` would reach the screen unnoticed; in columns of its own, the term would stand twice in nearly every row. The note of ここは どこ？ becomes `literally: "where is here?"` / `дословно: «здесь — это где?»`.
- `generate` and `generate --set` build it in the step of the hand-written tables; `--strokes` keeps it through `committed`. The manifest counts `kana-sentences`, and `contentVersion` includes the chunk.
- **The pin.** `sources.json` gets back its entry `tatoeba-jpn` from commit 63b5cc8. The full `generate` alone reads that export, with `bzip2 -dc` of the system as the build did then, and stops when the text of a row without its spaces, or its author, is not that of the export.
- **The fonts.** `apps/web/scripts/subset-fonts.mjs` and its test take the characters of the texts, forms and notes of the chunk, and the new subset is committed.

### D3. The checks of the build

Those of the [spec](../spec/learning-sentences.md#build-checks), with these rules:

- **A part** of a line stands between spaces, without the `、。！？` at its end. It is one or more words or forms of the row, then any number of the 23 service words (`SERVICE_WORDS`). The builder tries every split and stops when there is none.
- **The particles** are は, へ and を inside the service words. Every split of a part must put them in the same places, or the build stops. Each becomes a hint `{ tokenIndex, learner }` with `['wa']`, `['e']` or `['o']`; its token is found by adding up the lengths of the engine's tokens.
- **Every word** of the row stands in the line as itself or by a form, and is in the set by its main spelling. Every form stands in the line, its word is in `words`, and its kind is one of the twelve. A word whose item in a word chunk has `readingHints` stops the build: nobody would mark its own particle.
- **The spaces:** none at an end, before a mark or doubled; one after each `、`. A mark stands only at the end of a part.
- **The lines** under a translation are the forms, the note and each particle kana once: at most three.
- **Curly quotes** stop the build.

### D4. When a sentence is open

`packages/model/src/sentences.ts`, exported by `@nekotype/model/session` beside `wordEntry`:

```ts
export type SentenceEntry = {
  readonly keys: readonly LearnKanaKey[];
  readonly rules: readonly RuleKey[];
  readonly words: readonly WordKey[];
};
/** Null when the kana table does not have a kana of the text. */
export function sentenceEntry(text: string, words: readonly string[]): SentenceEntry | null;
export function isSentenceOpen(state: ModelState, sentence: SentenceEntry, now: number): boolean;
```

- `sentenceEntry` takes the tokens (`readingTokens`) of the text without spaces and marks, each kana and rule once.
- A sentence is open when every word of it is `learned` or `known` in `state.words` and `isReadable` holds. `isReadable` and `kanaReadable` ask only for the fields of `WordEntry` they read, so a sentence and a word share them.
- Nothing else of the model changes: no event, field of the state or constant.

### D5. The days they open

`packages/sim/src/p15.ts`, with the script `p15`, is modelled on `p13.ts`: the production plans and fold, the profile `beginner`, katakana once the 46 basic hiragana are learned, `SEEDS` = 8 and `DAYS` = 140. At every plan of a session its callback `track(state, now)` asks `isSentenceOpen` for each row of the committed chunk. It prints the day the 1st, 5th, 10th, 15th, 25th, 50th, 100th and last sentence opens, for each seed and as a median, and checks the five lines of acceptance item 2.

### D6. The data in the app

`entities/prompt/model/sentences.ts`, exported by the slice:

- **The types:** `FormKind`, the twelve kinds; `SentenceForm` = `{ form, word, kind }`; `Sentence`, the row of D2 with `readingHints: []`, `forms: []`, `note: null` and `translators: {}` where a field is absent.
- **`loadSentences(): Promise<readonly Sentence[]>`** makes one request and does not keep a failure. It narrows every field, because lint allows no type assertion.
- **`model/read-chunk.ts`** takes the helpers of `word-set.ts` for that (`object`, `list`, `string`, `strings`, `texts`, `perLanguage` and the type `Texts`) and gains `number`; both readers use them.

### D7. The sentences read

`pages/learn/lib/read-sentences.ts`, over `STORAGE_KEYS.READ_SENTENCES` = `'nekotype:read-sentences'`, a JSON list of numbers:

- **`readIds(): ReadonlySet<number>`.** A value that is not a list of numbers is an empty list. A number that the chunk does not have matches no sentence.
- **`addReadId(id)`** reads the stored list, adds the number and writes it, so that the numbers of a second tab stay. **`clearReadIds()`** empties it.
- **Without `localStorage`** the module keeps the list itself: it does so only while what it wrote does not read back.
- **The deletion.** `app/init.ts` removes the key in a listener of `onLearnReset`, which `entities/learn` exports from its index. "Reset progress", sign-out, another account and account deletion all end there. The module clears the list it keeps in a listener of its own, or the old list would come back after a reset.

### D8. What a reading takes

`pages/learn/model/sentences.ts`, with `READ_SENTENCES` = 5 and `SENTENCES_AGAIN` = 25:

- **`pickSentences(sentences, state, now)`** gives the open ones not read yet, in table order, at most `READ_SENTENCES`. With none left and at least `SENTENCES_AGAIN` open it clears the list and takes the first five. So a list read through starts over when the next reading opens.
- **`openSentenceKit(sentences, state, now): SentenceKit | null`** makes the kit of D10; null with nothing picked and with no state.
- **`createReadingPlan({ words, rng, taken = 0 })`** draws `READ_WORDS − taken` words, where `taken` is the number of sentences, and gains `size`, its tasks before the round.

### D9. The core of a reading with sentences

`startReading(words, sentences?: SentenceKit | null)`. The core imports the types of the kit only, as it does those of `WordKit`:

```ts
export type SentenceTask = {
  readonly kind: 'sentence';
  readonly sentence: Sentence;
  readonly round: boolean;
};
export type ReadingPlan = Omit<SessionPlan, 'next'> & {
  readonly next: (input: PlanInput, now: number) => SessionTask | SentenceTask | null;
  /** The tasks before the round. */
  readonly size: number;
};
/** Good for one reading. */
export type SentenceKit = {
  readonly plan: (words: readonly WordEntry[], rng: Rng) => ReadingPlan;
  readonly build: (task: SentenceTask, ctx: TaskContext) => BuiltTask;
  /** The sentences whose translation was shown, in the order given. */
  readonly end: () => readonly ReadSentence[];
};
/** `unclear`: its last answer was `once more`, or `not yet` in the round. */
export type ReadSentence = { readonly sentence: Sentence; readonly unclear: boolean };
export type Read = {
  readonly words: readonly ReadWord[];
  readonly sentences: readonly ReadSentence[];
};
```

- **`TaskView`** gains `{ kind: 'sentence', n, round, step, sentence, line, marks, mnemonics }`: `step` is `'type' | 'answer'`, and `line` is `ReadLine` = `{ tokens, readings, particles }`. **`WordScreen`** gains `{ kind: 'recall', marks }`.
- **`HeldScreen.guarded?: true`:** in the first `MEANING_GUARD_MS` of that screen `advance()` does nothing, and `advance(true)` acts once, when they end (design decision 260). Enter and `show the translation` call `advance(true)`; Space, which may follow the last word of a line as it follows the others, and a click on the card call `advance()`.
- **`Judged.now?: true`:** the next task comes at once, without `ANSWER_PAUSE_MS`.
- **The round** begins with the first task that has `round: true`, a kana or a sentence, behind the round's screen.
- **The total** of a reading is `plan.size`, and the signal `read` holds a `Read`. Leaving with no word read and no translation shown goes home; any other time it shows the end.

### D10. The plan and the steps of a sentence

`createSentenceKit(picked)` in `model/sentences.ts`.

**The plan** gives the sentences, then the words of `createReadingPlan`. After its last word it settles the round once: the kana read wrong, at most `ROUND_MAX`, then the sentences answered `once more`. `roundSize` and `roundCount` count both, `roundKana` the kana alone. An answer in the round adds nothing to it.

**`build`** makes the three steps under one number:

1. **Type.** The stream of a word: `readingRun(text, matcher, ctx, after)` of `stream.ts`, which `wordTask` uses too. A line can end with a mark: the engine passes over it, so a stream ends at its last kana. The answers go to the sandbox store as those of a word, with the line as `w`.
2. **Recall.** One held screen, `recall`, with the marks of the line, `guarded`. After an error it has `MARKED_ERROR` and the promise of the kana read wrong, and the tick is `miss`. No comparison and no screen of a rule comes.
3. **Answer.** `Judged.then`: the view with `step: 'answer'`, and a run in which `choose(0)` is `once more`, in the round `not yet`, and `choose(1)` is `got it`. Nothing else does anything, and nothing does in the first `MEANING_GUARD_MS`. The answer changes no tick, and the next task comes at once.

- **A sentence is listed** in `end()` from the moment step 3 is attached. It is `unclear` after `choose(0)` alone, so one left without an answer is not in the box of the end (D13).
- **A sentence is read** (`addReadId`) on `got it`, and on either answer in the round. The number is written in the deferred record of the answer, never in the key handler.

### D11. The loading

- **`session-sentences`** (`ui/session-sentences.tsx`) is a chunk of its own: it exports the kit and all that D12 and D13 draw for sentences alone. `check-budget.mjs` takes it into the list of entries that must stay lazy.
- **`ui/sentences-loader.ts`**, in the runtime, has `loadSentencesUi()` and `sentencesUi()`, the module once it is in, else null. The session screen and the end draw through it: a sentence is on screen only after the load.
- **The part `sentences`** of the dictionary holds its strings, the keys `sentence.*`.
- **`openReading()`** asks for the code, the part and the data together, beside the words, and gives `{ session, words, sentences }`. When one of them fails, `sentences` is null, the reading has words alone, and the next one asks again. The page hands `sentences` to `startReading`.
- **`prefetchReading()`** of the runtime asks for the same ahead of time; the home calls it (D15). It is no part of the idle prefetch: most visits offer no reading, and offline a reading without it holds words alone. The part `sentences` is, as is every part of the dictionary.
- **The code comes with every reading,** not only with "a sentence to show" as the spec says: the rule that knows is in it. PR 5 corrects the spec.

### D12. The steps on the screen

The design is that of decisions 247 and 259–264.

- **The task frame** (`KanaTask`) has:
  - `step?: string`, which joins what makes a new controller, so that each step is attached as a new task;
  - `options.answers`, which draws the options in a task that stays a `word`: at the recall and at the answer;
  - `question?: string`, the line over those options and the name of their group. Without it the line stands empty, hidden from a screen reader, so that the card of the recall and the two answers share one place. Its class is `nk-task__question` (§2);
  - `foot?: ComponentChildren`, the whole key line: under the answers the report alone. With `options.answers` and no `foot`, at the recall, the key line has nothing but, below 640px, the promise.
- **`OptionCard`** gains `detail?: string`, a second line inside the label, so that it is part of the name of the button, and `n` takes a string too: the recall passes `t('key.enter')`.
- **`WordToken`** (`{ text, mark, first }`) leaves `KanaWord` and is exported beside it: one markup of a token with its mark, the caret and the buffer. The controller moves the caret over a line as over a word, and a keystroke renders no component.
- **The line** is groups of tokens, each its kana over its reading. A group ends with the token of its space, drawn empty, so that the numbers of the tokens stay the engine's. The line breaks between groups only, and the place of the reading is kept from the start. `quietCaption` leaves the caption to the screen reader on a phone.
- **Under the line** stand, at the recall, the cat (`Cat`, `neutral`, 72px, 40px below 640px) with the question and what to do (`nk-line__ask`); at the answer, the translation (`nk-line__meaning`) and its notes.
- **The notes** (`nk-line__notes`) are `{ term, text }`, in this order: the forms, the note, the particles. Terms and texts go through `withKana`, which gives each kana its font, so the flag `plain` of the export is not needed. With three notes `nk-word` has `is-full`, which hides the reading below 640px.
- **`SentenceCards({ step, round, onShow, onChoose })`** takes the place of `SentenceAnswers`: at the `recall` one card, `show the translation`, whose `onShow` is `session.advance(true)`; at the `answer` two, always idle, with their `detail`. In the round the first is `not yet`. Enter presses the one in focus, as anywhere; from the field it does nothing at the answer.
- **`sentenceView(task, screen, coarse)`** gives the screen `{ props, speech, report }`. `speech` is what the live region says: the line to type; its reading, the question of the recall, what to do and `show the translation`; the translation, the notes as `term: text`, the question and the two answers with what follows each. The keys are named except on a touch screen (`coarse`).
- **The step of the answer counts as held:** the notice line is hidden, and the text can be selected and copied by the click rules of a held answer.
- **The keys** (`lib/use-session-input.ts`): while a dialog is open the session takes no key, a digit included, or `1` typed into the text of a report would answer the sentence. A digit that answers gives the field its focus back, as Enter does.
- **Step 2** goes on with Enter, Space, its card or a click on the card of the task, as every held answer.
- **The strings** of the part `sentences`, with the texts of the export: `sentence.recall.title` and `.text`; `sentence.question`; `sentence.again`, `sentence.unclear` and `sentence.clear`, each with its `.then`; `sentence.form` without the form (`from {word}: {kind}`); `sentence.particle.here` and `.typed`, without the kana. `session.particle.*` stay for the words.

### D13. The round's screen and the end

- **The round's screen.** The sentences that come back are `round.size` less the kana of the `break` view. With any, `roundText(count)` of the chunk gives its title, the line with their number and the last line, and the progress line counts `words.tasks`. The title of today names only the kana.
- **The end.** `SentenceList` stands over the tiles; its rows are no buttons. With a sentence `unclear` it draws two sections (`nk-read__group`), each a heading and a list named by it: those `unclear` in a box (`is-unclear`) with `sentence.missed` and `sentence.missed.text`, then the rest under `sentence.known`, left out when there is none. With none `unclear` it is the one list of today, named `Sentences`. The bar (`nk-read__key`) stays for the words read wrong alone (design decision 265).
- **The number** names the sentences and the words, or the one kind that was read. With no word read the tiles and their note are left out. `read wrong` counts words only.
- **`read.practice`** has the new text in every reading, with or without sentences.

### D14. The report

`ReportItem` becomes `{ id, text }` with either `{ meaning, set }` or `{ translation: Texts }`. A sentence has the id `s:<id>` and the title `session.report.titleSentence`, and the dialog shows its line and its translation.

### D15. The home

`home.read` is `read` / `читать`. `ReadOffer` calls `prefetchReading()` in an effect once it stands, through `loadSessionRuntime()`.

### D16. `/about`

- **The row** of Tatoeba comes last among the sources, with the licence, its link and what the spec says about the changes.
- **The list** (`ui/sentence-credits.tsx`) is the last section. A button opens it, and only then does it call `loadSentences()`; the loading line and the error with `retry` stand in its place alone. It has pages of `PAGE_SIZE` = 25, by ascending `id` ([ADR 066](../adr/066-about-page-design.md)); the pager is part of this file, its only user.
- **An entry** has the sentence, a link to `https://tatoeba.org/sentences/show/{id}`, its author, and the author of each translation that has one.

### D17. Before the first sentence

Every reading with a kit opens with it (design decision 258).

- **The core.** The `break` of a session gains `of: 'sentences'`, with `n: 0`, `round: null`, `keys: []` and `from: null`. `startReading` shows it when it has a kit, and `advance()` then calls `showNext()`. It is not guarded, takes no tick, and leaving it goes back to `/`, since nothing was read.
- **The screen** is `SentencesIntro({ onStart })` of `session-sentences.tsx`: the cat from 640px only, the title, three lines (`nk-break__text`) and `start`. `introSpeech()` beside it gives the live region the title and the lines.
- **The session line** is `reading · 20 tasks`: `roundProgress` takes the name before the number, `read.name` here, and the number is `session.total`.
- **The strings:** `sentence.intro.title`, `.made`, `.do` and `.back`, with the texts of the export.

## 4. Design brief

The changes after M3 are design decisions 258–266, drawn in a session of their own on 2026-12-28 and exported by PR 10; what follows is the brief of PR 1.

The spec has no design session, so the states are a [small change](../design/workflow.md#a-small-change), drawn in the design system before PR 1. The decisions are numbered on from the last one there (246 on 2026-12-26). PR 1 copies the export, leaves of this section only the numbers of the decisions, and writes them into the cards. Every state is drawn in both languages; those with "phone" also at 360px of width, a session screen in the 280px above the keyboard, by the [rules of the spec](../spec/learning-sentences.md#screens).

1. **A line being typed:** with a buffer, and with a rejected key; phone.
2. **The recall:** without an error, and with a kana marked and the promise; phone.
3. **The translation:** alone, and with three lines (マスクを していますか？ of the draft); the two answers; phone, in one row with the report.
4. **The round's screen:** kana and sentences; sentences alone; phone.
5. **The end:** sentences and words with one `not clear yet`; sentences alone, after an early leave; phone.
6. **こんにちは with the line of its particle,** in both modes; phone.
7. **The report dialog** of a sentence.
8. **`/about`:** the row of Tatoeba; the list closed, loading, failed and open at a middle page; phone.
9. **The home** with the button `read`.

The texts the spec does not have:

| Where                                      | English                                      | Russian                                             |
| ------------------------------------------ | -------------------------------------------- | --------------------------------------------------- |
| Live region, a line to type                | `type the romaji of the sentence {text}`     | `наберите ромадзи предложения {text}`               |
| Title of the round when sentences are back | `once more`                                  | `ещё раз`                                           |
| Name of the list at the end                | `Sentences`                                  | `Предложения`                                       |
| `/about`, holder of the sentences          | `the authors in the list below`              | `авторы — в списке ниже`                            |
| `/about`, title of the list                | `Sentences and their authors`                | `Предложения и их авторы`                           |
| `/about`, its button                       | `show the list`                              | `показать список`                                   |
| `/about`, authors of an entry              | `author`, `English`, `Russian`               | `автор`, `английский`, `русский`                    |
| `/about`, the pager                        | `{from}–{to} of {total}`, `previous`, `next` | `{from}–{to} из {total}`, `предыдущие`, `следующие` |

## 5. Rules of the phase

- **Who builds what.** A strong model takes PRs 2, 5, 6, 8 and 9: the content with its licence, the session core, the keys and the hot path, and the pull request that turns the sentences on. A weaker model takes 1, 3, 4 and 7, whose decisions the plan holds in full.
- **Reviews** before the push are in the table of §7, each in a fresh context ([`AGENTS.md`](../../AGENTS.md), "Git workflow").
- **No sentence is on `/` before PR 8:** every merge deploys to production. Until then `openReading()` gives no kit. What shows earlier is the reading of four words (PR 1) and the credits on `/about` (PR 7).
- **Nothing is logged.** A pull request that seems to need an event, a field of the state or a change of a schema stops and asks.
- **The first load** gets nothing of the sentences but the glyphs `？` and `！`, the loader of the part `sentences`, the storage key and its deletion. Every pull request that touches `apps/web` gives the budgets before and after.
- **The texts** come from the export and the spec, exactly, in both languages.
- **Spec:** `p15-spec.md` says that none of it is built. Each pull request takes "planned (P15)" from what it built, there and in the files its card names.

## 6. Maintainer's manual steps

### M1. The states in the design system

Done on 2026-12-26: design decisions 247–256.

Ask an agent to draw the states of §4 in the design system. Look at each one there, in both languages, and approve it or say what to change. Blocks PR 1, and with it PRs 5–8.

### M2. The table of the sentences

Done on 2026-12-26: nothing to correct or remove.

Read the 120 rows of the [draft](../research/2026-12-26-p15-sentences.tsv): the sentence, both translations and the notes. Write into the chat what to correct or remove; at least 100 must stay. The rows stand in the order they open, and the 10th opens on the last day it may (§2), so for a row removed from the first ten another early one is needed. This can be done at any time. Blocks the merge of PR 2.

### M3. A reading by hand

Done on 2026-12-28, after PR 12 (commit eee9b55).

The first tries, on 2026-12-27 and 2026-12-28, led to design decisions 257 and 258–266. M3 is repeated after PR 12 is deployed, on a day with nothing to review, by the keyboard alone, on a phone and with a screen reader. Write what is wrong into the chat. Blocks PR 9. What to look at:

1. The screen before the first sentence: is it clear what comes and what to do?
2. Enter pressed right after the last letter: the translation opens by itself a moment later.
3. The question over the answers: is it clear what is asked and what each answer does?
4. The notes in two columns, one and three of them, in both input modes.
5. A sentence answered `once more`, and its second time, with `not yet` in place of it.
6. The end when everything is clear, and when something is not.
7. A phone with its keyboard open: every step fits, and `report a problem` stands beside the answers.
8. A screen reader: the steps, the question, and what follows each answer.
9. Leaving at the first screen, after a translation and in the middle of the words.

## 7. Pull requests

| PR  | Branch                    | Depends on          | Executor | Review before the push (§5) |
| --- | ------------------------- | ------------------- | -------- | --------------------------- |
| 1   | `p15-01-particles`        | M1                  | weaker   | `/code-review medium`       |
| 2   | `p15-02-sentence-table`   | M2 before the merge | strong   | `/code-review medium`       |
| 3   | `p15-03-open-sentences`   | PR 2                | weaker   | `/code-review high`         |
| 4   | `p15-04-sentences-read`   | PR 3                | weaker   | `/code-review medium`       |
| 5   | `p15-05-sentence-core`    | PRs 1, 4            | strong   | `/code-review high`         |
| 6   | `p15-06-sentence-screens` | PR 5                | strong   | `/code-review high`         |
| 7   | `p15-07-credits`          | PRs 1, 4            | weaker   | `/code-review medium`       |
| 8   | `p15-08-reading`          | PRs 6, 7            | strong   | `/code-review high`         |
| 10  | `p15-10-rework-base`      | PR 8                | strong   | `/code-review medium`       |
| 11  | `p15-11-sentence-steps`   | PR 10               | strong   | `/code-review high`         |
| 12  | `p15-12-intro-and-end`    | PR 11               | weaker   | `/code-review medium`       |
| 9   | `p15-09-close`            | PR 12, M3           | strong   | none                        |

PRs 1 and 2 can go side by side, and 7 beside 5 and 6. PRs 10–12 build what M3 changed, one after another; PR 9 is still the last.

### PR 1 — A particle as it is said

- **Branch:** `p15-01-particles`. **Depends on:** M1.
- **Goal:** D1, and the design export of §4.
- **Done when:**
  - unit tests: the reading, the accepted keys and what Esc shows of the four words, in both modes (acceptance 5, words); one line for a kana, with `typed` in strict mode alone; a rule's introduction and the mnemonic beside a reveal as before; the live region;
  - the golden tests of the engine do not change;
  - preview: in strict mode the word card of こんにちは reads `konnnichiwa`, and a word without a particle looks as before.
- **Spec:** `p15-spec.md` ("Particles": strict こんにちは); learning-tasks.md ("Displayed romaji": the reading of a particle, and that it cannot always be typed in strict mode); A56 of decisions.md and the Status line and index row of ADR 128 (its point 2); `docs/architecture/learn-session.md` ("The romaji shown") and `learn-screens.md`.
- **Size:** about 350 lines without the export.

### PR 2 — The table of the sentences

- **Branch:** `p15-02-sentence-table`. **Depends on:** M2 before the merge.
- **Goal:** D2 and D3.
- **Done when:**
  - unit tests: every check of D3 and of the spec fails on a row made to break it, and names the row (acceptance 1); a part with two splits; the hints of には, への and of a line with a merged っX before its particle; the committed chunk equals the one built from the table;
  - `generate --set` twice gives the same bytes and changes only `kana-sentences.json` and `manifest.json`; the full `generate` finds every text and author in the export (acceptance 8, the authors) and stops on a changed one;
  - the test of the glyphs, `pnpm run budget` with the chunk under its limit, and no word chunk changed.
- **Spec:** content.md ("Sources", "Output", "Build checks"); `packages/content/README.md`; `NOTICE.md` ("Third-party data": the table and the chunk under CC BY 2.0 FR).
- **Size:** about 700 lines without the table and the generated files.

### PR 3 — When a sentence is open

- **Branch:** `p15-03-open-sentences`. **Depends on:** PR 2.
- **Goal:** D4 and D5.
- **Done when:**
  - unit tests (acceptance 3, the rule): a word learning, known, learned, and learning again after an error; a kana not learned, a rule not introduced; a text with spaces, marks and both scripts; a kana the table does not have;
  - `sim run p15` meets the five lines of acceptance 2, its output in the description. A line not met stops the pull request: the order or the choice of the rows is the maintainer's;
  - the outputs of `fold.digest.test.ts` do not change.
- **Spec:** `p15-spec.md` ("When a sentence is open"); `docs/architecture/model-plans.md`; the README of the simulator and the row of `packages/sim` in `README.md`.
- **Size:** about 400 lines.

### PR 4 — The sentences read

- **Branch:** `p15-04-sentences-read`. **Depends on:** PR 3.
- **Goal:** D6, D7 and `pickSentences` of D8.
- **Done when:**
  - unit tests (acceptance 3, the order and starting over; acceptance 7): the first five in table order without those read; 24 and 25 open sentences all read; a list with an unknown number; a broken value; the numbers of two tabs joined; no `localStorage`; the key and the list in memory gone after a reset of this tab and of another; a failed load asked for again;
  - budgets before and after: the initial JavaScript grows by the key and its deletion only;
  - preview: `/`, a session and "Reset progress" as before.
- **Spec:** `p15-spec.md` ("Architecture notes" and acceptance 9: what the first load does get, §5); storage-sync.md ("Local storage (D18)", "Guest, sign-in and sign-out"); `docs/architecture/entities.md`.
- **Size:** about 450 lines.

### PR 5 — The core of a sentence

- **Branch:** `p15-05-sentence-core`. **Depends on:** PRs 1, 4.
- **Goal:** D8–D10, and D11 but for the part of the dictionary and without a way in: `openReading()` gives no kit, and nobody calls `prefetchReading()`.
- **Done when:**
  - unit tests with a fake store and scheduler: the three steps with and without errors; the guard of steps 2 and 3; every key at step 3; the round with kana, with sentences, with both and with none, and what counts as read (acceptance 3); what is listed when the reading is left at each step; は, へ and を of a line in both modes (acceptance 5);
  - a reading with sentences played by a random learner ends, writes no event, changes no item, word, setting or outbox and asks for no sync (acceptance 4);
  - the kana session, the test, the word session and a reading of words keep their tests, but for the shape of `read`;
  - the chunk that holds `stream.ts` does not import the session runtime; budgets and `e2e:latency` before and after.
- **Spec:** `p15-spec.md` ("Architecture notes": when the code loads, and what the session chunk gets); frontend.md ("Loading"); quality.md (the entries kept lazy); `docs/architecture/learn-session.md`, whose reading session moves to `learn-reading.md` (the size limit); the Status line of ADR 129.
- **Size:** about 900 lines.

### PR 6 — The screens of a sentence

- **Branch:** `p15-06-sentence-screens`. **Depends on:** PR 5.
- **Goal:** D12 and D14, with the part `sentences` of D11.
- **Done when:**
  - unit tests: each step with its texts, marks and live region, in both languages (acceptance 10, the texts); the order of the lines; a digit with the report dialog open, and the focus after an answer; the title and the id of the report; a keystroke in a line renders no component;
  - every state of §4 that these screens show, checked against the export at 1280 and at 360 × 280, locally with `/verify` through a temporary entry that is not committed; screenshots in the description;
  - budgets and `e2e:latency` before and after;
  - preview: a kana session, a word session and a reading as before.
- **Spec:** `p15-spec.md` ("The steps of a sentence", "Screens"); content.md ("Attribution and reporting": the id of a sentence); `docs/architecture/learn-screens.md` and `pages.md` ("The report dialog").
- **Size:** about 850 lines.

### PR 7 — The credits

- **Branch:** `p15-07-credits`. **Depends on:** PRs 1, 4.
- **Goal:** D16.
- **Done when:**
  - unit tests: nothing is asked for before the list is opened; every sentence is there once with its authors and its link; the first, a middle and the last page; a failure and its retry;
  - preview (acceptance 8): the licence opens, five links open the sentence without signing in, and the list is read at both widths and by the keyboard.
- **Spec:** content.md ("Attribution and reporting"), navigation.md (the row of `/about`); `docs/architecture/pages.md`.
- **Size:** about 400 lines.

### PR 8 — A reading opens with sentences

- **Branch:** `p15-08-reading`. **Depends on:** PRs 6, 7.
- **Goal:** D13, D15 and the kit in `openReading()` (D11): the sentences are on.
- **Done when:**
  - unit tests: the round's screen in its three forms; the end with sentences and words, with one kind and with a bar; each part of the load failing leaves a reading of words;
  - e2e `sentences.spec.ts` on a seeded log: a reading by the keyboard alone, in which Enter alone does not pass a sentence, with an error, a `not yet`, the round and the end; the list read survives a reload and goes with "Reset progress" (acceptance 7); the log is unchanged after it (acceptance 4); offline after the offer;
  - the same at 360 × 280 in both languages: every line of the chunk, put in the place of the one on screen, stands in one row, and a row with three lines ends above 280px with its three actions (acceptance 6);
  - `lazy-chunks.spec.ts`: neither chunk is asked for before the offer or the list (acceptance 9); budgets before and after;
  - preview: a reading with sentences, one left in the middle, and one with everything read.
- **Spec:** learning-session.md ("The reading session"), learning-home.md ("`/` screen"), learning-words.md ("The word session": a word said to be known opens its sentences), `p15-spec.md` ("Screens": the title of the round); `docs/architecture/learn-screens.md`; the features in `README.md`.
- **Size:** about 750 lines.

### PR 10 — The base of the changes after M3

- **Branch:** `p15-10-rework-base`. **Depends on:** PR 8.
- **Goal:** the design export (decisions 258–266), the spec of the changes and this plan; of the code what draws no new screen: the note in two parts (D2) and the early Enter (D9).
- **Done when:**
  - unit tests: a note without a term, with an empty one and with two fails the build and names the row; the reader rejects a chunk of the old shape; an early Enter and an early tap open the translation once, when the 0.4 s end; an early Space, an early click on the card and a held key do not; leaving drops a kept press;
  - `generate --set` changes only `kana-sentences.json`, `manifest.json` and `build-report.json`;
  - e2e: Enter right after the last letter opens the translation, and Enter again and again does not pass it (acceptance 6);
  - preview: Enter right after the last letter; the note of ここは どこ？ reads `literally: "where is here?"`, every other as before.
- **Spec:** `p15-spec.md` whole, with the screens "planned (P15)"; learning-session.md ("The reading session"), content.md ("Output", "Build checks"); `docs/architecture/learn-reading.md` ("The guards"); `packages/content/README.md`.
- **Size:** about 250 lines without the export, the documents and the generated files.

### PR 11 — The steps of a sentence, again

- **Branch:** `p15-11-sentence-steps`. **Depends on:** PR 10.
- **Goal:** D12: the recall, the notes, the question and the answers, the phone (design decisions 259, 261–264).
- **Done when:**
  - unit tests: each step with its texts and live region in both languages, with and without keys; the notes in their order, one and three, in both modes, with `literally` and `が at the end`; the answers of the first time and of the round; the names of the cards with what follows; a keystroke in a line renders no component;
  - e2e `sentences.spec.ts`: at 360 × 280 in both languages every step fits with three notes and with an error at the recall, the three actions of the answer share a row, and no note or translation of the chunk takes a second row (acceptance 6); from 640px the cards of the recall and of the answer have the same top edge for a sentence without notes and with three;
  - every state of `ScreenLesson` and `ScreenLessonKeyboard` that begins with `sentence`, checked against the export in both languages; screenshots in the description;
  - budgets and `e2e:latency` before and after;
  - preview: a kana session, a word session and the words of a reading as before.
- **Spec:** `p15-spec.md` (no longer "planned" for these); `docs/architecture/learn-reading.md` ("The screens of a sentence") and `learn-screens.md` (`foot`, `question`); the feature in `README.md`.
- **Size:** about 750 lines.

### PR 12 — The first screen and the end

- **Branch:** `p15-12-intro-and-end`. **Depends on:** PR 11.
- **Goal:** D17 and the end of D13 (design decisions 258, 265).
- **Done when:**
  - unit tests: a reading with a kit opens with the screen every time, one of words alone does not; it takes no task and no tick, and leaving it shows no end; the live region; the end with some sentences not clear, all, none, and one left without an answer;
  - e2e: a reading by the keyboard alone from the first screen to the end with its box; the first screen fits 360 × 280 in both languages;
  - every state of `ScreenReading` with sentences, checked against the export at both widths; screenshots in the description;
  - budgets before and after;
  - preview: M3, items 1, 6 and 9.
- **Spec:** `p15-spec.md` and learning-session.md (nothing "planned (P15)" is left); `docs/architecture/learn-reading.md` ("The core of a reading", "The round and the end with sentences").
- **Size:** about 450 lines.

### PR 9 — Close P15

- **Branch:** `p15-09-close`. **Depends on:** PR 12, M3.
- **Goal:** the [closing list](../guides/phase-plans.md#the-closing-pull-request), and what M3 found.
- **Done when:**
  - every acceptance item has its test or check in the description: `sim run p15` once more, the screen reader by M3 (acceptance 10);
  - the design system is compared with the code, and what differs is listed;
  - `p15-spec.md` is `docs/spec/learning-sentences.md`, says nothing "planned", and every link follows.
- **Spec:** phases.md, `docs/history/p15.md` and `budgets.md`, decisions.md (A19), the backlog's link to P15.
- **Size:** about 400 lines.

## 8. Risks

- **The session runtime is near its line** (23.82 of 25 KB). With the prototype the bundler takes the stream mechanic out of it. If a pull request finds it over the line all the same, `ui/session-meaning.tsx`, which only a word session draws, moves to the chunk `session-words`, behind an accessor like `wordsEndScreen()`.
- **The review of the table moves the days.** The first sentences come from few words, and the line for the 10th has nothing to spare. PR 3 measures the reviewed table before any screen is built; a line not met is the maintainer's choice, between another early sentence and another line.
- **The learner answers for themselves.** `got it` can be pressed without understanding. Nothing depends on it but which sentence comes next, so no rule guards it.
- **A meaning before its check.** A sentence can show the meaning of a word said to be known before its second check. The spec accepts it; only words that were answered right once are concerned.
- **Two steps pass at one press.** Enter, a tap or a held key could go through the recall and the answer unseen. Both have the guard of 0.4 s, Enter does not answer, and the e2e test of PR 8 presses it again and again.
- **The phone has 5px to spare.** The highest step of the design is 275px of the 280. The e2e test of PR 11 measures every row with three notes in both languages; one that does not fit goes back to the design, not into a smaller font.
- **The licence.** A sentence without the right author may not be shown. The full build compares every author with the pinned export, and the credits are out before the first sentence is shown.
