import { describe, expect, it } from 'vitest';
import { foldLog } from '../fold';
import { compareEvents } from '../order';
import { ITEMS } from '../items';
import { nextRow } from '../forecast';
import { syntheticLog } from './synthetic-log';

describe('syntheticLog', () => {
  it('is the same log for the same seed, a different one for another', () => {
    expect(syntheticLog({ answers: 500, seed: 3 })).toEqual(
      syntheticLog({ answers: 500, seed: 3 }),
    );
    expect(syntheticLog({ answers: 500, seed: 3 })).not.toEqual(
      syntheticLog({ answers: 500, seed: 4 }),
    );
  });

  it('has the answers asked for, in strict order, folding without a skip', () => {
    const events = syntheticLog({ answers: 2_000, seed: 1 });
    expect(events.filter((e) => e.t === 'answer')).toHaveLength(2_000);
    events.reduce((previous, e) => {
      expect(compareEvents(previous, e)).toBeLessThan(0);
      return e;
    });
    const fold = foldLog(events, { stats: true });
    expect(fold.ignored).toBe(0);
    expect(fold.stats?.started).toBe(fold.stats?.finished);
  });

  it('holds both tracks and a katakana row still to come at 40,000 answers', () => {
    const events = syntheticLog({ answers: 40_000, seed: 1 });
    const { state } = foldLog(events, { stats: false });
    const introduced = (track: string): number =>
      [...state.items.keys()].filter((key) => ITEMS.get(key)?.track === track).length;
    expect(introduced('hiragana')).toBe(104);
    expect(introduced('katakana')).toBeGreaterThanOrEqual(80);
    expect(nextRow(state, 'katakana')).not.toBeNull();
  });
});

describe('syntheticLog with words (P9 plan, D10)', () => {
  const events = syntheticLog({ answers: 40_000, seed: 1, words: true });
  const answers = events.flatMap((e) => (e.t === 'answer' ? [e] : []));
  /** The events of each word task, by the `(at, w)` they share. */
  const wordTasks = new Map<string, typeof answers>();
  for (const a of answers) {
    if (a.w === null) continue;
    const key = `${String(a.at)} ${a.w}`;
    wordTasks.set(key, [...(wordTasks.get(key) ?? []), a]);
  }
  const share = (count: number, of: number): number => count / of;

  it('has the answers asked for and folds them all, both tracks reached', () => {
    expect(answers).toHaveLength(40_000);
    const fold = foldLog(events, { stats: true });
    expect(fold.ignored).toBe(0);
    const introduced = (track: string): number =>
      [...fold.state.items.keys()].filter((key) => ITEMS.get(key)?.track === track).length;
    // Since ADR 131 the words' learning kana take longer, and since the places kept for the
    // selected track (P16 plan, D1) katakana take two places while hiragana learn: a few hiragana
    // are still to come (98 of 104 with seed 1).
    expect(introduced('hiragana')).toBeGreaterThanOrEqual(95);
    expect(introduced('katakana')).toBeGreaterThanOrEqual(80);
    expect(nextRow(fold.state, 'katakana')).not.toBeNull();
    expect([...fold.state.rules.keys()].sort()).toEqual(['rule:choon', 'rule:sokuon']);
  });

  it('holds words of 2–11 kana in the shares of D10, each kana at the word’s at', () => {
    const lengths = [...wordTasks.values()].map(
      (task) => task.filter((a) => !a.k.startsWith('rule:')).length,
    );
    expect(Math.min(...lengths)).toBe(2);
    expect(Math.max(...lengths)).toBe(11);
    const of = lengths.length;
    expect(share(lengths.filter((l) => l <= 4).length, of)).toBeCloseTo(0.6, 1);
    expect(share(lengths.filter((l) => l >= 5 && l <= 7).length, of)).toBeCloseTo(0.3, 1);
    expect(share(lengths.filter((l) => l >= 8).length, of)).toBeCloseTo(0.1, 1);
    for (const task of wordTasks.values()) {
      expect(task.every((a) => a.task === 'word')).toBe(true);
    }
  });

  it('holds rule tokens after an introduction of their rule, wrong in about 1 of 10', () => {
    const rules = answers.filter((a) => a.k.startsWith('rule:'));
    expect(rules.length).toBeGreaterThan(100);
    expect(share(rules.filter((a) => !a.ok).length, rules.length)).toBeCloseTo(0.1, 1);
    for (const key of ['rule:sokuon', 'rule:choon']) {
      const introducedAt = events.findIndex((e) => e.t === 'intro' && e.k === key);
      const first = events.findIndex((e) => e.t === 'answer' && e.k === key);
      expect(introducedAt).toBeGreaterThanOrEqual(0);
      expect(introducedAt).toBeLessThan(first);
    }
    const sokuon = answers.find((a) => a.k === 'rule:sokuon');
    expect(sokuon?.w).toMatch(/[っッ]/u);
    expect(answers.find((a) => a.k === 'rule:choon')?.w).toMatch(/ー/u);
  });

  it('holds runs of 12 fluency answers at one at, rounds and slips', () => {
    const runs = new Map<number, number>();
    for (const a of answers) if (a.task === 'fluency') runs.set(a.at, (runs.get(a.at) ?? 0) + 1);
    expect(runs.size).toBeGreaterThan(100);
    expect([...runs.values()].filter((count) => count !== 12).length).toBeLessThanOrEqual(1);
    const recalls = answers.filter((a) => a.task === 'recall');
    const slips = recalls.filter((a) => !a.ok && a.misses === 1 && a.wrong === null);
    expect(share(slips.length, recalls.length)).toBeGreaterThan(0.02);
    expect(share(slips.length, recalls.length)).toBeLessThan(1 / 30);
    // A round: the tasks after a session's 30th, each a recall of a kana answered wrong in it.
    let rounds = 0;
    let tasks: (typeof answers)[] = [];
    for (const e of events) {
      if (e.t === 'start') tasks = [];
      if (e.t === 'intro') tasks.push([]);
      if (e.t === 'answer') {
        const last = tasks.at(-1);
        if (last?.[0]?.at === e.at) last.push(e);
        else tasks.push([e]);
      }
      if (e.t !== 'end' || tasks.length <= 31) continue;
      const before = tasks.slice(0, 30).flat();
      const round = tasks.slice(30).flat();
      const wrong = (k: string): boolean =>
        before.some((a) => a.k === k && !a.ok && !(a.misses === 1 && a.wrong === null));
      if (round.length <= 5 && round.every((a) => a.task === 'recall' && wrong(a.k))) rounds += 1;
    }
    expect(rounds).toBeGreaterThan(100);
  });

  it('is the log of P7 without words', () => {
    expect(syntheticLog({ answers: 2_000, seed: 1, words: false })).toEqual(
      syntheticLog({ answers: 2_000, seed: 1 }),
    );
  });
});
