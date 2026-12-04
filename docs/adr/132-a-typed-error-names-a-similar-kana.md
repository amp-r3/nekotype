# ADR 132: A Typed Error Names the Similar Kana Its First Key Starts

- **Context:**
  - A typed answer names the kana it was mistaken for (P7 plan, D18; [Learning](../spec/learning.md), "Recall"): the accepted prefix plus the first rejected key, when that is a whole spelling of exactly one kana of the track. [ADR 117](117-grades-of-the-p9-task-types.md), as [ADR 118](118-the-p9-planner.md), point 5, and [ADR 127](127-the-model-on-the-production-plan.md), point 4, amend it, spares a slip: one rejected key that named no kana, and no reveal, is "hard", without a confusion.
  - The engine rejects a wrong key at once, so a kana of another row is never typed in full. ね read as れ is `r`, rejected; `r` is no whole spelling, so it names no kana. Typed on as `ne` it is a slip ("hard"); as `re`, two rejected keys, it is "again", but still without a confusion. The same holds for the classic pairs of the engine's table of similar kana that do not share their first letter: ね/れ/わ, さ/ち, ぬ/め, シ/ツ, ソ/ン.
  - So the confusion matrix hardly learns these pairs from typing, and the contrast task, which needs `WEAK_CONFUSIONS` = 2 confusions, hardly comes for them. `packages/sim` already assumed it does: its learner, when it misses a kana, names a known similar kana half the time, and the production plan logs that as a recall with one rejected key and `wrong` set: "again" with a confusion.
  - A first letter alone would wrongly name a kana for ordinary typos: ね typed `h` is a neighbouring key, not へ, which does not look like ね.
  - On 2026-12-04 the maintainer chose to name the kana through the table of similar pairs only (option b).
- **Decision:**
  1. **A typed error names a similar kana.** When the accepted prefix plus the first rejected key is no whole spelling, it names the kana of the engine's table of similar pairs (47 pairs, `similarKana`) that looks like the kana asked, is introduced (not locked), and has a spelling in the strictness that starts with those letters: ね typed `r` names れ, シ typed `t` ツ, ソ typed `n` ン, さ typed `c` or `t` ち, ぬ typed `m` め. A whole spelling still comes first, as before (し typed `su` names す).
  2. **Two similar kana of one first letter are told apart by the keys after it.** For five kana, two neighbours share their first letter: ツ (`s`: シ, ソ), ン (`s`: ソ, シ), タ (`k`: ク, ケ), メ (`n`: ナ, ノ) and め (`n`: ぬ, ね). The keys rejected right after the first, before any key is accepted, narrow them a letter at a time (ツ typed `so` names ソ). A tie they leave names none: the answer is not guessed. A neighbour not yet introduced is not a candidate, so with one of the two introduced the first key is enough.
  3. **A key no similar kana starts names none:** ね typed `h` is still a slip.
  4. **The grade follows from the rules that stand:** an answer with a named kana is no slip, so it is "again" with a confusion of the pair, with one rejected key or more ([ADR 117](117-grades-of-the-p9-task-types.md); `isSlip`, `eachKanaEffect`). Nothing in `packages/model` changes: no event, format or rule.
  5. **Recalls, builds, the kana of a word and of a fluency run alike:** `namedKana` of `apps/web/src/pages/learn/lib/wrong-kana.ts` serves `model/typed.ts` and the stream's `tokenAnswers`.
- **Justification:**
  - The table is the curated list of kana that look alike, the one the recognition options and the contrast set already read; a key that starts one of them, on the kana that looks like it, is read as that kana far more likely than as a stray finger. A key outside the table stays a slip, so ordinary typos keep their "hard".
  - Only introduced kana: a learner who has never seen れ does not read ね as it, the contrast set takes introduced kana only, and the comparison does not show an unknown kana as "you typed". The simulated learner, too, confuses only kana it knows.
  - The keys after the first settle each of the five ties in the table, and a tie they leave is better left unnamed than charged to a kana the learner may not have meant.
  - The runs of `packages/sim` (`p9`, `p7`) do not change: the simulated learner logs its confusions directly, not through `namedKana`. The app now logs what the simulation already assumed.
- **Rejected alternatives:**
  - _The first letter plus the vowel of the kana asked_ (`r` on ね is `re`): it misses every pair whose vowels differ (シ/ツ, ソ/ン, さ/ち, ぬ/め, ね/わ), and names a kana for any typo (`h` on ね is へ).
  - _Guess one of two neighbours of one first letter:_ a confusion charged to the wrong pair builds a contrast for a pair the learner does not mix up.
  - _Name a neighbour before a whole spelling:_ it would change what a whole spelling has named since P7. One case is left (below).
- **Consequences:**
  - [Learning](../spec/learning.md), "Recall", says how a typed error names a kana; [Pages](../architecture/pages.md) names `namedKana`.
  - Tests: `wrong-kana.test.ts` (every pair above, the ties, typos, introduced kana), `typed.test.ts` (a recall logs the kana, and two such errors bring a contrast on the real store), `typed-answer.test.ts` (a word's kana).
  - In relaxed mode `n` alone is a whole spelling of ん, so め typed `n…` and メ typed `n…` still name ん/ン, as before this ADR, whatever keys follow; in strict mode the keys after `n` tell ぬ from ね and ナ from ノ. Changing that order is a separate decision.
- **Status:** In force.
