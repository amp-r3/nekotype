import { describe, expect, it } from 'vitest';
import { intro } from '@nekotype/model/testing';
import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { keysOfTrack } from '@/entities/learn';
import { loadWordIndex } from '@/entities/prompt';
import { T0, statsOfEvents } from '../test-view';
import { WORDS_DETAILS, wordsWithKana } from './words';

const statsOf = (...keys: readonly (LearnKanaKey | RuleKey)[]) =>
  statsOfEvents(keys.map((key, n) => intro(key, { at: T0 + n * 1000 })));

const index = await loadWordIndex('hiragana');
describe('wordsWithKana', () => {
  it('gives only words with the kana whose every kana is introduced', () => {
    const words = wordsWithKana(index, statsOf('hiragana:あ', 'hiragana:い'), 'hiragana:い');
    expect(words.length).toBeGreaterThan(0);
    for (const word of words) expect(word.text).toMatch(/^[あい]*い[あい]*$/);
    // う is in many words, none of them readable yet.
    expect(wordsWithKana(index, statsOf('hiragana:あ', 'hiragana:う'), 'hiragana:え')).toEqual([]);
  });

  it('gives at most 5, the shortest first', () => {
    const words = wordsWithKana(index, statsOf(...keysOfTrack('hiragana')), 'hiragana:か');
    expect(words).toHaveLength(WORDS_DETAILS);
    const lengths = words.map((word) => word.text.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });

  it('leaves out a word whose rule is not introduced', () => {
    const word = index.words.find((item) => item.entry.rules.includes('rule:sokuon'));
    const key = word?.entry.keys[0];
    if (word === undefined || key === undefined) throw new Error('no word with っ');
    const only = {
      ...index,
      byKana: new Map([[key, [word]]]),
    };
    expect(wordsWithKana(only, statsOf(...word.entry.keys), key)).toEqual([]);
    expect(wordsWithKana(only, statsOf(...word.entry.keys, 'rule:sokuon'), key)).toEqual([word]);
  });
});
