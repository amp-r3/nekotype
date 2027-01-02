# Romaji engine contract

Part of the [architecture description](README.md) of the current code.

The romaji engine (`packages/engine/src/matcher/`) is a pure, immutable Non-deterministic Finite Automaton (NFA) evaluator over a **stream of prompts** (spec [Input engine rules](../spec/engine.md)). It does not touch the DOM, timers, or storage, and holds no module-level state: it is created from a kana table. `apps/web/src/pages/learn/lib/prompt/engine.ts` binds it to the app's table (`createEngine(engineTable)`) and re-exports the functions, so the rest of the app imports them from `@/entities/prompt`.

A position is `(token, spelling, offset)` plus the keystroke indices of the path that led to it. A token whose spelling is typed in full is _done_ and waits for the first key of the next token; the spelling's `next` set limits which spellings of that token may follow (this is how a bare `n` is tied to its context). Positions of several readings live side by side, so `hon` in relaxed mode keeps both the bare `n` and the first half of `nn`.

## Public Engine API

```ts
export function createEngine(table: EngineTable): Engine;

type Engine = {
  compile(prompts: readonly PromptItem[], strictness: Strictness): Matcher;
  extend(matcher: Matcher, prompts: readonly PromptItem[]): Matcher; // old states stay valid
  start(matcher: Matcher): MatchState;
  step(matcher: Matcher, state: MatchState, char: string): MatchState | null; // null = rejected
  isComplete(matcher: Matcher, state: MatchState): boolean; // end of the stream reached
  committedPrompts(matcher: Matcher, state: MatchState): number;
  committedTimings(matcher: Matcher, state: MatchState): readonly TokenTiming[];
  settledPrompts(matcher: Matcher, state: MatchState): number; // committed, timings agreed
  extensions(matcher: Matcher, state: MatchState): ReadonlySet<string>;
  view(matcher: Matcher, state: MatchState): EngineView; // live conversion
  errorTarget(matcher: Matcher, state: MatchState): number;
  ruleError(matcher: Matcher, state: MatchState, char: string): boolean; // rejected key: っ or ー
  compact(matcher, state): { m: Matcher; s: MatchState; droppedTokens: number };
  canonical(matcher: Matcher, promptIndex: number): string;
  spellingsFor(key: KanaKey, strictness: Strictness): readonly string[];
  canonicalFor(key: KanaKey): string;
};
```

`createErrorLog()` is a separate pure helper for per-token mistakes and "expected kana → typed character" pairs. `Engine` members are function-typed properties, so they can be destructured. The spec's [API section](../spec/engine.md) is normative; this list only names what the app uses.

- **`step(matcher, state, char)`**: Returns a new `MatchState` if `char` advances at least one position. If rejected, returns `null` without modifying the existing state. The state counts accepted keystrokes only.
- **`committedPrompts`**: Prompts finished in every active position. A prompt ending in ん is not committed until the next key settles whether the ん was a bare `n` or `nn`.
- **`view` and `errorTarget`**: `view` gives the display position for the input field; `errorTarget` charges a rejected key or a hint to the earliest token any position is typing, but never before the prompt on display (D10, A34).
- **`ruleError`** (`matcher/rule-error.ts`): whether a rejected key breaks the rule of っ or ー rather than a kana (spec "Rule errors"). A merged っX token is marked `Token.sokuon`. A session asks it for every rejected key of a word, a rule's introduction or a fluency run (`pages/learn/model/stream.ts`), and `pages/learn/lib/typed-answer.ts` counts the rule errors of an answer.
- **`readingTokens`** (`data/reading.ts`), outside the `Engine`: a reading split into kana, っ and ー as it is read: the content pipeline keeps only words it can split, and the model makes a word's tokens with it (`packages/model/src/words.ts`).
- **`soundOf`, `soundName`, `heardAs`** (`data/sounds.ts`), outside the `Engine`: the name of the file a kana is heard from, and one name for the kana that the ear cannot tell apart (a leading `v` is `b`). Every entry of a row has its `sound` (`SoundedEntry`), the first spelling unless `data/notation.ts` gives another; small kana, ゐ and ゑ have none. `soundName` joins them into the name of a word, っ as `q` and ー as `-`; two words can have one (まま and ママ). The content build copies the files by these names.
- **`kanaOrigins`, `originOf`** (`data/origins.ts`), outside the `Engine`: the kanji a pair of basic kana comes from and the part the katakana kept ([ADR 122](../adr/122-stroke-data-and-origin-kanji-from-kanjivg.md)). The content pipeline draws `origins.json` and `audit-origins.svg` from it; a transfer's introduction reads `origins.json` through `entities/prompt`.
- **`compact`**: Drops the prompts counted by `settledPrompts` and rebases indices; the session calls it after every 20 committed prompts.
- `shouldAbsorb` and the 250 ms absorption window are gone (spec D3): a surplus `n` is resolved by matching the stream.
