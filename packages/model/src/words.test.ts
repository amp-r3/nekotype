import type { AnswerEvent, LearnKanaKey, LogEvent, RuleKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, GRADUATE, STEP_MS } from './constants';
import { createFold, foldLog } from './fold';
import type { Fold, ModelState } from './fold';
import { trackRows } from './items';
import type { LogStats } from './stats';
import { answer, intro, testEvent } from './testing';
import { isReadable, openingKana, readableFrom, wordEntry } from './words';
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

/** The fold of `events`, numbered 1, 2, 3, … on `d1`, with statistics. */
function folded(events: readonly LogEvent[]): Fold {
  return foldLog(
    events.map((event, i) => ({ ...event, n: i + 1 })),
    { stats: true },
  );
}

function statsOf(fold: Fold): LogStats {
  const { stats } = fold;
  if (stats === null) throw new Error('no statistics');
  return stats;
}

/** A word can be read exactly when its kana and rules are in the state (P12 plan, D1). */
function expectReadableIffInState(fold: Fold, word: WordEntry): void {
  const inState =
    word.keys.every((key) => fold.state.items.has(key)) &&
    word.rules.every((rule) => fold.state.rules.has(rule));
  expect(readableFrom(statsOf(fold), word) !== null, word.text).toBe(inState);
}

function place(k: LearnKanaKey, over: Partial<Omit<AnswerEvent, 't' | 'k'>> = {}): AnswerEvent {
  return answer(k, { task: 'place', ms: 900, ...over });
}

