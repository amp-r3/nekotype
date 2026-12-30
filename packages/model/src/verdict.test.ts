import type { LearnKanaKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { createFold } from './fold';
import { isRuleKey } from './items';
import { answer, syntheticLog } from './testing';
import { verdictOf } from './verdict';
import type { Verdict } from './verdict';

const KA = 'hiragana:か';
const SA = 'hiragana:さ';

describe('verdictOf (P9 plan, D7)', () => {
  const slip = answer(KA, { ok: false, misses: 1, ms: 1000 });

  it('is right on every task when ok', () => {
    for (const task of ['recall', 'word', 'fluency', 'recognition', 'script', 'mismatch'] as const)
      expect(verdictOf(answer(KA, { task }))).toBe('right');
  });

  it('is a slip on a recall, a build, a word’s kana and a run’s kana, at the edges of the rule', () => {
    // A build as a recall (P16 plan, D4).
    for (const task of ['recall', 'build', 'word', 'fluency'] as const) {
      expect(verdictOf({ ...slip, task })).toBe('slip');
      // However slow (ADR 127): a slow right recall is hard too, not wrong.
      expect(verdictOf({ ...slip, task, ms: 10_000 })).toBe('slip');
      expect(verdictOf({ ...slip, task, misses: 2 })).toBe('wrong');
      expect(verdictOf({ ...slip, task, wrong: SA })).toBe('wrong');
      expect(verdictOf({ ...slip, task, hint: true })).toBe('wrong');
    }
  });

  it('is a slip on a test’s kana with up to two rejected keys (P11 plan, D2)', () => {
    const place = { ...slip, task: 'place' } as const;
    expect(verdictOf(answer(KA, { task: 'place' }))).toBe('right');
    expect(verdictOf(place)).toBe('slip');
    expect(verdictOf({ ...place, misses: 2, ms: 10_000 })).toBe('slip');
    expect(verdictOf({ ...place, misses: 3 })).toBe('wrong');
    expect(verdictOf({ ...place, wrong: SA })).toBe('wrong');
    expect(verdictOf({ ...place, misses: 0, hint: true })).toBe('wrong');
    expect(verdictOf({ ...place, misses: 0 })).toBe('wrong');
  });

  it('is wrong on a choice and a transfer, slip or not', () => {
    for (const task of ['recognition', 'contrast', 'transfer', 'mismatch'] as const)
      expect(verdictOf({ ...slip, task })).toBe('wrong');
  });

  it('spares a wrong hiragana-or-katakana, which grades nothing', () => {
    expect(verdictOf(answer(KA, { task: 'script', ok: false }))).toBe('slip');
  });

  it('spares a wrong pair, of a kana and of a rule: it grades nothing (P10 plan, D4)', () => {
    for (const k of [KA, 'rule:choon'] as const) {
      expect(verdictOf(answer(k, { task: 'pair', w: 'ビル' }))).toBe('right');
      expect(verdictOf(answer(k, { task: 'pair', ok: false, w: 'ビル' }))).toBe('slip');
    }
  });

  it('is right or wrong for a rule', () => {
    const rule = answer('rule:sokuon', { task: 'word', w: 'きって' });
    expect(verdictOf(rule)).toBe('right');
    expect(verdictOf({ ...rule, ok: false, misses: 1 })).toBe('wrong');
  });

  it('equals the fold’s verdict on every answer of a log with words, rules, runs and slips', () => {
    const fold = createFold({ stats: true });
    const seen: Record<Verdict, number> = { right: 0, slip: 0, wrong: 0 };
    for (const event of syntheticLog({ answers: 6_000, seed: 2, words: true })) {
      if (event.t !== 'answer' || isRuleKey(event.k)) {
        fold.apply(event);
        continue;
      }
      const key: LearnKanaKey = event.k;
      const verdict = verdictOf(event);
      seen[verdict] += 1;
      const phase = fold.state.items.get(key)?.phase;
      fold.apply(event);
      const { outcomes } = fold.state.learner;
      const right = verdict !== 'wrong';
      if (phase === 'learned') {
        if (event.task === 'recall') expect(outcomes.review.at(-1)).toBe(right);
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
