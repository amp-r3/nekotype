import type {
  LearnKanaKey,
  LogEvent,
  MeaningKey,
  RuleKey,
  TaskKind,
  Track,
  WordKey,
} from '@nekotype/shared/types';
import { intIn, seededRng } from '@nekotype/shared/testing';
import { describe, expect, it } from 'vitest';
import { compareEvents } from './order';
import { createFold, foldLog } from './fold';
import { reasonOf } from './home';
import { nextTask } from './planner';
import { describe as describeState } from './view';
import type { Fold } from './fold';
import { answer, end, intro, meaning, start, testEvent, wordsEvent } from './testing';
import { readableFrom, wordEntry } from './words';
import type { WordEntry } from './words';

const OPTIONS = { stats: true };
const KEYS: readonly LearnKanaKey[] = [
  'hiragana:あ',
  'hiragana:い',
  'hiragana:か',
  'hiragana:き',
  'hiragana:きゃ',
  'hiragana:や',
  'katakana:ア',
  'katakana:カ',
];
const TASKS: readonly TaskKind[] = [
  'recall',
  'recall',
  'recall',
  'recognition',
  'contrast',
  'mismatch',
  'script',
];
const RULES: readonly RuleKey[] = ['rule:sokuon', 'rule:choon'];
const TRACKS: readonly Track[] = ['hiragana', 'katakana'];
const SET: readonly WordKey[] = ['word:これ', 'word:それ', 'word:バカ'];
const HOUR = 3_600_000;

type Rng = ReturnType<typeof seededRng>;

