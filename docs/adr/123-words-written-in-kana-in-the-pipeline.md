# ADR 123: Words Written in Kana in the Content Pipeline

- **Status:** In force.
- **Context:** [ADR 116](116-words-written-in-kana-and-varied-tasks-in-p9.md), point 2, replaced "N5–N4 by reading" with one rule for words written in kana. The [research of part 1](../research/2026-11-27-p9-words-content.md) measured it with a script (`proposed` in `packages/sim/scripts/p9-jmdict.py`): 1,077 hiragana and 828 katakana readings. The script looks for grammar tags as substrings of their English descriptions, so "nouns which may take the genitive case particle 'no'" (`adj-no`) and "adverb taking the 'to' particle" (`adv-to`) counted as particles. That left out 8 readings that are not grammar (ふわり, ぽかん, ドドン, メイン, いくつか, おなじみ, これまで, あれだけ). The maintainer decided on 2026-11-29 that neither tag is grammar.
- **Decision:**
  1. **The rule is ported** to `selectKanaWords` of `packages/content/src/words.ts`, applied to the pinned `JMdict.gz`. It compares tags by entity name, and `adj-no` and `adv-to` are not grammar. It selects 1,083 hiragana and 830 katakana readings: the readings of the script with its grammar check made exact. A name is read from the `misc` tags of the first sense, where JMdict marks it; the script looked at the parts of speech, which hold no name, and no selected word has a name tag either way. [content.md](../spec/content.md), "Words", lists every tag.
  2. **The learnable filter:** a reading that the engine's `readingTokens` cannot read is left out.
  3. **The exclusion list** `packages/content/word-exclusions.json` is part of the pipeline, applied after the rule, one row per entry and reading, each with its reason. It is reviewed like code; no chunk is edited by hand.
  4. **A sample** of 100 words of each script, `packages/content/audit-words.md`, is generated and committed with the list. The maintainer reads it before a change of the rule, the list or the JMdict file is merged.
  5. **Items are sorted by reading** in code-point order, because the selection has no order of its own.
  6. **The JLPT lists select no words.** They stay for the vocabulary filter of phrases. The fallback selection by priority rank, used only without a JLPT mapping, is removed.
- **Justification:** A tag compared by name means what JMdict means by it, whatever words its description holds. The list handles single words that no tag marks, and keeps each choice visible with its reason; a whole class of unfit words would be a change of the rule instead. An order by reading does not move when an entry is added to the dictionary.
- **Rejected alternatives:**
  - _The script's substring check, with 1,077 and 828 readings:_ the rule would leave out ordinary words such as メイン and ふわり by an accident of two descriptions.
  - _Keeping `exp` grammar when only `adj-no` stands beside it:_ the rule asks for all parts of speech to be grammar, and `adj-no` is not.
  - _Editing the chunks:_ D19.
- **Consequences:** [content.md](../spec/content.md), "Words", the word chunks and `contentVersion` change. The hiragana chunk is 24 KB gzip and the katakana chunk 17 KB, within 40 KB. The research scripts of `packages/sim` that read the committed hiragana chunk now read these words; the numbers of the research notes are those of content version `098be8bfd536`. Nothing in `apps/web` imports the chunks yet.
