import type { LearnKanaKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { PACE_MIN } from './constants';
import { createFold } from './fold';
import { isRuleKey, isWordKey } from './items';
import { answer, intro, syntheticLog } from './testing';
import { verdictAt, verdictOf } from './verdict';
import type { Verdict } from './verdict';

const KA = 'hiragana:か';
const SA = 'hiragana:さ';
const LINE = 1500;

describe('verdictAt (P9 plan, D7)', () => {
  const slip = answer(KA, { ok: false, misses: 1, ms: LINE });

  it('is right on every task when ok', () => {
    for (const task of ['recall', 'word', 'fluency', 'recognition', 'script', 'mismatch'] as const)
      expect(verdictAt(answer(KA, { task }), LINE)).toBe('right');
  });

  it('is a slip on a recall, a word’s kana and a run’s kana, at the edges of the rule', () => {
    for (const task of ['recall', 'word', 'fluency'] as const) {
      expect(verdictAt({ ...slip, task }, LINE)).toBe('slip');
      expect(verdictAt({ ...slip, task, ms: LINE + 1 }, LINE)).toBe('wrong');
      expect(verdictAt({ ...slip, task, misses: 2 }, LINE)).toBe('wrong');
      expect(verdictAt({ ...slip, task, wrong: SA }, LINE)).toBe('wrong');
      expect(verdictAt({ ...slip, task, hint: true }, LINE)).toBe('wrong');
    }
  });

  it('is wrong on a choice, a build and a transfer, slip or not', () => {
    for (const task of ['recognition', 'contrast', 'transfer', 'build', 'mismatch'] as const)
      expect(verdictAt({ ...slip, task }, LINE)).toBe('wrong');
  });

  it('spares a wrong hiragana-or-katakana, which grades nothing', () => {
    expect(verdictAt(answer(KA, { task: 'script', ok: false }), LINE)).toBe('slip');
  });

  it('is right or wrong for a rule and a word item', () => {
    const rule = answer('rule:sokuon', { task: 'word', w: 'きって' });
    expect(verdictAt(rule, LINE)).toBe('right');
    expect(verdictAt({ ...rule, ok: false, misses: 1 }, LINE)).toBe('wrong');
    expect(verdictAt(answer('word:かき', { task: 'word', ok: false }), LINE)).toBe('wrong');
  });
});

describe('verdictOf', () => {
  it('reads the line of the pace of the answer’s task and device', () => {
    const fold = createFold({ stats: false });
    fold.apply(intro(KA));
    for (let n = 2; n < PACE_MIN + 2; n += 1) fold.apply(answer(KA, { at: n * 5000, n, ms: 1000 }));
    const slow = answer(KA, { at: 1e7, n: 99, ok: false, misses: 1, ms: 3000 });
    expect(verdictOf(fold.state, slow)).toBe('wrong');
    // No pace of a word yet: every slip is within the line.
    expect(verdictOf(fold.state, { ...slow, task: 'word', w: 'かか' })).toBe('slip');
    // Another device has no pace of its own and takes the pace of every device.
    expect(verdictOf(fold.state, { ...slow, dev: 'd2' })).toBe('wrong');
    expect(verdictOf(fold.state, { ...slow, ms: 900 })).toBe('slip');
  });

  it('equals the fold’s verdict on every answer of a log with words, rules, runs and slips', () => {
    const fold = createFold({ stats: true });
    const seen: Record<Verdict, number> = { right: 0, slip: 0, wrong: 0 };
    for (const event of syntheticLog({ answers: 6_000, seed: 2, words: true })) {
      if (event.t !== 'answer' || isRuleKey(event.k) || isWordKey(event.k)) {
        fold.apply(event);
        continue;
      }
      const key: LearnKanaKey = event.k;
      const verdict = verdictOf(fold.state, event);
      seen[verdict] += 1;
      const phase = fold.state.items.get(key)?.phase;
      fold.apply(event);
      const { outcomes } = fold.state.learner;
      const right = verdict !== 'wrong';
      if (phase === 'learned') {
        if (event.task === 'recall' || event.task === 'word')
          expect(outcomes.review.at(-1)).toBe(right);
      } else if (event.task !== 'script') {
        expect(outcomes.learning.at(-1)).toBe(right);
      }
      if (event.task === 'recall') expect(fold.stats?.kana.get(key)?.recall.at(-1)?.ok).toBe(right);
      if (verdict === 'wrong') {
        expect(fold.state.items.get(key)).toMatchObject({ phase: 'learning', streak: 0 });
      }
    }
    expect(seen.slip).toBeGreaterThan(20);
    expect(seen.wrong).toBeGreaterThan(100);
  });
});