function pick<T>(rng: Rng, list: readonly T[]): T {
  const item = list[intIn(rng, 0, list.length - 1)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

/**
 * The events of one task at `id.at`, numbered from `id.n`: an introduction (of a kana or a rule),
 * a session start or end, an answer (a slip at times), or, as P9 logs them, a word of 2–4 kana with
 * a rule token at times, or a run of 3–5 kana, every event of it at the same `at` (P9 plan, D9);
 * or, as P11 logs them, a row of a placement test of 1–5 kana, its `test` event first at times; or,
 * as P13 logs them, the start of a word session, an introduction of a word or an answer about one.
 */
function taskEvents(rng: Rng, dev: string, at: number, n0: number): LogEvent[] {
  let n = n0 - 1;
  const id = () => ({ at, dev, n: (n += 1) });
  const typed = (k: LearnKanaKey, task: TaskKind, w: string | null) => {
    const ok = rng.next() < 0.75;
    const slip = !ok && rng.next() < 0.5;
    return answer(k, {
      ...id(),
      task,
      ok,
      ms: intIn(rng, 300, 4000),
      wrong: ok || slip ? null : pick(rng, KEYS),
      misses: ok ? 0 : slip ? 1 : intIn(rng, 2, 9),
      w,
    });
  };
  const roll = rng.next();
  if (roll < 0.05) return [start(pick(rng, [-300, 0, 60, 540]), id())];
  if (roll < 0.1) return [end(id())];
  if (roll < 0.22) return [intro(pick(rng, KEYS), id())];
  if (roll < 0.25) return [intro(pick(rng, RULES), id())];
  if (roll < 0.35) {
    const keys = Array.from({ length: intIn(rng, 2, 4) }, () => pick(rng, KEYS));
    const w = keys.join('').replaceAll(/hiragana:|katakana:/gu, '');
    const events = keys.map((k) => typed(k, 'word', w));
    if (rng.next() < 0.4) {
      const ok = rng.next() < 0.7;
      const rule = answer(pick(rng, RULES), {
        ...id(),
        task: 'word',
        ok,
        ms: 0,
        misses: ok ? 0 : 1,
        w,
      });
      events.splice(intIn(rng, 0, events.length), 0, rule);
      // Reading order is the order of `n`.
      return events.map((e, i) => ({ ...e, n: n0 + i }));
    }
    return events;
  }
  if (roll < 0.4) {
    return Array.from({ length: intIn(rng, 3, 5) }, () => typed(pick(rng, KEYS), 'fluency', null));
  }
  if (roll < 0.46) {
    const tz = pick(rng, [-300, 0, 540]);
    const test = rng.next() < 0.3 ? [testEvent(pick(rng, TRACKS), tz, id())] : [];
    // Right, a typo of 1–2 keys, 3–9 keys, a reveal or a named kana (P11 plan, D2).
    const placed = Array.from({ length: intIn(rng, 1, 5) }, () => {
      const r = rng.next();
      return answer(pick(rng, KEYS), {
        ...id(),
        task: 'place',
        ok: r < 0.6,
        ms: intIn(rng, 300, 4000),
        misses: r < 0.6 ? 0 : r < 0.75 ? intIn(rng, 1, 2) : r < 0.85 ? intIn(rng, 3, 9) : 0,
        hint: r >= 0.85 && r < 0.93,
        wrong: r >= 0.93 ? pick(rng, KEYS) : null,
      });
    });
    return [...test, ...placed];
  }
  if (roll < 0.62) {
    if (rng.next() < 0.2) return [wordsEvent(pick(rng, [-300, 0, 540]), id())];
    const k = pick(rng, SET);
    if (rng.next() < 0.2) return [intro(k, id())];
    const a = pick(rng, ['right', 'right', 'right', 'wrong', 'unknown'] as const);
    const others: readonly MeaningKey[] = [...SET.filter((key) => key !== k), 'spare:x'];
    const wrong = a === 'wrong' ? pick(rng, others) : null;
    return [meaning(k, { ...id(), q: pick(rng, ['known', 'check', 'check', 'round']), a, wrong })];
  }
  const task = pick(rng, TASKS);
  if (task === 'recall') return [typed(pick(rng, KEYS), 'recall', null)];
  const ok = rng.next() < 0.75;
  return [
    answer(pick(rng, KEYS), {
      ...id(),
      task,
      ok,
      ms: intIn(rng, 300, 4000),
      wrong: ok ? null : pick(rng, KEYS),
      alt: pick(rng, [null, pick(rng, KEYS)]),
    }),
  ];
}

/** One device's events: its own `n` and a clock that never goes back, with ties and big gaps. */
function deviceLog(rng: Rng, dev: string, length: number, startAt: number): LogEvent[] {
  const log: LogEvent[] = [];
  let at = startAt;
  while (log.length < length) {
    at += rng.next() < 0.1 ? intIn(rng, HOUR, 30 * HOUR) : intIn(rng, 0, 20_000);
    log.push(...taskEvents(rng, dev, at, log.length + 1));
  }
  return log;
}

function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = intIn(rng, 0, i);
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

const sorted = (events: readonly LogEvent[]) => [...events].sort(compareEvents);

/** What a device does with events it receives: apply, and fold the whole log on `out-of-order`. */
function receive(fold: Fold, own: Map<string, LogEvent>, incoming: readonly LogEvent[]): Fold {
  let needsReplay = false;
  for (const e of sorted(incoming)) {
    own.set(`${e.dev}:${e.n}`, e);
    if (fold.apply(e) === 'out-of-order') needsReplay = true;
  }
  return needsReplay ? foldLog(own.values(), OPTIONS) : fold;
}

describe('the fold is a function of the set of events (ADR 100, point 1)', () => {
  it('gives one snapshot for any order of delivery, with repeats', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(seed);
      const devs = ['a', 'b', 'c'].slice(0, intIn(rng, 2, 3));
      const events = devs.flatMap((dev) => deviceLog(rng, dev, intIn(rng, 5, 60), 1_000_000));
      const reference = foldLog(sorted(events), OPTIONS);
      const noisy = shuffle(rng, [...events, ...events.filter(() => rng.next() < 0.3)]);
      const got = foldLog(noisy, OPTIONS);
      expect(got.snapshot(), `seed ${seed}`).toEqual(reference.snapshot());
      expect(got.last).toEqual(reference.last);
    }
  });

  it('gives the same result for incremental apply in sorted order as for foldLog', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(1000 + seed);
      const events = ['a', 'b'].flatMap((dev) => deviceLog(rng, dev, intIn(rng, 5, 60), 0));
      const fold = createFold(OPTIONS);
      for (const e of sorted(events)) expect(fold.apply(e)).toBe('applied');
      expect(fold.snapshot(), `seed ${seed}`).toEqual(foldLog(events, OPTIONS).snapshot());
      // The live statistics, the placement test's included, are those of the snapshot.
      expect(fold.stats, `seed ${seed}`).toEqual(fold.snapshot().stats);
    }
  });

  it('converges for devices that exchange batches with 30% failed syncs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(5000 + seed);
      const devs = ['a', 'b', 'c'].slice(0, intIn(rng, 2, 3));
      const logs = new Map(devs.map((dev) => [dev, new Map<string, LogEvent>()]));
      const folds = new Map(devs.map((dev) => [dev, createFold(OPTIONS)]));
      const counters = new Map(devs.map((dev) => [dev, 0]));
      let clock = 1_000_000;

      const exchange = (from: string, to: string): void => {
        const have = logs.get(to);
        const source = logs.get(from);
        const fold = folds.get(to);
        if (have === undefined || source === undefined || fold === undefined) return;
        const missing = [...source].filter(([key]) => !have.has(key)).map(([, e]) => e);
        folds.set(to, receive(fold, have, missing));
      };

      for (let step = 0; step < 40; step++) {
        const dev = pick(rng, devs);
        clock += intIn(rng, 0, 5000);
        const task = taskEvents(rng, dev, clock, (counters.get(dev) ?? 0) + 1);
        counters.set(dev, (counters.get(dev) ?? 0) + task.length);
        const own = logs.get(dev);
        const fold = folds.get(dev);
        if (own === undefined || fold === undefined) continue;
        folds.set(dev, receive(fold, own, task));
        if (rng.next() < 0.5) {
          const other = pick(rng, devs);
          if (other !== dev && rng.next() >= 0.3) exchange(dev, other);
          if (other !== dev && rng.next() >= 0.3) exchange(other, dev);
        }
      }
      for (let round = 0; round < 2; round++) {
        for (const a of devs) for (const b of devs) if (a !== b) exchange(a, b);
      }

      const all = [...logs.values()].flatMap((log) => [...log.values()]);
      const reference = foldLog(all, OPTIONS).snapshot();
      for (const dev of devs) {
        expect(folds.get(dev)?.snapshot(), `seed ${seed} device ${dev}`).toEqual(reference);
      }
    }
  });
});

