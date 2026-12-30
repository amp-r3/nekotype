import { describe, expect, it } from 'vitest';
import { basicIds, hiraganaItems } from './items';
import { createLearner, DAY_MS } from './learner';
import { takePlacement } from './placement';
import type { PlacementOptions } from './placement';
import type { KanaRead, Policy } from './policy';
import { createProductionPolicy } from './policies/production';
import { createRng } from './rng';
import { simulate } from './run';

const items = hiraganaItems();

describe('items', () => {
  it('has the 104 hiragana of the track, 46 of them basic', () => {
    expect(items).toHaveLength(104);
    expect(basicIds(items)).toHaveLength(46);
  });

  it('derives dependencies by the rule of learning.md', () => {
    const id = (kana: string): number => items.findIndex((item) => item.kana === kana);
    expect(items[id('が')]?.parts).toEqual([id('か')]);
    expect(items[id('きゃ')]?.parts).toEqual([id('き'), id('や')]);
    expect(items[id('あ')]?.parts).toEqual([]);
  });
});

describe('reference learner', () => {
  it('forgets with time and never recalls a kana it has not seen', () => {
    const learner = createLearner(items, 'beginner', 0, createRng(1));
    expect(learner.recallProbability(7, 0)).toBe(0);
    learner.study(7, 0);
    const soon = learner.recallProbability(7, 60_000);
    const later = learner.recallProbability(7, DAY_MS);
    expect(soon).toBeGreaterThan(later);
    expect(later).toBeGreaterThan(0);
  });

  it('starts a knower with the basic kana remembered', () => {
    const learner = createLearner(items, 'knower', 0, createRng(3));
    for (const id of basicIds(items)) expect(learner.recallProbability(id, 0)).toBeGreaterThan(0.9);
  });

  it('starts `patchy` weak on rows n and h and every kana built on them, through its parts', () => {
    const learner = createLearner(items, 'patchy', 0, createRng(3));
    const p = (kana: string): number =>
      learner.recallProbability(
        items.findIndex((item) => item.kana === kana),
        0,
      );
    for (const kana of ['な', 'ほ', 'ば', 'ぴ', 'にゃ', 'ひょ', 'びゃ', 'ぴゅ']) {
      expect(p(kana)).toBeLessThan(0.1);
    }
    for (const kana of ['あ', 'か', 'ま', 'が', 'きゃ']) expect(p(kana)).toBeGreaterThan(0.9);
  });

  it('starts `holes` weak on a quarter of the basic kana, drawn by the seed', () => {
    const weak = (seed: number): number[] => {
      const learner = createLearner(items, 'holes', 0, createRng(seed));
      return basicIds(items).filter((id) => learner.recallProbability(id, 0) < 0.1);
    };
    expect(weak(1)).toHaveLength(12);
    expect(weak(1)).toEqual(weak(1));
    expect(weak(1)).not.toEqual(weak(2));
  });

  it('answers slower with a larger motor factor', () => {
    const time = (motor: number): number =>
      createLearner(items, 'knower', 0, createRng(5)).recall(0, 0, motor).ms;
    expect(time(2)).toBeGreaterThan(time(1));
  });
});

describe('the placement test', () => {
  const options: PlacementOptions = { track: 'hiragana', typos: 0, motor: 1, continues: 0 };

  /** The production policy, and every read its test recorded. */
  function spied(): { readonly policy: Policy; readonly reads: KanaRead[] } {
    const inner = createProductionPolicy('hiragana', { plan: true })(items, createRng(1));
    const reads: KanaRead[] = [];
    const policy: Policy = {
      ...inner,
      placement(track, from) {
        if (inner.placement === undefined) throw new Error('no placement');
        const session = inner.placement(track, from);
        return {
          kind: session.kind,
          next: (now) => session.next(now),
          record(answer) {
            reads.push(...(answer.reads ?? []));
            session.record(answer);
          },
        };
      },
    };
    return { policy, reads };
  }

  it('places a knower and stops a beginner after two rows', () => {
    const knower = takePlacement(
      createProductionPolicy('hiragana', { plan: true })(items, createRng(1)),
      createLearner(items, 'knower', 0, createRng(1)),
      items,
      options,
      0,
      createRng(2),
    );
    expect(knower.placed.length).toBeGreaterThan(90);
    expect(knower.tests).toBe(1);
    const beginner = takePlacement(
      createProductionPolicy('hiragana', { plan: true })(items, createRng(1)),
      createLearner(items, 'beginner', 0, createRng(1)),
      items,
      options,
      0,
      createRng(2),
    );
    expect(beginner.rows).toBe(2);
    expect(beginner.placed).toEqual([]);
    expect(beginner.known.size).toBe(0);
  });

  it('gives typos only to right answers on known kana, and they still place the kana', () => {
    const { policy, reads } = spied();
    const learner = createLearner(items, 'knower', 0, createRng(1));
    const result = takePlacement(policy, learner, items, { ...options, typos: 1 }, 0, createRng(2));
    const typos = reads.filter((read) => read.typo === true);
    expect(typos.length).toBeGreaterThan(0);
    for (const read of typos) {
      expect(read.ok).toBe(true);
      expect(result.known.has(read.item)).toBe(true);
      expect(result.placed).toContain(read.item);
    }
  });

  it('continues from where the test stopped', () => {
    const run = (continues: number): number =>
      takePlacement(
        createProductionPolicy('hiragana', { plan: true })(items, createRng(1)),
        createLearner(items, 'patchy', 0, createRng(1)),
        items,
        { ...options, continues },
        0,
        createRng(2),
      ).placed.length;
    expect(run(1)).toBeGreaterThan(run(0));
  });
});

describe('simulate', () => {
  it('stays within the sittings of the routine', () => {
    const result = simulate(createProductionPolicy(), 'beginner', 6, 5);
    expect(result.minutesPerDay).toBeLessThanOrEqual(12);
    expect(result.unlocked).toBeGreaterThan(5);
  });

  it('counts the listening tasks of a plan that hears every kana (P10 plan, D12)', () => {
    const listenings = (sound: boolean): number =>
      simulate(createProductionPolicy('hiragana', { plan: true, sound }), 'beginner', 1, 5)
        .load.map((day) => day.listenings)
        .reduce((a, b) => a + b, 0);
    expect(listenings(false)).toBe(0);
    expect(listenings(true)).toBeGreaterThan(10);
  });

  it('sits down at the hours of `sittings`', () => {
    const result = simulate(createProductionPolicy(), 'beginner', 1, 8, undefined, {
      sittings: (day) => (day % 2 === 0 ? [8] : []),
    });
    expect(result.load.filter((_, day) => day % 2 === 1).every((d) => d.sessions === 0)).toBe(true);
    expect(result.sessions).toBeGreaterThan(0);
    expect(result.difficulties).toHaveLength(result.unlocked);
  });

  it('takes the test before day 1 and starts from what it placed', () => {
    const result = simulate(
      createProductionPolicy('hiragana', { plan: true }),
      'knower',
      1,
      3,
      undefined,
      { placement: { track: 'hiragana', typos: 0, motor: 1, continues: 0 } },
    );
    const test = result.placement;
    expect(test?.placed).toBeGreaterThan(90);
    expect(test?.difficulties).toHaveLength(test?.placed ?? 0);
    expect(result.unlocked).toBeGreaterThanOrEqual(test?.placed ?? 0);
    expect(result.load).toHaveLength(3);
  });
});