describe('readableFrom', () => {
  it('is the task of the last kana to enter by an intro, null before', () => {
    const ai = entry('あい');
    const fold = folded([intro('hiragana:あ', { at: 0 })]);
    expect(readableFrom(statsOf(fold), ai)).toBeNull();
    expectReadableIffInState(fold, ai);
    const both = folded([intro('hiragana:あ', { at: 0 }), intro('hiragana:い', { at: 1000 })]);
    expect(readableFrom(statsOf(both), ai)).toBe(1);
    expectReadableIffInState(both, ai);
  });

  it('counts a kana that an answer finds new', () => {
    const fold = folded([
      intro('hiragana:あ', { at: 0 }),
      answer('hiragana:か', { at: 1000, ok: false, misses: 3 }),
    ]);
    expect(readableFrom(statsOf(fold), entry('あか'))).toBe(1);
    expectReadableIffInState(fold, entry('あか'));
  });

  it('counts a kana a right place answer introduces, never a wrong one', () => {
    const fold = folded([
      intro('hiragana:あ', { at: 0 }),
      testEvent('hiragana', 0, { at: 1000 }),
      place('hiragana:か', { at: 2000 }),
      place('hiragana:き', { at: 2000, ok: false, misses: 4 }),
    ]);
    // The `test` event is no task; the row is task 1.
    expect(readableFrom(statsOf(fold), entry('あか'))).toBe(1);
    expect(readableFrom(statsOf(fold), entry('あき'))).toBeNull();
    for (const text of ['あか', 'あき', 'かき']) expectReadableIffInState(fold, entry(text));
  });

  it('asks for every rule, entered by its intro', () => {
    const kitte = entry('きって');
    const events = [intro('hiragana:き', { at: 0 }), intro('hiragana:て', { at: 1000 })];
    const without = folded(events);
    expect(readableFrom(statsOf(without), kitte)).toBeNull();
    expectReadableIffInState(without, kitte);
    const fold = folded([...events, intro('rule:sokuon', { at: 2000 })]);
    expect(readableFrom(statsOf(fold), kitte)).toBe(2);
    expectReadableIffInState(fold, kitte);
  });

  it('counts a rule by an answer the fold meets before its intro', () => {
    // Another device's clock can put the answer first: the rule entered with the answer.
    const fold = folded([
      intro('hiragana:き', { at: 0 }),
      intro('hiragana:て', { at: 1000 }),
      answer('rule:sokuon', { task: 'word', at: 2000, ok: false, ms: 0, w: 'きって' }),
      intro('rule:sokuon', { at: 3000 }),
    ]);
    expect(readableFrom(statsOf(fold), entry('きって'))).toBe(2);
    expect(statsOf(fold).introOrder.get('rule:sokuon')).toBe(2);
  });

  it('keeps the first task of a kana: a later intro or answer does not move it', () => {
    const fold = folded([
      intro('hiragana:あ', { at: 0 }),
      intro('hiragana:い', { at: 1000 }),
      intro('hiragana:あ', { at: 2000 }),
      answer('hiragana:い', { at: 3000 }),
    ]);
    expect(statsOf(fold).introOrder).toEqual(
      new Map([
        ['hiragana:あ', 0],
        ['hiragana:い', 1],
      ]),
    );
  });

  it('gives one number to the kana of a test row in any order of its answers', () => {
    const k = trackRows('hiragana').find((row) => row.id === 'hiragana:k');
    if (k === undefined) throw new Error('no k row');
    const words = ['かこ', 'こけこ', 'きく', 'あか', 'くき', 'あお'].map(entry);
    /** The words most recently readable first, then the shortest, then in list order (D3). */
    const order = (keys: readonly LearnKanaKey[]): string[] => {
      const fold = folded([
        intro('hiragana:あ', { at: 0 }),
        intro('hiragana:お', { at: 500 }),
        testEvent('hiragana', 0, { at: 1000 }),
        ...keys.map((key) => place(key, { at: 2000 })),
      ]);
      const stats = statsOf(fold);
      // The row is one task: each of its kana has the row's number.
      expect(k.keys.map((key) => stats.introOrder.get(key))).toEqual(k.keys.map(() => 2));
      return words
        .map((word, i) => ({ word, i, from: readableFrom(stats, word) ?? -1 }))
        .sort((a, b) => b.from - a.from || a.word.text.length - b.word.text.length || a.i - b.i)
        .map(({ word }) => word.text);
    };
    const forward = order(k.keys);
    expect(forward).toEqual(['かこ', 'きく', 'あか', 'くき', 'こけこ', 'あお']);
    expect(order([...k.keys].reverse())).toEqual(forward);
    expect(order([...k.keys.slice(2), ...k.keys.slice(0, 2)])).toEqual(forward);
  });
});

describe('introOrder', () => {
  it('is kept by a snapshot and a clone while the fold goes on', () => {
    const fold = folded([intro('hiragana:あ', { at: 0 })]);
    const snapshot = fold.snapshot().stats;
    const clone = fold.clone();
    fold.apply(intro('hiragana:い', { at: 1000, n: 2 }));
    fold.apply(intro('rule:sokuon', { at: 2000, n: 3 }));
    const first = new Map([['hiragana:あ', 0]]);
    expect(snapshot?.introOrder).toEqual(first);
    expect(clone.stats?.introOrder).toEqual(first);
    expect(statsOf(fold).introOrder.size).toBe(3);
  });

  it('gives no number to a word built without kana', () => {
    const fold = folded([intro('rule:sokuon', { at: 0 })]);
    const word: WordEntry = { text: 'っ', track: 'hiragana', keys: [], rules: ['rule:sokuon'] };
    expect(readableFrom(statsOf(fold), word)).toBeNull();
  });
});

describe('openingKana', () => {
  it('is the kana of the word that comes last in track order', () => {
    expect(openingKana(entry('かあ'))).toBe('hiragana:か');
    expect(openingKana(entry('あか'))).toBe('hiragana:か');
    expect(openingKana(entry('きゃく'))).toBe('hiragana:きゃ');
    expect(openingKana(entry('てがみ'))).toBe('hiragana:が');
    expect(openingKana(entry('コーヒー'))).toBe('katakana:ヒ');
  });
});
