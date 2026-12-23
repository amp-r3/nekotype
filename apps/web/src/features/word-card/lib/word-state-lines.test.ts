import { describe, expect, it } from 'vitest';
import { createFold } from '@nekotype/model';
import type { ModelState, WordState } from '@nekotype/model';
import type { SetItem } from '@/entities/prompt';
import { wordStateLines } from './word-state-lines';

const DAY = 86_400_000;
const clock = { now: 100 * DAY + DAY / 2, tz: 0 };
const set: SetItem = {
  key: 'word:ばか',
  text: 'ばか',
  also: 'バカ',
  meaning: { en: 'fool', ru: 'дурак' },
  hint: {},
  names: {},
};
const word = (patch: Partial<WordState>): WordState => ({
  phase: 'learning',
  right: 2,
  memory: null,
  lastAt: clock.now,
  lastDay: 100,
  newDay: 100,
  confused: [],
  ...patch,
});
const lines = (patch: Partial<WordState> | null) => {
  const empty = createFold({ stats: false }).state;
  const state: ModelState = {
    ...empty,
    words: new Map(patch === null ? [] : [['word:ばか', word(patch)]]),
  };
  return wordStateLines({ set }, state, clock);
};

describe('the state lines of a word', () => {
  it('has none for a word outside the set', () => {
    expect(wordStateLines({ set: null }, createFold({ stats: false }).state, clock)).toBeNull();
  });

  it('says only that a word is not started', () => {
    expect(lines(null)).toEqual({ name: 'todo', checks: null, check: null });
  });

  it('gives a word being learned its checks and the next day', () => {
    expect(lines({})).toEqual({
      name: 'learning',
      checks: 2,
      check: { kind: 'next', day: 101 },
    });
  });

  it('gives a word said to be known one more check, three days later', () => {
    expect(lines({ phase: 'known', right: 0 })).toEqual({
      name: 'known',
      checks: null,
      check: { kind: 'oneMore', day: 103 },
    });
  });

  it('calls a learned word with a stable memory mastered', () => {
    const memory = { stability: 100, difficulty: 5 };
    expect(lines({ phase: 'learned', right: 4, memory })?.name).toBe('mastered');
    expect(lines({ phase: 'learned', right: 4 })?.name).toBe('learned');
  });

  it('says that a check is due', () => {
    expect(lines({ lastAt: clock.now - 2 * DAY, lastDay: 98 })?.check).toEqual({ kind: 'due' });
  });
});