/** Words of the kana and rules of the logs above, some with a rule. */
const WORDS: readonly WordEntry[] = [
  'あい',
  'かき',
  'きゃあ',
  'いや',
  'あっか',
  'やっきゃ',
  'アカ',
  'アーカ',
  'カッアー',
]
  .map(wordEntry)
  .flatMap((word) => (word === null ? [] : [word]));

function readableSet(fold: Fold): ReadonlySet<string> {
  const { stats } = fold;
  if (stats === null) throw new Error('no statistics');
  return new Set(WORDS.filter((word) => readableFrom(stats, word) !== null).map((w) => w.text));
}

describe('the words the learner can read never shrink (P12 plan, D1)', () => {
  it('holds for every prefix of the fold of two devices, and with the second inserted earlier', () => {
    expect(WORDS).toHaveLength(9);
    let partial = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(9000 + seed);
      const first = deviceLog(rng, 'a', intIn(rng, 5, 60), 1_000_000);
      // The second device's clock starts earlier: its events sort among and before the first's.
      const second = deviceLog(rng, 'b', intIn(rng, 5, 60), intIn(rng, 0, 1_200_000));
      const all = foldLog([...first, ...second], OPTIONS);
      const whole = readableSet(all);
      if (whole.size > 0 && whole.size < WORDS.length) partial += 1;
      const fold = createFold(OPTIONS);
      for (const e of sorted([...first, ...second])) {
        fold.apply(e);
        for (const text of readableSet(fold)) expect(whole.has(text), `seed ${seed}`).toBe(true);
      }
      // The first device alone, then the second's events delivered later.
      const alone = readableSet(foldLog(first, OPTIONS));
      for (const text of alone) expect(whole.has(text), `seed ${seed}`).toBe(true);
      const merged = receive(
        foldLog(first, OPTIONS),
        new Map(first.map((e) => [`${e.dev}:${e.n}`, e])),
        second,
      );
      expect(readableSet(merged), `seed ${seed}`).toEqual(whole);
    }
    // The logs reach some words and not others.
    expect(partial).toBeGreaterThan(50);
  });
});

describe('the reason of Continue agrees with the planner on random logs', () => {
  const classOf = (task: ReturnType<typeof nextTask>): string => {
    if (task === null) return 'none';
    if (task.kind === 'introduction') return `new:${task.key}`;
    return task.kind === 'recall' && task.review ? 'review' : 'learning';
  };

  it('holds at prefixes of 80 logs of two devices, for both tracks and both draws', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) {
      const rng = seededRng(seed);
      const events = sorted([
        ...deviceLog(rng, 'd1', 60, 1_000_000),
        ...deviceLog(rng, 'd2', 60, 1_500_000),
      ]);
      const fold = createFold(OPTIONS);
      events.forEach((event, i) => {
        fold.apply(event);
        if (i % 12 !== 11) return;
        const { state, stats } = fold.snapshot();
        if (stats === null) throw new Error('no stats');
        const view = describeState(state, stats);
        for (const track of ['hiragana', 'katakana'] as const) {
          // `now` after the last event and well after it, so `none` and `review` can occur.
          for (const now of [event.at + 1000, event.at + 90 * 86_400_000]) {
            const reason = reasonOf(state, view, { now, track });
            const ctx = { now, track, previous: null } as const;
            const low = classOf(nextTask(state, { ...ctx, rng: { next: () => 0 } }));
            const high = classOf(nextTask(state, { ...ctx, rng: { next: () => 0.99 } }));
            const at = `seed ${seed} event ${i} ${track} ${now}`;
            expect(low, at).toBe(high);
            kinds.add(reason.kind);
            if (reason.kind === 'new') expect(low, at).toBe(`new:${reason.key}`);
            else if (reason.kind === 'review') expect(low, at).toBe('review');
            else if (reason.kind === 'none') {
              expect(low, at).toBe('none');
              expect(reason.nextAt, at).toBeGreaterThan(now);
            } else expect(low, at).toBe('learning');
          }
        }
      });
    }
    // Weak kana come from the generator's wrong answers and confusions. `none` needs a track that
    // is fully introduced, which these few keys never give: `home.test.ts` builds that state.
    expect([...kinds].sort()).toEqual(['learning', 'new', 'review', 'weak']);
  });
});
