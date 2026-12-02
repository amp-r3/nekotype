# ADR 128: Errors and Romaji Inside a Word: the Kana at the Caret, ん as It Must Be Typed, Three Screens at Most

- **Status:** In force.
- **Context:** P9 PR 17 puts words on the session screen. Building it on the shipped words met four cases that the P9 plan (D22, D23) and the design export (decisions 164, 165) leave open or get wrong. The maintainer decided each on 2026-12-02, and point 5 after a review of the pull request the same day.
  - **An error after ん.** The plan charged a rejected key to the engine's `errorTarget`, the earliest token any path is typing ([ADR 030](030-observers-and-compaction-of-the-stream-matcher.md), D10). After `sen` in せんたく that is ん, which one more `n` could still belong to, while the live conversion, and the caret with it, already stands before た. Two wrong keys on た graded ん "again" and brought it back in the round. 61 of the 1,069 hiragana words and 160 of the 821 katakana words have ん inside.
  - **ん that one `n` does not complete.** Learning shows ん as `n` ([ADR 062](062-design-review-of-the-p3-build.md), decision 96). Before a vowel or `y` the engine does not take one `n`, so ぼんやり, ゴールデンウィーク and ノンアルコール could not be typed as Esc showed them, and the learner could not finish the task; in strict mode the same holds for 19 words with ん before the n row.
  - **A wrong kana and a rule error in one word.** The export draws the two apart.
  - **The closing word's screen** is drawn with 5 kana; a session has met 10 to 30, and on a phone with its keyboard `start` was under it from 10.
- **Decision:**
  1. **In a word a rejected key and a reveal belong to the kana the caret stands before**, the token on display (`view().displayedTokens`). `ruleError` is asked only when that is also the `errorTarget`. The engine, D10 and its golden rows do not change: this is the caller's choice, for words and for the fluency run.
  2. **The romaji a word shows can always be typed.** Its reading, the reveal and a rule's example show ん as `n` where the engine takes it and as `nn` elsewhere (`bonnyari`; strict `konnna`), and so does the comparison of a wrong ん on the word's first screen. Outside a word ん stays `n`.
  3. **An error in a word shows a screen for each kind it has:** the first wrong kana, the broken rules, then the word with every mark, its meaning and the promise; at most three.
  4. **Below 640px the kana of the closing word's screen are `jp-cell`** (22px, 24px lines). Up to 18 kana take the height of the export; with about 30 `start` is under the keyboard, and a tap anywhere goes on.
  5. **A missing `n` after ん names no kana.** In strict mode `konna` for こんな is ん by `nn`, then `a` rejected at な. When ん was closed by `nn`, nothing of the next kana is typed and the rejected key continues one of its spellings after `n`, the answer's `wrong` is null: one such key is a slip, and no confusion な → あ is counted. The key still belongs to な (point 1), and a second rejected key makes the answer "again" as anywhere.
- **Justification:**
  - The learner reads the caret. An error charged to another kana than the one it stands before looks like a fault, and it was one: the grade sent back a kana that was typed right.
  - The learner who types `konna` read な; a confusion with あ would be false, and two of them would bring contrast tasks of な and あ.
  - Showing `n` where `n` is not enough leaves no way on but to leave the session.
  - Three screens repeat drawn states, each of which fits 280px; one screen with both errors and a long meaning does not.
- **Consequences:** The romaji of a word is `lib/token-romaji.ts`; a test types every shipped word as shown, in both modes. The rule of the spec for words is in `docs/spec/learning.md` (A56), and `engine.md` points to it. An earlier log has no word events, so nothing is graded anew.
