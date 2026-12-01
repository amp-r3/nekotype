import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { createFold } from './fold';
import type { ModelState } from './fold';
import { answer, intro } from './testing';
import { isReadable, wordEntry } from './words';

function stateWith(keys: readonly (LearnKanaKey | RuleKey)[]): ModelState {
  const fold = createFold({ stats: false });
  keys.forEach((k, n) => fold.apply(intro(k, { at: n * 1000, n: n + 1 })));
  return fold.state;
}

describe('wordEntry', () => {
  it('reads the kana of a word in reading order, repeats kept', () => {
    expect(wordEntry('ここ')).toEqual({
      text: 'ここ',
      track: 'hiragana',
      keys: ['hiragana:こ', 'hiragana:こ'],
      rules: [],
    });
  });

  it('takes a yōon as one kana', () => {
    expect(wordEntry('きょう')?.keys).toEqual(['hiragana:きょ', 'hiragana:う']);
  });

  it('gives X for a merged っX and names the rule once', () => {
    expect(wordEntry('きって')).toEqual({
      text: 'きって',
      track: 'hiragana',
      keys: ['hiragana:き', 'hiragana:て'],
      rules: ['rule:sokuon'],
    });
    expect(wordEntry('ちょっと')?.rules).toEqual(['rule:sokuon']);
    expect(wordEntry('あっさっ')?.rules).toEqual(['rule:sokuon']);
  });

  it('names the rules in the order first met', () => {
    expect(wordEntry('コーヒー')).toEqual({
      text: 'コーヒー',
      track: 'katakana',
      keys: ['katakana:コ', 'katakana:ヒ'],
      rules: ['rule:choon'],
    });
    expect(wordEntry('ゲーット')?.rules).toEqual(['rule:choon', 'rule:sokuon']);
    expect(wordEntry('カップー')?.rules).toEqual(['rule:sokuon', 'rule:choon']);
  });

  it('is null for a word of one kana', () => {
    expect(wordEntry('き')).toBeNull();
    expect(wordEntry('きっ')).toBeNull();
    expect(wordEntry('')).toBeNull();
  });

  it('is null for a word of two tracks or with a character that is no kana', () => {
    expect(wordEntry('あア')).toBeNull();
    expect(wordEntry('あ字')).toBeNull();
    expect(wordEntry('ぁあ')).toBeNull();
  });
});

describe('isReadable', () => {
  const kite = wordEntry('きって');
  const koko = wordEntry('ここ');

  it('asks for every kana introduced', () => {
    if (koko === null) throw new Error('no word');
    expect(isReadable(stateWith([]), koko)).toBe(false);
    expect(isReadable(stateWith(['hiragana:こ']), koko)).toBe(true);
  });

  it('asks for every rule the word needs introduced', () => {
    if (kite === null) throw new Error('no word');
    expect(isReadable(stateWith(['hiragana:き', 'hiragana:て']), kite)).toBe(false);
    expect(isReadable(stateWith(['hiragana:き', 'hiragana:て', 'rule:sokuon']), kite)).toBe(true);
    expect(isReadable(stateWith(['hiragana:き', 'rule:sokuon']), kite)).toBe(false);
  });

  it('counts a rule introduced by its first answer', () => {
    if (kite === null) throw new Error('no word');
    const fold = createFold({ stats: false });
    fold.apply(intro('hiragana:き', { at: 0, n: 1 }));
    fold.apply(intro('hiragana:て', { at: 1000, n: 2 }));
    fold.apply(answer('rule:sokuon', { task: 'word', at: 5000, n: 3, ok: false, ms: 0 }));
    expect(isReadable(fold.state, kite)).toBe(true);
  });
});
