import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, GRADUATE, STEP_MS } from './constants';
import { createFold } from './fold';
import type { ModelState } from './fold';
import { answer, intro } from './testing';
import { isReadable, wordEntry } from './words';
import type { WordEntry } from './words';

function stateWith(keys: readonly (LearnKanaKey | RuleKey)[]): ModelState {
  const fold = createFold({ stats: false });
  keys.forEach((k, n) => fold.apply(intro(k, { at: n * 1000, n: n + 1 })));
  return fold.state;
}

function entry(text: string): WordEntry {
  const word = wordEntry(text);
  if (word === null) throw new Error(`not a word: ${text}`);
  return word;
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
  /** Long after every event of the states below. */
  const LATER = DAY_MS;

  it('asks for every kana introduced', () => {
    const koko = entry('ここ');
    expect(isReadable(stateWith([]), koko, LATER)).toBe(false);
    expect(isReadable(stateWith(['hiragana:こ']), koko, LATER)).toBe(true);
  });

  it('asks for every rule the word needs introduced', () => {
    const kite = entry('きって');
    const all = stateWith(['hiragana:き', 'hiragana:て', 'rule:sokuon']);
    expect(isReadable(all, kite, LATER)).toBe(true);
    expect(isReadable(stateWith(['hiragana:き', 'hiragana:て']), kite, LATER)).toBe(false);
    expect(isReadable(stateWith(['hiragana:き', 'rule:sokuon']), kite, LATER)).toBe(false);
  });

  it('counts a rule introduced by its first answer', () => {
    const fold = createFold({ stats: false });
    fold.apply(intro('hiragana:き', { at: 0, n: 1 }));
    fold.apply(intro('hiragana:て', { at: 1000, n: 2 }));
    fold.apply(answer('rule:sokuon', { task: 'word', at: 5000, n: 3, ok: false, ms: 0 }));
    expect(isReadable(fold.state, entry('きって'), LATER)).toBe(true);
  });

  it('waits for the step of each learning kana (ADR 127)', () => {
    const fold = createFold({ stats: false });
    fold.apply(intro('hiragana:き', { at: 0, n: 1 }));
    fold.apply(intro('hiragana:て', { at: 10_000, n: 2 }));
    const kite = entry('きて');
    // The step of き has passed, the step of て has not.
    expect(isReadable(fold.state, kite, 10_000 + STEP_MS - 1)).toBe(false);
    expect(isReadable(fold.state, kite, 10_000 + STEP_MS)).toBe(true);
    // A correct recall starts the next step, twice as long.
    const at = 10_000 + STEP_MS;
    fold.apply(answer('hiragana:て', { at, n: 3 }));
    expect(isReadable(fold.state, kite, at + 2 * STEP_MS - 1)).toBe(false);
    expect(isReadable(fold.state, kite, at + 2 * STEP_MS)).toBe(true);
  });

  it('does not wait for a learned kana', () => {
    const fold = createFold({ stats: false });
    fold.apply(intro('hiragana:こ', { at: 0, n: 1 }));
    let at = 0;
    // Each recall after its step (ADR 131): 16 × STEP_MS is past the longest one.
    for (let n = 2; n < 2 + GRADUATE; n += 1)
      fold.apply(answer('hiragana:こ', { at: (at += 16 * STEP_MS), n }));
    expect(fold.state.items.get('hiragana:こ')?.phase).toBe('learned');
    expect(isReadable(fold.state, entry('ここ'), at)).toBe(true);
  });
});
