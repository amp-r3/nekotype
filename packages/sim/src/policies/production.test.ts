import { ITEMS } from '@nekotype/model';
import { describe, expect, it } from 'vitest';
import { bothTracks, hiraganaItems } from '../items';
import { REFERENCE } from '../learner';
import type { Policy, Task } from '../policy';
import { simulate } from '../run';
import type { PolicyFactory } from '../run';
import { createProductionPolicy } from './production';
import { createRng } from '../rng';

describe('the production policy', () => {
  it('maps every sim item to the key of the model, by position', () => {
    const keys = [...ITEMS.values()];
    for (const items of [hiraganaItems(), bothTracks()]) {
      for (const item of items) {
        const entry = keys[item.id];
        expect(entry?.kana).toBe(item.kana);
        expect(entry?.track).toBe(item.track);
      }
    }
    expect(hiraganaItems()).toHaveLength(104);
    expect(bothTracks()).toHaveLength(keys.length);
    // Both factories build: the mapping is checked when the policy is created.
    createProductionPolicy()(hiraganaItems(), createRng(1));
    createProductionPolicy('katakana')(bothTracks(), createRng(1));
  });

  it('refuses items that are not the model’s', () => {
    const swapped = hiraganaItems().map((item) => ({ ...item, id: (item.id + 1) % 104 }));
    expect(() => createProductionPolicy()(swapped, createRng(1))).toThrow();
  });

  it('runs two seeds of seven days with the beginner, and again the same', () => {
    for (const seed of [1, 2]) {
      const a = simulate(createProductionPolicy(), 'beginner', seed, 7);
      const b = simulate(createProductionPolicy(), 'beginner', seed, 7);
      expect(a).toEqual(b);
      expect(a.minutesPerDay).toBeGreaterThan(0);
      expect(a.reviews).toBeGreaterThan(0);
      expect(a.unlockedWeek).toBeGreaterThan(10);
    }
  });

  it('runs with both tracks', () => {
    const result = simulate(createProductionPolicy(), 'beginner', 3, 7, REFERENCE, {
      tracks: 'both',
    });
    expect(result.unlockedWeek).toBeGreaterThan(10);
  });

  it('is asked for the forecast of the row the app shows: the next one of the selected track', () => {
    const items = bothTracks();
    const asked: (string | undefined)[] = [];
    const factory: PolicyFactory = (all, rng) => {
      const policy = createProductionPolicy('katakana')(all, rng);
      return {
        ...policy,
        forecast(ids, now, history) {
          asked.push(items[ids[0] ?? -1]?.row);
          expect(ids).toEqual(policy.nextRow?.());
          return policy.forecast?.(ids, now, history);
        },
      };
    };
    simulate(factory, 'beginner', 1, 5, REFERENCE, { tracks: 'both', forward: 1, daily: true });
    expect(asked.length).toBeGreaterThan(2);
    // Hiragana comes first in the items, and none of it is introduced.
    expect(asked[0]).toBe('katakana:vowels');
    expect(asked.every((row) => row?.startsWith('katakana:') === true)).toBe(true);
  });

  it('ends a session after 30 tasks, offers recognition with four options and starts afresh', () => {
    const items = hiraganaItems();
    const policy: Policy = createProductionPolicy()(items, createRng(5));
    let at = 0;
    const tasks: Task[] = [];
    const session = policy.session(at, true);
    for (let task = session.next(at); task !== undefined; task = session.next(at)) {
      tasks.push(task);
      session.record({ task, ok: true, ms: 800, at, wrong: undefined });
      at += 10_000;
    }
    expect(tasks.length).toBeLessThanOrEqual(30);
    expect(tasks[0]?.kind).toBe('introduction');
    expect(session.next(at)).toBeUndefined();
    for (const task of tasks.filter((t) => t.kind === 'recognition')) {
      expect(task.options).toHaveLength(4);
      expect(task.options).toContain(task.item);
    }
    expect(policy.unlocked()).toBe(tasks.filter((t) => t.kind === 'introduction').length);
    expect(policy.session(at, false).next(at)).toBeDefined();
  });

  it('records wrong answers with the kana they were confused with', () => {
    const items = hiraganaItems();
    const policy = createProductionPolicy()(items, createRng(9));
    const session = policy.session(0, true);
    const first = session.next(0);
    if (first === undefined) throw new Error('no first task');
    session.record({ task: first, ok: true, ms: 1000, at: 0, wrong: undefined });
    const second = session.next(60_000);
    if (second === undefined) throw new Error('no second task');
    session.record({ task: second, ok: false, ms: 20_000, at: 60_000, wrong: 3 });
    expect(session.next(120_000)).toBeDefined();
  });

  describe('on the production plan', () => {
    const reference = { ...REFERENCE, slip: 0.03 };

    it('plays the plan: words, the round, and a run of seven days that repeats', () => {
      const a = simulate(
        createProductionPolicy('hiragana', { plan: true }),
        'beginner',
        1,
        14,
        reference,
      );
      const b = simulate(
        createProductionPolicy('hiragana', { plan: true }),
        'beginner',
        1,
        14,
        reference,
      );
      expect(a).toEqual(b);
      expect(a.words).toBeGreaterThan(0);
      expect(a.wordsOk).toBeLessThanOrEqual(a.words);
      expect(a.unlocked).toBeGreaterThan(40);
    });

    it('turns every kind of the plan into a task and its answer into events the fold takes', () => {
      const policy = createProductionPolicy('hiragana', { plan: true })(
        hiraganaItems(),
        createRng(4),
      );
      const kinds = new Set<string>();
      let at = 0;
      for (let day = 0; day < 40; day += 1) {
        const session = policy.session(at, true);
        for (let task = session.next(at); task !== undefined; task = session.next(at)) {
          kinds.add(task.kind);
          // One answer in 13 wrong: with one in 7 every learning kana erred before it could be
          // learned across sessions (ADR 131), and no word became readable.
          const ok = task.kind === 'introduction' || task.kind === 'rule' || at % 13 !== 0;
          session.record({ task, ok, ms: 900, at, wrong: undefined });
          at += 9_000;
        }
        at += 86_400_000;
      }
      for (const kind of ['introduction', 'recall', 'recognition', 'word']) {
        expect(kinds.has(kind)).toBe(true);
      }
    });

    it('keeps the research options out of the plan path', () => {
      const plain = simulate(createProductionPolicy(), 'beginner', 2, 7);
      const same = simulate(createProductionPolicy('hiragana', { plan: false }), 'beginner', 2, 7);
      expect(same).toEqual(plain);
    });
  });
});
