import { describe, expect, it } from 'vitest';
import { ROUND_MAX, foldLog } from '@nekotype/model';
import type { PlanInput, SessionPlan, SessionTask, WordEntry } from '@nekotype/model/session';
import { wordEntry } from '@nekotype/model/session';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { READ_WORDS } from '../lib/constants';
import { key, seededRng } from '../lib/test-util';
import { createReadingPlan } from './reading-plan';

const NOTHING: PlanInput = { state: foldLog([], { stats: false }).state, stats: null };

/** Every word of two different kana of both tracks. */
function wordsOf(): WordEntry[] {
  const pairs = ['あいうえおか', 'アイウエ'].flatMap((row) =>
    Array.from(row).flatMap((a) => Array.from(row).flatMap((b) => (a === b ? [] : [a + b]))),
  );
  return pairs.map((text) => {
    const entry = wordEntry(text);
    if (entry === null) throw new Error(`${text} is no word`);
    return entry;
  });
}

const next = (plan: SessionPlan): SessionTask | null => plan.next(NOTHING, 0);

function readAll(plan: SessionPlan): string[] {
  return Array.from({ length: READ_WORDS }, () => {
    const task = next(plan);
    if (task?.kind !== 'word') throw new Error('no word');
    expect(task.closing).toBe(false);
    return task.word.text;
  });
}

describe('the plan of a reading session (P12 plan, D10)', () => {
  it('gives 20 words of those readable, none twice, of both tracks, and ends without an error', () => {
    const words = wordsOf();
    const plan = createReadingPlan({ words, rng: seededRng(3) });
    const read = readAll(plan);
    expect(new Set(read).size).toBe(READ_WORDS);
    const known = new Set(words.map((word) => word.text));
    expect(read.every((text) => known.has(text))).toBe(true);
    expect(read.some((text) => /[ア-ン]/.test(text))).toBe(true);
    expect(read.some((text) => /[あ-ん]/.test(text))).toBe(true);
    expect(plan.count).toBe(READ_WORDS);
    expect(plan.instead(NOTHING, 0)).toBeNull();
    expect(plan.roundSize).toBeNull();
    expect(next(plan)).toBeNull();
    expect(plan.roundSize).toBe(0);
  });

  it('leaves the tasks that sentences take, and says how many it has before the round', () => {
    const words = wordsOf();
    const sizeOf = (count: number, taken?: number): number =>
      createReadingPlan({
        words: words.slice(0, count),
        rng: seededRng(3),
        ...(taken === undefined ? {} : { taken }),
      }).size;
    expect(sizeOf(words.length)).toBe(READ_WORDS);
    expect(sizeOf(words.length, 5)).toBe(READ_WORDS - 5);
    expect(sizeOf(3, 5)).toBe(3);
  });

  it('draws with the Rng: another seed, other words', () => {
    const words = wordsOf();
    const draw = (seed: number): string[] =>
      readAll(createReadingPlan({ words, rng: seededRng(seed) }));
    expect(draw(1)).toEqual(draw(1));
    expect(draw(1)).not.toEqual(draw(2));
  });

  it('brings the kana read wrong back once, in the order of their first error, at most ROUND_MAX', () => {
    const plan = createReadingPlan({ words: wordsOf(), rng: seededRng(3) });
    next(plan);
    plan.record([key('う'), key('あ')]);
    next(plan);
    plan.record([key('あ'), key('い')]);
    next(plan);
    plan.record([key('え'), key('お'), key('か')]);
    for (let i = 3; i < READ_WORDS; i++) next(plan);

    const round: LearnKanaKey[] = [];
    for (let task = next(plan); task !== null; task = next(plan)) {
      if (task.kind !== 'recall') throw new Error('not a recall');
      expect(task).toMatchObject({ round: true, review: false });
      round.push(task.key);
      expect(plan.roundCount).toBe(round.length);
      // An error in the round brings nothing back.
      plan.record([task.key]);
    }
    expect(round).toEqual(['う', 'あ', 'い', 'え', 'お'].map(key));
    expect(round).toHaveLength(ROUND_MAX);
    expect(plan.roundKana).toEqual(round);
    expect(plan.roundSize).toBe(ROUND_MAX);
    expect(plan.count).toBe(READ_WORDS);
  });
});
