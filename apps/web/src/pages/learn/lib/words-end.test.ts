import { describe, expect, it } from 'vitest';
import { DAY_MS, WORDS_MILESTONE, createFold } from '@nekotype/model';
import type { ModelState, WordState } from '@nekotype/model';
import type { WordKey } from '@nekotype/shared/types';
import { loadedSetOf } from './test-util';
import { wordsEnd } from './words-end';
import type { WordsEndDeps } from './words-end';

// What the end of a word session says (P13 plan, D13).

const DAY = 100;
const NOW = DAY * DAY_MS + DAY_MS / 2;
const KANA = Array.from('あいうえおかきくけこ');
const TEXTS = KANA.flatMap((a) => KANA.flatMap((b) => (a === b ? [] : [a + b]))).slice(0, 60);
const loaded = loadedSetOf(TEXTS.map((text) => ({ text })));
const wordKey = (index: number): WordKey => `word:${TEXTS[index] ?? ''}`;

const LEARNED: WordState = {
  phase: 'learned',
  right: 4,
  memory: { difficulty: 5, stability: 500 },
  lastAt: NOW,
  lastDay: DAY,
  newDay: DAY - 9,
  confused: [],
};
const LEARNING: WordState = { ...LEARNED, phase: 'learning', right: 1 };

const wordsOf = (learned: number, learning = 0): ReadonlyMap<WordKey, WordState> =>
  new Map(
    Array.from({ length: learned + learning }, (_, i) => [
      wordKey(i),
      i < learned ? LEARNED : LEARNING,
    ]),
  );

const stateOf = (words: ReadonlyMap<WordKey, WordState>, wordsBest = 0): ModelState => ({
  ...createFold({ stats: false }).state,
  words,
  wordsBest,
});

const end = (over: Partial<WordsEndDeps>, asked: Partial<Parameters<typeof wordsEnd>[0]> = {}) =>
  wordsEnd(
    { checked: new Set(), errors: new Map(), ...asked },
    {
      loaded,
      track: 'hiragana',
      tz: 0,
      before: new Map(),
      state: stateOf(new Map()),
      now: NOW,
      missedKana: false,
      ...over,
    },
  );

describe('the end of a word session', () => {
  it('marks each 25 learned words once', () => {
    const marked = (learned: number, best: number): unknown =>
      end({ state: stateOf(wordsOf(learned), best) }).milestone;
    expect(WORDS_MILESTONE).toBe(25);
    expect(marked(24, 20)).toBeNull();
    expect(marked(25, 24)).toEqual({ learned: 25, all: false });
    expect(marked(27, 24)).toEqual({ learned: 25, all: false });
    // The next session starts with 27, and one that fell to 24 and came back had its mark.
    expect(marked(28, 27)).toBeNull();
    expect(marked(25, 27)).toBeNull();
    expect(marked(52, 24)).toEqual({ learned: 50, all: false });
  });

  it('marks the whole set once, in place of the number', () => {
    const size = TEXTS.length;
    expect(end({ state: stateOf(wordsOf(size), 49) }).milestone).toEqual({
      learned: size,
      all: true,
    });
    expect(end({ state: stateOf(wordsOf(size), size) }).milestone).toBeNull();
  });

  it('lists the words introduced and learned since the start, in table order', () => {
    const { introduced, learned } = end({ before: wordsOf(1, 2), state: stateOf(wordsOf(2, 3)) });
    expect(introduced.map((word) => word.key)).toEqual([wordKey(3), wordKey(4)]);
    expect(learned.map((word) => word.key)).toEqual([wordKey(1)]);
  });

  it('says how many words wait, or the day of the next check', () => {
    const due = { ...LEARNING, lastAt: NOW - DAY_MS, lastDay: DAY - 1 };
    const later = end({ state: stateOf(wordsOf(0, 2)) });
    expect(later).toMatchObject({ waiting: 0, nextDay: DAY + 1 });
    // More than one session holds: all of them wait.
    const many = new Map(TEXTS.slice(0, 40).map((_, i) => [wordKey(i), due]));
    expect(end({ state: stateOf(many) }).waiting).toBe(40);
  });

  it('is clean only with no kana and no meaning wrong and no `I don’t know`', () => {
    expect(end({}).clean).toBe(true);
    expect(end({ missedKana: true }).clean).toBe(false);
    expect(end({}, { errors: new Map([[wordKey(0), null]]) })).toMatchObject({
      clean: false,
      errors: [{ word: { key: wordKey(0) }, chosen: null }],
    });
  });
});
