> **Archived.** The working plan of phase P13 (words in kana), moved here by its last pull request, PR 14, when the phase was closed. It is no longer maintained. What it decided now lives in the [specification](../spec/learning-words.md), the [design export](../design/source/README.md) and the [architecture description](../architecture/README.md); how the phase closed is in its [history](../history/p13.md). Paths in the text are relative to the repository root, where the file lived.

# P13 plan: words in kana

Working file of phase P13 ([phases.md](../history/p13.md#scope-and-acceptance)), written by the [phase plans guide](../guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P13 teaches the meanings of about 370 frequent words written in kana, in a session of their own. The rules are in [Learning: words](../spec/learning-words.md), the acceptance items in [phases.md](../history/p13.md#scope-and-acceptance), the screens in design decisions 226–244. The plan says how they are built:

- **The log** gets two events: a word session and an answer about a meaning (D2).
- **The model** folds them into the state of each word (D3, D4) and plans the word session (D5, D6). The simulator runs that code instead of its own copy.
- **The set** becomes a content chunk, and its meanings replace the dictionary's in both languages (D7, D8).
- **The kana session** leaves the words being learned to the word session (D9).
- **The screens:** the session with its round and its end (D11–D13), two actions on the home (D14), the summary (D15), "Progress" (D16), the word card (D17) and the texts (D18).

Not in the phase: what [phases.md](../history/p13.md#not-in-p13) leaves out, any D1 migration, any new token, icon or component of the design system.

## 2. What was checked

Against commit 094c30f, on 2026-12-22:

- **The tables and the chunks.** 373 words (214 hiragana, 159 katakana) and 102 spare meanings, no duplicate. Every main and other spelling is in a word chunk. No two rows without a common group show the same meaning. Every word has at least 4 spare meanings that can stand beside it at once (どちら has the fewest).
- **あっ** is the only word with a っ that no kana follows: it is typed `axtu`, which nothing in the app teaches, and `wordEntry` rejects it (D1).
- **The size.** The words and the spare meanings in one chunk, with both languages, take 15.8 KB gzip of the 40 KB a content chunk may have. The font subset holds every kana of the set.
- **The simulator.** `sim run p13` meets its 36 lines and `sim run p9` all of its own. The nearest to its limit is the time of the first 14 days, 9.9 of 10 minutes a day.
- **Budgets** (KB gzip): initial JavaScript 30.01 of 35, first load 100.27 of 160, `session-runtime` 20.82 of 25. The chunk `model` is 11.51, `session-plan` 2.73, the home's panels 2.49.
- **The code the phase builds on:**
  - `packages/sim/src/policies/word-rules.ts` is the algorithm that the simulator checked;
  - `ModelState`, the events and the codec keep a word item for P13 (`word:`, `eachWordEffect`): nothing writes one;
  - the session core has three modes on one screen: a session, a test and a reading session (`apps/web/src/pages/learn/model/session.ts`);
  - `horizonMs` is the median of the learner's last 10 gaps, and the forecast plays sittings as long as the learner's own.

## 3. Decisions

### D1. あっ leaves the set

The row of あっ goes from `packages/content/kana-words.tsv`, with its other spelling アッ, and 372 words are left. Its trailing っ is typed `xtu`, and the rule the learner meets shows only a doubled consonant. Both spellings stay in the word chunks and are not read, as before.

### D2. Log format 6

[ADR 139](../adr/README.md) (written by PR 1) amends [ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md). In `packages/shared/src/types.ts`:

```ts
/** A word of the set of P13 by its main spelling. */
export type WordKey = `word:${string}`;
/** A spare meaning by its `id`. */
export type SpareKey = `spare:${string}`;
export type MeaningKey = WordKey | SpareKey;
export type WordClass = 'noun' | 'verb' | 'adjective' | 'adverb' | 'pointing' | 'phrase';

export type WordsEvent = EventId & { readonly t: 'words'; readonly tz: number };
export type MeaningEvent = EventId & {
  readonly t: 'meaning';
  readonly k: WordKey;
  /** `known`: after `I already know it`; `round`: moves nothing. */
  readonly q: 'known' | 'check' | 'round';
  readonly a: 'right' | 'wrong' | 'unknown';
  /** From the question shown to the answer, 0–10,000; no rule reads it. */
  readonly ms: number;
  /** The meaning chosen; null unless `a` is `wrong`. */
  readonly wrong: MeaningKey | null;
};
```

- **Encoded:** `[dt, 'w', tz]` and `[dt, 'm', k, q, a, ms, wrong]`, `wrong` as `''` when null. `isLogPage` rejects a `wrong` without `a` = `wrong`, one that equals `k`, and an answer `wrong` with none. `WORD_KEY_MAX` stays; `SPARE_KEY_MAX` = 40.
- **`words`** starts a word session as `test` starts a test: it is written with the first event of the session, at its `at`, sets the zone of its device and has no end event. It is no `start`, so the counters, `introducedIn` and "since the last session" do not see it.
- **`intro`** also takes a `WordKey`: the meaning was shown at an introduction.
- **The reading** of a word is logged as today (`answer`, task `word`, with `w`), at one `at`. The fold leaves its `w` out of `learner.words`, the recent words of the kana session. The meaning event follows with an `at` of its own. A check read wrong writes no meaning event.
- **An answer has no `WordKey` any more:** `AnswerEvent.k` is `LearnKanaKey | RuleKey`. `eachWordEffect`, `applyWord` and the word branches of `verdict.ts` and `pace.ts` go, and with them the modes `credit` and `again` of the simulator, the only code that made such answers.
- **Versions:** `SYNC_FORMAT_VERSION` = 6 and `SCHEMA_VERSION` = 10. The server answers 400 to any other `v`. A page of format 5 is a valid page of format 6, so the rows of D1 stay as they are. The schema is a reset ([ADR 061](../adr/061-schema-reset-before-release.md)), so PR 1 stays a draft until M1 is done.

### D3. The learner's clock in a word session

The fold keeps the devices whose last `words`, `start` or `test` event was `words` (`Data.inWords`, not part of `ModelState`). A task of such a device is a task of the count and of its day (`learner.tasks`, `dayTasks`), but of the clock it moves only the gaps:

- **A gap** of over an hour between any two tasks goes to `learner.gaps`. The horizon is the time to the next practice of any kind: with the gaps of the kana alone, a learner who has only words left would get them days too early.
- **`taskMs`** takes an interval only between two kana tasks of one sitting.
- **A sitting** (`sittings`, `sittingStart`) is the time of its kana. An interval with a word task at either end is cut out: `sittingStart` moves on by it. `sittingStart` is null while a sitting has no kana task, and a sitting without one is not kept.

So the forecast still plays kana sessions of the learner's usual length. `CurrentTask` gains `words`: the last task on the clock was one of a word session. The rows of a test keep their own rule.

An `intro` of a word and a `meaning` with `q` `known` or `check` begin no task: they belong to the word just read. A `round` question is a task of its own. Meaning events do not enter `DayLog`; the reading before them makes the day active.

### D4. The state of a word

`ModelState` gains `words: ReadonlyMap<WordKey, WordState>` and `wordsBest: number`; `snapshot` and `clone` copy them, `foldFromState` starts with none, `LearnView` passes both on.

```ts
export type WordState = {
  readonly phase: 'known' | 'learning' | 'learned'; // a new word has no entry
  /** Right checks, 0–4; 4 when learned. */
  readonly right: number;
  /** Null until the first check. */
  readonly memory: Memory | null;
  /** The introduction or the last check that counted, and its local day. */
  readonly lastAt: number;
  readonly lastDay: number;
  /** The local day it was introduced and took a place; null when it was said to be known, rightly. */
  readonly newDay: number | null;
  /** The meanings chosen instead of its own, each once. */
  readonly confused: readonly MeaningKey[];
};
```

| Event                                          | A new word                                                   | A word in the state |
| ---------------------------------------------- | ------------------------------------------------------------ | ------------------- |
| `intro`                                        | `learning`, `right` 0, no memory, `newDay` = the day         | nothing             |
| `known`, right                                 | `known`, `right` 0, `firstMemory(WORD_GRADE)`, `newDay` null | a check             |
| `known`, wrong or unknown; `check`, any answer | as `intro`; a wrong meaning is noted in `confused`           | a check             |
| `round`                                        | nothing                                                      | nothing             |

A check of a word in the state counts only when its day is after `lastDay` and `WORD_GAP_MS` has passed since `lastAt`. Otherwise it changes nothing: two devices that checked one word offline on the same day move it once. Nor does a right answer on a `known` word before the day `lastDay` + `WORD_KNOWN_DAYS`: only a device that had not heard of the word gives one. When it counts:

- **right:** the memory gets `WORD_GRADE`; `learning` adds 1 and is `learned` at `WORD_RIGHT`; `known` becomes `learned`;
- **wrong:** the memory gets "again"; a learned word is `learning` with 1, any other `learning` with 0; the meaning chosen goes to `confused`;
- **unknown:** the memory gets "again"; a learned word is `learning` with 3, a learning one loses 1 (never below 0), a known one is `learning` with 0;
- the memory is `firstMemory` of the grade when it was null, else `nextMemory` with the days since `lastAt`; `lastAt` and `lastDay` move.

`wordsBest` is the greatest number of learned words at a `words` event, so at the end of an earlier word session. The end page needs it to mark 25 words once (D13).

Constants, in `constants.ts`: `WORD_RIGHT` = 4, `WORD_GRADE` = 2, `WORD_GAP_MS` = 21600000, `WORD_KNOWN_DAYS` = 3, `WORDS_NEW` = [3, 6] and `WORDS_PLACES` = [10, 20] (while the selected track has a kana not introduced, and after that), `WORDS_MILESTONE` = 25. The round takes `ROUND_MAX`, a question `CHOICE_OPTIONS`, a session `SESSION_TASKS`.

### D5. What is due, held and open

`packages/model/src/word-state.ts`, exported from the index, because the home, the lists and the card read it:

```ts
/** `tz`: minutes east of UTC of this device. */
export type WordClock = { readonly now: number; readonly tz: number };
export type SetWord = {
  readonly key: WordKey;
  readonly entry: WordEntry;
  /** The other spelling, or null. */
  readonly also: string | null;
  readonly cls: WordClass;
  readonly groups: readonly string[];
};
export type SpareMeaning = {
  readonly key: SpareKey;
  readonly track: Track;
  readonly cls: WordClass;
  readonly groups: readonly string[];
};
/** The words in table order. The model never sees a meaning. */
export type WordSet = {
  readonly words: readonly SetWord[];
  readonly spares: readonly SpareMeaning[];
};
```

- **`wordDueAt(state, key, tz): number | null`**, null for a new word. It is the latest of `lastAt + WORD_GAP_MS`; the start of the local day `lastDay` + 1 (`lastDay` + `WORD_KNOWN_DAYS` for `known`); and, for a learned word, `lastAt` + its stability × `intervalFactor(RETENTION)` days − `horizonMs(state)`. `RETENTION` is fixed here: the pressure of the kana reviews does not raise it. `isWordDue(state, key, clock)` compares it with `now`, and `nextCheckDay(state, key, tz)` is its local day.
- **`isAvailable(state, word)`:** every kana learned and every rule introduced. **`isMastered(word: WordState)`:** learned, with a stability of at least `MASTERED_STABILITY_DAYS`, as a kana.
- **`heldTexts(state, set, clock): ReadonlySet<string>`:** both spellings of every word that is `known`, `learning` or due. The other spelling has the same meaning, so it would give the answer too.
- **`wordOutline(state, set, { clock, track }): WordOutline`** = `{ reviews, fresh, more, nextDay }`: the due words, at most `SESSION_TASKS`; the new words that fit beside them; the due words beyond the session; the first check day of all words in the state, null with none. `fresh` is the length of `newWords`, which plays the choice of D6 on a copy of the counts, each word taken as `learning`, so it never promises more than the session has.

### D6. The plan of a word session

`createWordPlan({ set, track, rng, tz })` in `packages/model/src/word-plan.ts`, exported by `@nekotype/model/session` only; the group `session-plan` of `vite.config.ts` takes the file. It ports `word-rules.ts` onto the fold's state, which it reads at each call and never keeps.

```ts
export type MeaningQuestion = {
  /** Four, shuffled. */
  readonly options: readonly MeaningKey[];
  readonly right: number;
};
export type WordPlanTask =
  | {
      readonly kind: 'new' | 'check' | 'again';
      readonly word: SetWord;
      readonly question: MeaningQuestion;
    }
  | {
      readonly kind: 'recall';
      readonly key: LearnKanaKey;
      readonly review: false;
      readonly round: true;
    };
export type WordOutcome = 'right' | 'wrong' | 'unknown' | 'shown' | 'misread';
export type WordRoundItem =
  | { readonly kind: 'kana'; readonly key: LearnKanaKey }
  | { readonly kind: 'new' | 'missed'; readonly word: SetWord };
export interface WordPlan {
  next(state: ModelState, now: number): WordPlanTask | null;
  /** Once per task of the session, after its events are folded; `wrong`: the kana read wrong. */
  record(outcome: WordOutcome, wrong: readonly LearnKanaKey[]): void;
  readonly count: number;
  /** The tasks of the session as it stands: given, queued and the new words expected. */
  size(state: ModelState, now: number): number;
  readonly round: readonly WordRoundItem[] | null;
  readonly roundCount: number;
  /** A hint may name this word: it is introduced, and no check of it is to come. */
  mayName(state: ModelState, key: WordKey): boolean;
}
```

The rules are those of the spec, and where it leaves a choice, those of `word-rules.ts`:

- **The queue** is made at the first `next`: the due words by predicted recall, the lowest first (0 without a memory), at most `SESSION_TASKS`. A queued word whose check a pull brought is dropped: its `lastAt` has changed and it is no longer due. One that has not changed stays, although the first answer of a sitting adds a gap and may shorten the look-ahead by which it was due. A due word is asked also when a kana of it has gone back to learning.
- **New words** stand after every `step` checks, `step` = max(1, ⌈queue ÷ (limit of the day + 1)⌉), and one after another once the queue is empty, while the tasks given and queued are under `SESSION_TASKS`. The limits read `newDay` and `phase` of the set's words, so they hold over sessions and devices.
- **The choice of a new word:** the first available one in table order, of the selected track, then of the other, that shares no group with a word in `learning`. A `known` word does not hold its group: nothing is being learned there.
- **A misread check** goes to the end of the queue once, if a task is left for it.
- **The size** counts the new word on the screen as introduced. Besides a misread word, a word said to be known makes it grow, and so does a check that frees a place.
- **The options:** the pool, the ranks and the confused meanings first, as `distractors` of `word-rules.ts`.
- **The round:** the wrong kana, at most `ROUND_MAX`; the words introduced in the session, but not those `known`; the words with a wrong or unknown answer to a check, at most `ROUND_MAX`. Its options are drawn when the question is given.

**The simulator** runs this plan on the production fold: `policies/word-session.ts` emits `words`, `intro` and `meaning` and counts from the fold's state, and `heldTexts` goes to the kana session. `word-rules.ts`, `WordRules` and the part `rules` of `p13` go; their figures stay in the [research note](../research/2026-12-22-p13-word-meanings.md). The tests of `meanings.test.ts` on the rules move to the model's.

### D7. The chunk of the set

`packages/content/src/word-set.ts` builds `kana-words.json` in `apps/web/src/entities/prompt/content/` from the two tables, and `generate --set` builds it alone, without `.cache/`, keeping the other committed chunks as `--strokes` does.

```ts
type Texts = { en: string; ru: string };
type KanaWordsChunk = {
  words: {
    text: string;
    also?: string;
    class: WordClass; // every katakana word: `noun`
    meaning: Texts;
    hint?: Partial<Texts>;
    /** The words of the set each hint names, by main spelling. */
    names?: { en?: string[]; ru?: string[] };
    groups: string[];
  }[];
  spares: { id: string; script: Track; class: WordClass; meaning: Texts; groups: string[] }[];
};
```

- **A named word** is a run of kana in the hint that is a main or other spelling of another word of the set.
- **The build fails** on: a cell it cannot read; a main spelling, other spelling or `id` given twice; a main spelling that `wordEntry` would reject; a spelling that is in no word chunk; an other spelling that is not the main one in the other script; an `id` outside `[a-z0-9-]` or over 32 characters; two rows of one script and class without a common group with the same meaning in one language (whole wordings, as `meanings.test.ts` compares them; そっと and `be-careful` share one and never meet in a question); a word with fewer than 3 spare meanings of its script and class that share no group with it or with each other.
- **The manifest** counts `kana-words` and `spare-meanings`; `contentVersion` includes the chunk.
- **A test** builds the chunk from the tables and compares it with the committed file, so CI sees a table changed without `generate --set`.

### D8. The meaning a word shows

In `entities/prompt`, on no path of the first load:

- **`model/word-set.ts`:** `loadWordSet(): Promise<LoadedSet>`, one request, not kept after a failure. `LoadedSet` = `{ set: WordSet; byText: ReadonlyMap<string, SetItem>; byKey: ReadonlyMap<MeaningKey, SetItem> }`; `byText` has both spellings. `SetItem` = `{ key, text, also, meaning, hint, names }`; `text` and `also` are null for a spare meaning.
- **`IndexedWord` and `WordItem` gain `set: SetItem | null`.** `loadWordIndex` waits for the set too. An index built without it, after a failure, shows the dictionary's meanings and is not kept.
- **`lib/meaning.ts`:** `shownMeaning(word, locale)` gives `{ text, short, lang, foreign }`. A word of the set has its own meaning in the language of the interface, `short` the same; any other the dictionary's in English, `foreign` when the interface is not in English.
- **Where it is used:** the word's last screen, the reading session and its end, the card, the report dialog, every list of tiles. `WordTile` gains `lang` and `whole`: up to four lines instead of two.
- **`англ.`** stands after a foreign meaning in a task and on the card. `shared/ui/word-tiles.tsx` stays without strings: `MeaningsNote` in `entities/prompt/ui` gives the line over a list from its words, once per section (`words by row` has one, not one a row).

### D9. The words the kana session leaves

- `SessionPlanDeps` gains `held?: ReadonlySet<string>`. A held word is never given, in any place: the slot, the closing word, the example of a rule, "find the error". It still counts for `WORDS_START`, so words do not vanish from the kana session because some are being learned.
- `openSession` computes `heldTexts` once, when the session opens. `openReading` leaves the held words out, and `read words` counts the rest.
- A set that does not load holds nothing: the kana session starts as before P13.

### D10. The store

`entities/learn/model/learn-store.ts`:

- **`startWords()`** marks a word session and tells the `onSessionStart` listeners, as `startSession` does. The first event writes `words` before itself. `endSession()` writes no event for it. A second `startSession` or `startWords` drops a mark without an event, as today.
- **`introduce(key)`** also takes a `WordKey`.
- **`recordMeaning({ key, q, a, ms, wrong })`** writes one `meaning` event; `ms` is rounded and capped at `ANSWER_TIME_CAP_MS`.
- **`startSnap`** stays the state before the last `start`.
- `entities/learn/lib/day.ts` gives `wordClock(now): WordClock` with the zone of the device.

### D11. The core of a word session

`createLearnSession` gains a fourth mode, `startWords(kit: WordKit)`. What only a word session needs is a chunk of its own, `session-words` (`ui/session-words.tsx`, which exports the kit and the end page): the runtime loads it by `loadWords()`, as `loadTestResult` is loaded, and `prefetchSessionRuntime` fetches it. `openWords(): Promise<{ session: LearnSession; kit: WordKit } | null>` waits for the chunk, the set and the word items of the tracks with a kana introduced; null when one of them fails. The page then calls `session.startWords(kit)`.

- **`WordKit`** = `{ plan: WordPlan; build(task, ctx): BuiltTask; end(input): WordsEnd }`, made anew for each session; the core imports its types only. `build` stands in `model/meaning.ts`: the reading is a stream of `stream.ts` with a record of its own, the question a pick of four.
- **One number, two steps.** `Judged` gains `then?: BuiltTask`, shown under the same number after the screens of the answer, at once when there are none. `second?: BuiltTask` is what `session.second()` shows. `outcome?: WordOutcome` goes to `plan.record` with the kana read wrong in the task.
- **`TaskView`:** `word` gains `use: 'read' | 'new' | 'check'`, its caption; `meaning` is new: `{ kind: 'meaning', n, round, text, tokens, reading, options, right }`, the options as `SetItem`s, so that the screen looks nothing up in the set.
- **`WordScreen`** gains `new` (read right, two actions), `later` (a check read wrong) and `meaning` (`{ marks, word: SetItem, chosen: SetItem | null, hint, item }`: the word with its meaning, beside the meaning chosen when there is one; `item` is what a report names).
- **A new word.** Read without an error, the screen `new` waits: `advance()` shows `meaning`, `second()` the question with `q` `known`. A slip is no error. Read with a wrong kana or a rule error, the screens of the errors come first, then `meaning`, and `known` is not offered. The `intro` event is written when `meaning` shows, in the deferred callback: a word left before that stays new.
- **A check.** With a kana read wrong, its screens and `later`, outcome `misread`. With an error in っ or ー alone, the screen of the rule, then the question. Else the question at once, without `ANSWER_PAUSE_MS`.
- **The question** takes `1`–`4`, a click or Esc (`unknown`), and nothing in its first `MEANING_GUARD_MS` = 400 ms: a double tap or a held key belongs to the screen before. Right is held `ANSWER_PAUSE_MS`; wrong and unknown wait. The event is written in the deferred callback, as every answer.
- **The tick** is `miss` after a reading with an error or a wrong meaning, not after `unknown`.
- **`session.total`** is `plan.size` when a task is shown and when an answer is recorded: it grows when a misread word comes back, and it may drop when a failed word takes the place of a new one.
- **The promise** of the round stands after a wrong or unknown answer to a check that has a place in it: `session.promise` with the word.
- **The hint:** `hint` of the screen holds, by language, the hints whose named words `plan.mayName` all allows; the screen takes that of the interface.
- **Leaving** goes home, as from a kana session; what is recorded stays. A session that has no first task stays in the phase `idle`, without a change of it, so the page goes home itself after `startWords`: a pull may have taken the task between the home and the start. After the last question: `endSession`, `requestSync`, the phase `words` and the signal `words: ReadonlySignal<WordsEnd | null>`.

The key `1` calls `second()` in the phase `waiting` on the screen `new` (`use-session-input.ts`), a repeat never.

### D12. The screens of a word session

By design decisions 226–232 and the README of `KanaTask` in the design export; the API is that of 244 (`session.kind: 'words'`, `options.meaning`, `quietCaption`, `second`; `OptionCard` `meaning` and `caption`; `KanaWord` `meaningLang` and `meaningDim`).

- The props of the new states stand in `ui/session-meaning.tsx`, in the runtime; the strings in the part `session`, as `words.*` (`words.count` is `14 words`, which the end page can use). `session.ofWords` tells the screen that a word session runs.
- The page gets the end page by `wordsEndScreen()` of the runtime, set when `loadWords` brings the chunk.
- **The round's screen** is a `break` with `of: 'words'` and the plan's `round` in `items`. Its title: only new words, only kana, only missed words, kana and missed words, or, for new words with anything else, `new words and errors`; one word alone has the singular.
- **`report a problem`** names the item of the word chunk, `w:<script>:<reading>`, as today.
- A keystroke renders nothing: the question and its marks are drawn at the answer's one render, as a choice.

### D13. The end of a word session

`lib/words-end.ts` makes `WordsEnd`, `ui/session-words-end.tsx` draws it (design decisions 233, 234), both in `session-words`. It is kept in memory only.

- **`checked`:** the words whose meaning was asked in a check, each once. A word only misread, an introduction and the round do not count.
- **`errors`:** each word once, with the meaning chosen at its last error, null when that was `I don't know`, from the checks, `I already know it` and the round, in the order of the first error.
- **`introduced`:** new at the start of the session and in the state at its end. **`learned`:** not learned at the start, learned at the end.
- **`waiting`:** `reviews + more` of `wordOutline` after the session; with 0, the next check from `nextDay`: `today` (a check the 6 hours still hold back), `tomorrow`, or a day and a month. `no errors` only with a word checked, no kana and no meaning wrong and no `I don't know`.
- **The milestone:** with `learned` words of the set at the end, `n` = the greatest multiple of `WORDS_MILESTONE` in it, shown when `n` > `wordsBest`; the whole set when every word is learned and `wordsBest` is below its size, in place of the number.
- The only action is `go home`, on Enter.

### D14. The home

`model/words-now.ts` holds what `/` and the summary know of the words:

```ts
export type WordsNow =
  | { readonly kind: 'loading' | 'failed' }
  /** No word of the set in the state, and none available. */
  | { readonly kind: 'none' }
  | { readonly kind: 'due'; readonly reviews: number; readonly fresh: number }
  | { readonly kind: 'done'; readonly nextDay: number };
```

`createWordsNow` reads the live state and the set, and computes again at a publish of the view, a change of the track and each re-plan of the home; `retry()` loads the set again. It comes with the home's panels; until then the state is `loading`, and when they fail to load it is `failed`, whose `retry` asks for the panels. Its second signal `held` has the texts the tiles leave out.

- **The row** `learn words` and its states are panels (`ui/home/panels/learn-words.tsx`), given to `HomeAction` and `FirstVisit` as elements, as `readOffer` is.
- **While loading** the row keeps its place only when the view has a word in the state. Else it appears when the set is there.
- **The main action.** With a task for the kana, `continue`. With none and `due`, `learn words`, its numbers in place of the reason, and `start katakana` second. With none and `done`, `none` or `failed`, the sleeping cat, `nothing to review now` and `read words` as today. With none and `loading` the place is held and nothing takes the focus.
- **The next review** without a task: the day alone when `nextDay` is not after the day of the kana's review.
- **`failed`** goes to the notice line with `retry`, after the errors of the store and of the session code and before the sign-in notices; not on the very first visit, which has no words yet.
- **The focus** goes to the main action when it is known and when it changes, but is not taken from another part of the page.
- **The prefetch** on idle takes the word chunks of every track with an introduced kana, not of the selected one alone: a word session asks for both.
- **The tiles** of `words you can read now` leave out `heldTexts`; the number counts them. With every word held the block is left out, and `and N more` counts every word without a tile.
- **`onWords`** of the page focuses the hidden field inside the click, loads and starts, as `startReading` does, and goes home when the phase is still `idle` after `startWords`. A failure is `route.loadError`.
- `words` in the outline of the kana session becomes `words to read`.

### D15. The summary and the katakana suggestion

- `SummaryModel` gains `words: ReadonlySignal<WordsNow>`. With `due`, `learn words` is the main action, on Enter, with its numbers; `continue` and `home` follow. With nothing for the kana there is no `continue`, and the next review stands under the buttons (design decision 236). In any other state the summary is as today.
- The words are a `createWordsNow` of the summary's own, which `refresh` computes again when the page is visible again, with the reason. `learn words` appears once the chunk of the summary panel, which brings the part `home`, is in: until then, and after its failure, the summary is as without words.
- The suggestion says how many words katakana opens and how many of them are of the set (the set's katakana words), both or, without the set, the first alone.

### D16. "Progress"

`pages/progress/ui/word-set.tsx`, a chunk of its own with the part `progress`, loaded with the page (design decisions 238–240):

- It stands between the table's test entry and the statistics. What follows the table waits until the chunk and the set have loaded or failed, so nothing jumps; after a failure the section is left out.
- **`being learned`:** `known` first, then by `right` from 3 to 0, then by the next check, then table order. **`learned`:** by the next check, then table order. **`not started`:** the words the learner can read (`readableFrom`), then `need more kana`, each in table order. A folded row renders no word.
- `model/memory.ts` remembers the folds per state while the tab lives.
- The word indexes of both tracks load with the set, so that the switch of the track moves nothing.
- A tile opens the card of the word.

### D17. The word card

Design decision 241. `lib/word-state-lines.ts` of `features/word-card` gives the lines from `IndexedWord.set`, the live model state (the date of a check needs more than `LearnView.words`) and `wordClock`:

- the hint, always; else the other spelling; both on two lines when there are both;
- the card of the other spelling has the state of the main one and the line `the same word as バカ`;
- the date of the next check is `tomorrow` or a day and a month; `check due` when it is due;
- a word outside the set has none of it.

### D18. Texts, totals and sources

Design decisions 242 and 243: `kana sessions started` and `finished` in the totals of "Progress", the two rows of `/about` after JMdict, and their credit in `packages/content/sources.json` where the pipeline has one.

## 4. Design

Approved and exported (#372): decisions 226–244 in [`decisions.md`](../design/source/decisions.md), with the session in [`README.md`](../design/source/README.md) and the components beside it. The cards name the decisions of their screens. Texts in both languages are copied from there exactly.

## 5. Rules of the phase

- **Who builds what.** A strong model takes PRs 1–3 and 6–8, where a mistake reaches stored data, the model or the hot path, PR 10, where the main action and the focus change, and PR 14. A weaker model takes 4, 5, 9 and 11–13, whose decisions the plan holds in full.
- **Reviews** before the push are in the table of §7, each in a fresh context ([`AGENTS.md`](../../AGENTS.md), "Git workflow").
- **Nothing of P13 is on `/` before PR 10:** every merge deploys to production, and a word session logs events that stay. PRs 1–9 leave the app as it is, but for the meanings of PR 5.
- **The simulator.** PRs 2, 3 and 6 put the output of `p9`, `p11` and `p13` into the description, before and after. A line that is no longer met stops the pull request.
- **The first load** gets nothing of P13 but the places of the home and their wiring; the rules for chunks are in the [research note](../research/2026-12-21-initial-js.md#7-rules-for-p13-and-p15). Every pull request that touches `apps/web` gives the budgets before and after.
- **Spec:** `learning-words.md` says "All of it is planned (P13)". Each pull request takes "planned" from what it built, and its card names the other files it changes.

## 6. Maintainer's manual steps

### M1. Every device synced before format 6

On every device where you are signed in, open production, wait for `synced` and tick the device in PR 1's checklist. A device used as a guest loses its data in the reset. Then mark PR 1 ready and merge it. After the deployment open production on each device and check that `/progress` shows your kana. Blocks the merge of PR 1.

### M2. The output of the simulator

Read the tables in the descriptions of PRs 2, 3 and 6, and agree or say what to change. Blocks the merge of each.

### M3. A word session by hand

After PR 11 is deployed: learn words on a desktop from the keyboard alone, on a phone, and once with a screen reader, on two days in a row, so that checks come due. Write what is wrong into the chat. Blocks PR 14.

## 7. Pull requests

| PR  | Branch                        | Depends on                | Executor | Review before the push (§5) |
| --- | ----------------------------- | ------------------------- | -------- | --------------------------- |
| 1   | `p13-01-log-format-6`         | M1 before the merge       | strong   | `/code-review high`         |
| 2   | `p13-02-word-state`           | PR 1, M2 before the merge | strong   | `/code-review high`         |
| 3   | `p13-03-word-plan`            | PR 2, M2 before the merge | strong   | `/code-review high`         |
| 4   | `p13-04-set-chunk`            | nothing                   | weaker   | `/code-review medium`       |
| 5   | `p13-05-meanings`             | PR 4                      | weaker   | `/code-review medium`       |
| 6   | `p13-06-store-and-held-words` | PR 3, PR 5, M2            | strong   | `/code-review high`         |
| 7   | `p13-07-word-session`         | PR 6                      | strong   | `/code-review high`         |
| 8   | `p13-08-word-screens`         | PR 7                      | strong   | `/code-review medium`       |
| 9   | `p13-09-words-end`            | PR 8                      | weaker   | `/code-review medium`       |
| 10  | `p13-10-home`                 | PR 9                      | strong   | `/code-review high`         |
| 11  | `p13-11-summary`              | PR 10                     | weaker   | `/code-review medium`       |
| 12  | `p13-12-progress`             | PR 6                      | weaker   | `/code-review medium`       |
| 13  | `p13-13-word-card`            | PR 6                      | weaker   | `/code-review medium`       |
| 14  | `p13-14-close`                | PRs 11, 12, 13, M3        | strong   | none                        |

PRs 1 and 4 can start at once; 12 and 13 can go beside 7–11.

### PR 1 — Log format 6

- **Branch:** `p13-01-log-format-6`. **Depends on:** nothing; M1 before the merge.
- **Goal:** D2. The fold counts the new events as `ignored` until PR 2.
- **Done when:**
  - unit tests: each new event goes through `encodePage` and `decodePage` unchanged; `isLogPage` rejects every bad form of D2; a page of format 5 is valid; the server answers 400 to `v: 5` and stores a batch with the new events; the schema test expects 10;
  - the digests of `fold.digest.test.ts` do not change; the simulator's modes that made word items are gone;
  - preview: a kana session is recorded and synced as before.
- **Spec:** ADR 139 with its index row, the Status of ADR 137, an A-item; metrics.md ("Data model"), storage-sync.md, backend.md; `docs/architecture/model.md` and `sync.md`.
- **Size:** about 550 lines.

### PR 2 — The state of a word

- **Branch:** `p13-02-word-state`. **Depends on:** PR 1; M2 before the merge.
- **Goal:** D3, D4 and `word-state.ts` of D5 without `wordOutline`.
- **Done when:**
  - unit tests: every cell of the table of D4 and every answer in every phase; a second check on one day or within 6 hours moves nothing, also across midnight and from a second device; the order of two devices' events does not matter; `snapshot` and `clone` keep the words; `wordsBest`;
  - unit tests of the clock: a day of words alone gives its gap and no sitting; words after kana leave `taskMs`, the sitting and the forecast as without them; a test between them keeps its rule;
  - the digests do not change; `e2e:latency` (the cost of the fold) before and after;
  - the output of `p9`, `p11` and `p13`.
- **Spec:** metrics.md ("Data model"), learning.md ("Forecast": the habits), learning-words.md ("Learning a word", "The memory of a meaning"); `docs/architecture/model.md`.
- **Size:** about 800 lines.

### PR 3 — The plan of a word session

- **Branch:** `p13-03-word-plan`. **Depends on:** PR 2; M2 before the merge.
- **Goal:** D5 (`wordOutline`) and D6; the simulator on them.
- **Done when:**
  - unit tests, those of `meanings.test.ts` on the rules moved here: the queue and the places of the new words; both limits, over two sessions of a day and after a failed learned word; groups; the misread word once and within 30; the round; no option of a common group, of another class or script, or of a word still to be checked; two of three not learned; `size` and `wordOutline` against a whole session played without an error;
  - `sim run p13` meets its 36 lines on the production code (acceptance: the simulator's lines; something to do every day until the set is learned), and `p9` its own (acceptance: the kana session);
  - the home does not load the plan: `word-plan.ts` is in the chunk `session-plan`, which `check-budget.mjs` keeps out of the first load, the routes and the model.
- **Spec:** learning-words.md: a `known` word does not hold its group; `docs/architecture/model-plans.md`; the README of the simulator.
- **Size:** about 900 lines, a third of them removed.

### PR 4 — The chunk of the set

- **Branch:** `p13-04-set-chunk`. **Depends on:** nothing.
- **Goal:** D1 and D7.
- **Done when:**
  - unit tests: each failure of D7 on a small table; the words a hint names, with its own word and a word outside the set left out; the committed chunk equals the one built from the tables (acceptance: no question has two right options, with the groups of PR 3);
  - `generate --set` run twice gives the same bytes, and only `kana-words.json` and `manifest.json` change;
  - `pnpm --filter @nekotype/web run fonts` changes nothing; the budget script lists the chunk under 40 KB.
- **Spec:** content.md (the chunks, the checks, the command), content-selection.md; the README of `packages/content`.
- **Size:** about 450 lines without the generated files.

### PR 5 — Meanings in two languages

- **Branch:** `p13-05-meanings`. **Depends on:** PR 4.
- **Goal:** D8. **Design:** 242.
- **Done when:**
  - unit tests: the reader rejects a chunk of another shape; `shownMeaning` for both spellings, a word outside the set and both languages; an index without the set is not kept; the three states of `MeaningsNote`; `lang` of every meaning on the screen;
  - preview, in Russian: in a session and on the card バカ has a Russian meaning, a word outside the set an English one with `англ.`; the list on `/` says it once; in English nothing is marked.
- **Spec:** learning-tasks.md ("Words"), learning-home.md, learning-session.md ("A reading session"), progress.md (the lists and the card); `docs/architecture/entities.md`.
- **Size:** about 650 lines.

### PR 6 — The store and the words left alone

- **Branch:** `p13-06-store-and-held-words`. **Depends on:** PR 3, PR 5; M2 before the merge.
- **Goal:** D9 and D10.
- **Done when:**
  - unit tests of the store: `words` comes with the first event and at its `at`; a word session left before it writes nothing; it writes no `start` or `end`, and `startSnapshot` stays; a meaning event survives a reload; two tabs share no `n`;
  - unit tests of the plan and the runtime: a held word is in no place of a kana session or a reading session, its other spelling neither; it counts for `WORDS_START`; without the set nothing is held;
  - `p9` meets its lines; `p13` runs with `held` (acceptance: the kana session but for its held words);
  - preview: a kana session and a reading session as before.
- **Spec:** learning-session.md ("The session plan", "A reading session"), learning-words.md (the other spelling is held too); `docs/architecture/entities.md`.
- **Size:** about 600 lines.

### PR 7 — The core of a word session

- **Branch:** `p13-07-word-session`. **Depends on:** PR 6.
- **Goal:** D11 and `lib/words-end.ts` of D13, without a way to open it.
- **Done when:**
  - unit tests with a fake store and scheduler: every path of a new word and of a check, with the events it writes, in order; a word left before its meaning stays new; `known` right, wrong and unknown; the guard of a question; a rule error alone; a word misread twice; the round with each of its parts; the hint that waits for the word it names; the total; the end's data, the milestone once and the whole set;
  - a session of 30 tasks played by a random learner ends, and its log folds to the state on screen (as `simulation.test.ts`);
  - the kana session, the test and the reading session keep their tests unchanged;
  - `e2e:latency` before and after.
- **Spec:** learning-words.md ("The word session", "Learning a word"); frontend.md (the chunk `session-words`); `docs/architecture/learn-session.md`.
- **Size:** about 900 lines.

### PR 8 — The screens of a word session

- **Branch:** `p13-08-word-screens`. **Depends on:** PR 7.
- **Goal:** D12. **Design:** 226–232, 244.
- **Done when:**
  - unit tests: the text, the marks, the actions and the screen reader's line of every row of the table in the README of `KanaTask`; key `1` and both touch buttons at an introduction; Esc and the button at a question; a keystroke renders no component; the five titles of the round, and one task;
  - each state at 360 × 640 fits 280px over the keyboard, and at 1280 matches the design, checked locally with `/verify` through a temporary entry that is not committed; screenshots in the description;
  - preview: a kana session looks as before.
- **Spec:** learning-words.md ("Screens"); `docs/architecture/learn-screens.md`.
- **Size:** about 850 lines.

### PR 9 — The end of a word session

- **Branch:** `p13-09-words-end`. **Depends on:** PR 8.
- **Goal:** the page of D13. **Design:** 233, 234, 242.
- **Done when:** unit tests: nothing to list; no errors; words waiting; each list and a word in two of them; an error with a meaning chosen and after `I don't know`; 25, 50 and the whole set; Russian plurals; Enter goes home, not from a tile or a dialog. Screenshots at both widths, as in PR 8.
- **Spec:** learning-words.md ("Screens").
- **Size:** about 500 lines.

### PR 10 — The home

- **Branch:** `p13-10-home`. **Depends on:** PR 9.
- **Goal:** D14: the word session opens. **Design:** 235–237.
- **Done when:**
  - unit tests: every pair of the kana's reason and `WordsNow`: what stands, what Enter does, where the focus goes, also when the words load after the kana; the notice and `retry`; the next review with and without an hour; the tiles without held words and their number;
  - e2e `words.spec.ts` on a seeded log: from `/` through a new word, a check, a wrong meaning, the round and the end back to `/`, by keyboard alone (acceptance: the keyboard), and again offline after the prefetch; the numbers of the row equal the tasks of the session;
  - `home.spec.ts`, `home-cost.spec.ts` and the budgets before and after;
  - preview: learn 3 words, come back the next day, check them.
- **Spec:** learning-home.md ("`/` screen"), navigation.md ("Back" in a word session), frontend.md (loading); `docs/architecture/learn-screens.md` and `pages.md`; the features in `README.md`.
- **Size:** about 900 lines.

### PR 11 — After a kana session, and katakana

- **Branch:** `p13-11-summary`. **Depends on:** PR 10.
- **Goal:** D15. **Design:** 236, 237.
- **Done when:** unit tests: the actions and Enter in each state of the words and the kana; a set that fails leaves the summary as it was; the suggestion with and without the set. Preview: a kana session leads into the words with one Enter, and the end of the words home.
- **Spec:** learning-home.md ("Session summary", the suggestion).
- **Size:** about 350 lines.

### PR 12 — "Progress"

- **Branch:** `p13-12-progress`. **Depends on:** PR 6.
- **Goal:** D16 and the totals of D18. **Design:** 238–240, 243.
- **Done when:** unit tests: the order in each row; an empty row and a failed set left out; ticks and their text for a screen reader; `known` and due words; the numbers of both tracks; the folds remembered; nothing after the table is drawn before the set has settled. Preview: the section with words of each state, at both widths.
- **Spec:** progress.md, metrics.md ("Screens"); `docs/architecture/pages.md`.
- **Size:** about 650 lines.

### PR 13 — The word card and the sources

- **Branch:** `p13-13-word-card`. **Depends on:** PR 6.
- **Goal:** D17 and `/about` of D18. **Design:** 241, 243.
- **Done when:** unit tests: each state with its line; the hint and the other spelling; the card of the other spelling; a word outside the set as before; `/about` names both sources (acceptance: the credit). Preview: the cards of バカ, ばか and a word outside the set.
- **Spec:** progress.md ("The word card"), content.md ("Sources").
- **Size:** about 400 lines.

### PR 14 — Close P13

- **Branch:** `p13-14-close`. **Depends on:** PRs 11, 12 and 13, M3.
- **Goal:** the [closing list](../guides/phase-plans.md#the-closing-pull-request), and what M3 found.
- **Done when:**
  - every acceptance item has its test or check in the description: `p9` and `p13` run once more, the screen reader by M3;
  - the design system is compared with the code, and what differs is listed;
  - learning-words.md says nothing "planned" but the figure of real learners' first checks, which stays open.
- **Spec:** phases.md, `docs/history/p13.md` and `budgets.md`, open-items.md, decisions.md.
- **Size:** about 400 lines.

## 8. Risks

- **A format of the log stays for good.** Until the release a reset is allowed, but the rows in D1 remain. So the event holds the answer and never what the rules make of it: counts, days and grades are computed in the fold and can change later.
- **The simulator and the app could drift apart.** They run one plan and one fold from PR 3 on. Where the port differs from `word-rules.ts` on purpose (the clock of D3, `held` counted for `WORDS_START`), the tables of PRs 2, 3 and 6 show the effect.
- **The memory of a meaning is a guess of the simulator.** The first checks of real learners are the figure to compare it with; the events hold what that needs.
- **A meaning seen before its check** makes the word look learned. The kana session, the reading session and the tiles of `/` leave held words out. The kana details, `words by row` and the card show them: there the learner looks the word up on purpose.
- **The session runtime is near its budget** (20.82 of 25 KB). The kit and the end are a chunk of their own; if the runtime still passes the line, the executor of PR 7 or 8 stops and asks.
- **The home gets a second action,** and its main action depends on a chunk that comes late. PR 10 tests every order of arrival, so that Enter never starts something other than what the screen shows.
