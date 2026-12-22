import type { LearnKanaKey, Rng } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  FORECAST_MAX_SESSIONS,
  GAP_MIN_MS,
  HORIZON_DEFAULT_MS,
  SITTING_DEFAULT_MS,
  TASK_DEFAULT_MS,
} from './constants';
import { foldLog } from './fold';
import type { ItemState, ModelState } from './fold';
import { forecastRow, habitsOf, nextRow, outlineSession, startOf } from './forecast';
import { trackItems, trackRows } from './items';
import { syntheticLog } from './testing';
import { answer, intro, meaning, testEvent, wordsEvent } from './testing/events';

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

const EMPTY = foldLog([], { stats: false }).state;

function withLearner(over: Partial<ModelState['learner']>): ModelState {
  return { ...EMPTY, learner: { ...EMPTY.learner, ...over } };
}

function learned(lastAt: number, stability: number): ItemState {
  return {
    phase: 'learned',
    memory: { stability, difficulty: 5 },
    lastAt,
    lastDay: 0,
    streak: 5,
    lastTask: 0,
    stepAt: lastAt,
  };
}

/** Every hiragana learned for good: the planner has nothing to offer on the hiragana track. */
function allHiraganaLearned(): ModelState {
  const items = new Map<LearnKanaKey, ItemState>();
  for (const item of trackItems('hiragana')) items.set(item.key, learned(0, 36_500));
  return { ...EMPTY, items };
}

const ctx = (now = 0, seed = 1) => ({ now, track: 'hiragana' as const, rng: seeded(seed) });

describe('habitsOf', () => {
  it('has defaults for an empty log', () => {
    expect(habitsOf(EMPTY)).toEqual({
      sittingMs: SITTING_DEFAULT_MS,
      gapMs: HORIZON_DEFAULT_MS,
      taskMs: TASK_DEFAULT_MS,
      shares: null,
    });
  });

  it('takes medians, and the sitting adds one task interval', () => {
    const habits = habitsOf(
      withLearner({
        sittings: [100_000, 400_000, 200_000],
        taskMs: Array.from({ length: 25 }, () => 3_000),
        gaps: [10_000_000, 50_000_000, 20_000_000],
      }),
    );
    expect(habits).toMatchObject({ sittingMs: 203_000, gapMs: 20_000_000, taskMs: 3_000 });
  });

  it('keeps the default task time below OUTCOMES_MIN intervals, but still adds the median', () => {
    const habits = habitsOf(withLearner({ sittings: [100_000], taskMs: [2_000] }));
    expect(habits.taskMs).toBe(TASK_DEFAULT_MS);
    expect(habits.sittingMs).toBe(102_000);
  });

  it('adds the default task time to a sitting when no interval is known', () => {
    expect(habitsOf(withLearner({ sittings: [100_000] })).sittingMs).toBe(
      100_000 + TASK_DEFAULT_MS,
    );
  });

  it('gives shares from 20 learning outcomes, and the learning share for reviews until 20 of them', () => {
    const learning = [
      ...Array.from({ length: 15 }, () => true),
      ...Array.from({ length: 5 }, () => false),
    ];
    const only = habitsOf(withLearner({ outcomes: { learning, review: [true] } }));
    expect(only.shares).toEqual({ learning: 0.75, review: 0.75 });
    const review = Array.from({ length: 20 }, (_, i) => i % 2 === 0);
    const both = habitsOf(withLearner({ outcomes: { learning, review } }));
    expect(both.shares).toEqual({ learning: 0.75, review: 0.5 });
    const few = habitsOf(
      withLearner({ outcomes: { learning: learning.slice(0, 19), review: [] } }),
    );
    expect(few.shares).toBeNull();
  });
});

describe('nextRow', () => {
  it('is the first row with a kana not introduced', () => {
    expect(nextRow(EMPTY, 'hiragana')).toBe('hiragana:vowels');
    const first = trackItems('hiragana')[0];
    const state = foldLog([intro(first?.key ?? 'hiragana:あ')], { stats: false }).state;
    // The row of あ is complete only when all five are in.
    expect(nextRow(state, 'hiragana')).toBe('hiragana:vowels');
  });

  it('moves on when a row is complete, and is null when every kana is introduced', () => {
    const rowA = trackItems('hiragana').filter((item) => item.row === 'hiragana:vowels');
    const events = rowA.map((item, i) => intro(item.key, { n: i + 1, at: i }));
    const state = foldLog(events, { stats: false }).state;
    expect(nextRow(state, 'hiragana')).not.toBe('hiragana:vowels');
    expect(nextRow(allHiraganaLearned(), 'hiragana')).toBeNull();
    expect(nextRow(allHiraganaLearned(), 'katakana')).toBe('katakana:vowels');
  });
});

describe('forecastRow', () => {
  const habits = habitsOf(EMPTY);
  const forecast = (seed: number, history: { forecast: number; actual: number }[] = []) =>
    forecastRow(EMPTY, 'hiragana:vowels', { ...ctx(0, seed), habits, history });

  it('orders low, median and high, and is the same for the same seed', () => {
    const f = forecast(1);
    expect(f.low).toBeLessThanOrEqual(f.median);
    expect(f.median).toBeLessThanOrEqual(f.high);
    expect(f.raw).toBe(f.median);
    expect(f.row).toBe('hiragana:vowels');
    expect(forecast(1)).toEqual(f);
    expect(f.median).toBeGreaterThan(0);
  });

  it('does not change the state it plays', () => {
    const before = JSON.stringify([...EMPTY.items]);
    forecast(2);
    expect(JSON.stringify([...EMPTY.items])).toBe(before);
  });

  it('leaves the forecast as it is with fewer than 3 settled forecasts', () => {
    const f = forecast(3, [
      { forecast: 2, actual: 8 },
      { forecast: 2, actual: 8 },
    ]);
    expect(f).toEqual(forecast(3));
  });

  it('multiplies by the median ratio of the last settled forecasts', () => {
    const plain = forecast(4);
    const history = [
      { forecast: 2, actual: 4 },
      { forecast: 3, actual: 6 },
      { forecast: 4, actual: 8 },
    ];
    const f = forecast(4, history);
    expect(f.raw).toBe(plain.raw);
    expect(f.median).toBe(Math.max(1, Math.round(plain.median * 2)));
    expect(f.low).toBe(Math.max(1, Math.round(plain.low * 2)));
    expect(f.high).toBe(Math.max(1, Math.round(plain.high * 2)));
  });

  it('uses only the last 10 settled forecasts', () => {
    const history = [
      ...Array.from({ length: 10 }, () => ({ forecast: 1, actual: 1 })),
      ...Array.from({ length: 5 }, () => ({ forecast: 1, actual: 3 })),
    ];
    // The last 10: five of ratio 1 and five of ratio 3; the element at index 5 is 3.
    expect(forecast(5, history).median).toBe(Math.round(forecast(5).median * 3));
  });

  it('is FORECAST_MAX_SESSIONS + 1 when the play never reaches the row', () => {
    // Nothing introduces a katakana from the hiragana track while hiragana are still to come.
    const f = forecastRow(EMPTY, 'katakana:vowels', { ...ctx(0, 6), habits, history: [] });
    expect(f).toMatchObject({
      low: FORECAST_MAX_SESSIONS + 1,
      median: FORECAST_MAX_SESSIONS + 1,
      high: FORECAST_MAX_SESSIONS + 1,
    });
  });

  describe('corrected, with plays that do not reach the row within 60 sessions', () => {
    const NOT_REACHED = FORECAST_MAX_SESSIONS + 1;
    /** Three settled forecasts whose median ratio is `actual / forecast`. */
    const settled = (actual: number, forecast: number) =>
      Array.from({ length: 3 }, () => ({ forecast, actual }));
    /** 9 right answers of 10: most plays open the row within 60 sessions, the slowest do not. */
    const slow = (history: { forecast: number; actual: number }[] = []) =>
      forecastRow(EMPTY, 'hiragana:k', {
        ...ctx(),
        habits: { ...habits, shares: { learning: 0.9, review: 0.9 } },
        history,
      });

    it('does not correct "not within 60 sessions": it is no number of sessions', () => {
      const plain = slow();
      expect(plain.median).toBeLessThanOrEqual(FORECAST_MAX_SESSIONS);
      expect(plain.high).toBe(NOT_REACHED);
      const halved = slow(settled(1, 2));
      expect(halved.raw).toBe(plain.raw);
      expect(halved.median).toBe(Math.round(plain.median / 2));
      expect(halved.high).toBe(NOT_REACHED);
    });

    it('says "not within 60 sessions" for a corrected number over 60', () => {
      const plain = slow();
      expect(plain.median * 2).toBeGreaterThan(NOT_REACHED);
      const doubled = slow(settled(2, 1));
      expect(doubled.raw).toBe(plain.raw);
      expect(doubled.median).toBe(NOT_REACHED);
      expect(doubled.high).toBe(NOT_REACHED);
    });
  });

  it('stops at the sitting guard when there is nothing to play', () => {
    const f = forecastRow(allHiraganaLearned(), 'katakana:vowels', {
      ...ctx(0, 7),
      habits: habitsOf(allHiraganaLearned()),
      history: [],
    });
    expect(f.median).toBe(FORECAST_MAX_SESSIONS + 1);
  });

  it('plays with the shares of the learner when it has them', () => {
    const shares = { learning: 1, review: 1 };
    const sure = forecastRow(EMPTY, 'hiragana:vowels', {
      ...ctx(0, 8),
      habits: { ...habits, shares },
      history: [],
    });
    const lost = forecastRow(EMPTY, 'hiragana:vowels', {
      ...ctx(0, 8),
      habits: { ...habits, shares: { learning: 0, review: 0 } },
      history: [],
    });
    expect(sure.median).toBeLessThanOrEqual(lost.median);
  });

  it('starts a new sitting when the last task is over an hour old, and carries on one that is not', () => {
    const recent = withLearner({ lastTaskAt: 1_000, sittingStart: 0 });
    const old = withLearner({ lastTaskAt: 0, sittingStart: 0 });
    for (const [state, now] of [
      [recent, 2_000],
      [old, 10_000_000],
    ] as const) {
      const f = forecastRow(state, 'hiragana:vowels', {
        now,
        track: 'hiragana',
        rng: seeded(9),
        habits,
        history: [],
      });
      expect(f.median).toBeGreaterThan(0);
    }
  });

  it('refuses a row that is not in the tables', () => {
    expect(() => forecastRow(EMPTY, 'hiragana:zz', { ...ctx(), habits, history: [] })).toThrow();
  });

  it('plays in the zone of a device that has one', () => {
    const state = withLearner({ tz: { phone: 540 } });
    expect(
      forecastRow(state, 'hiragana:vowels', { ...ctx(0, 10), habits, history: [] }).median,
    ).toBeGreaterThan(0);
  });
});

describe('outlineSession', () => {
  it('counts the tasks of the next session of an empty log (a seeded play: no kana is learned within it, ADR 131)', () => {
    expect(outlineSession(EMPTY, ctx())).toEqual({
      reviews: 0,
      learning: 25,
      introductions: 5,
      words: 0,
      rows: ['hiragana:vowels'],
    });
  });

  it('puts the reviews that are due first', () => {
    const items = new Map<LearnKanaKey, ItemState>([
      ['hiragana:あ', learned(0, 0.1)],
      ['hiragana:い', learned(0, 0.1)],
    ]);
    const outline = outlineSession({ ...EMPTY, items }, ctx(10 * 86_400_000));
    expect(outline.reviews).toBeGreaterThanOrEqual(2);
    expect(outline.reviews + outline.learning + outline.introductions).toBeLessThanOrEqual(30);
  });

  it('is empty when nothing is left', () => {
    expect(outlineSession(allHiraganaLearned(), ctx())).toEqual({
      reviews: 0,
      learning: 0,
      introductions: 0,
      words: 0,
      rows: [],
    });
  });

  it('has word slots once a word of the track is among the recent ones', () => {
    const withWords = (words: readonly string[]) => outlineSession(withLearner({ words }), ctx());
    const total = (o: ReturnType<typeof outlineSession>): number =>
      o.reviews + o.learning + o.introductions + o.words;
    const named = withWords(['あい']);
    expect(named.words).toBe(5);
    expect(total(named)).toBe(30);
    expect(total(named) - named.words).toBe(25);
    // A word of the other track: as without one.
    expect(withWords(['アイ'])).toEqual(outlineSession(EMPTY, ctx()));
    const katakana = outlineSession(withLearner({ words: ['アイ'] }), {
      ...ctx(),
      track: 'katakana',
    });
    expect(katakana.words).toBe(5);
    expect(
      outlineSession(withLearner({ words: ['あい'] }), { ...ctx(), track: 'katakana' }).words,
    ).toBe(0);
  });

  it('lists the rows of the kana it introduces once each, in the order met (P16 plan, D15)', () => {
    const keys: readonly LearnKanaKey[] = ['hiragana:あ', 'hiragana:い', 'hiragana:う'];
    const items = new Map(keys.map((key) => [key, learned(0, 36_500)] as const));
    const outline = outlineSession({ ...EMPTY, items }, ctx());
    expect(outline.introductions).toBe(5);
    expect(outline.rows).toEqual(['hiragana:vowels', 'hiragana:k']);
  });

  it('has no word when the planner offers nothing', () => {
    const state = allHiraganaLearned();
    const outline = outlineSession(
      { ...state, learner: { ...state.learner, words: ['あい'] } },
      ctx(),
    );
    expect(outline.words).toBe(0);
  });
});

describe('the forecast and the words', () => {
  it('plays the planner alone: a recent word changes nothing', () => {
    const forecast = (words: readonly string[]) =>
      forecastRow(withLearner({ words }), 'hiragana:k', {
        ...ctx(),
        habits: habitsOf(EMPTY),
        history: [],
      });
    expect(forecast(['あい'])).toEqual(forecast([]));
  });
});

describe('where the forecast starts (P16 plan, D13)', () => {
  const log = syntheticLog({ answers: 400, seed: 3 });
  const state = foldLog(log, { stats: false }).state;
  const habits = habitsOf(state);
  const last = state.learner.lastTaskAt ?? 0;
  const row = nextRow(state, 'hiragana') ?? 'hiragana:vowels';
  const at = (s: ModelState, now: number) =>
    forecastRow(s, row, { now, track: 'hiragana', rng: seeded(11), habits, history: [] });

  it('reads the log: one task after the last within the hour, then one usual gap after it', () => {
    expect(startOf(state, habits, last + GAP_MIN_MS)).toEqual({
      at: last + habits.taskMs,
      sitting: state.learner.sittingStart,
    });
    const next = last + habits.gapMs;
    for (const now of [last + GAP_MIN_MS + 1, next, next + DAY_MS - 1]) {
      expect(startOf(state, habits, now)).toEqual({ at: next, sitting: next });
    }
    // Moved on by the whole days that have passed since.
    expect(startOf(state, habits, next + 2 * DAY_MS + 5)).toEqual({
      at: next + 2 * DAY_MS,
      sitting: next + 2 * DAY_MS,
    });
    expect(startOf(EMPTY, habits, 42)).toEqual({ at: 42, sitting: 42 });
  });

  it('is the same at any moment of the hour after the last task, then up to a day after the usual gap', () => {
    const within = at(state, last + 1);
    for (const now of [last + 60_000, last + GAP_MIN_MS / 2, last + GAP_MIN_MS]) {
      expect(at(state, now)).toEqual(within);
    }
    const later = at(state, last + GAP_MIN_MS + 1);
    for (const now of [last + habits.gapMs, last + habits.gapMs + DAY_MS - 1]) {
      expect(at(state, now)).toEqual(later);
    }
  });

  it('is the same after a placement test alone, which moves no clock', () => {
    const rowKeys = trackRows('hiragana')[0]?.keys ?? [];
    const events = [
      testEvent('hiragana', 0, { at: 1_000, n: 1 }),
      ...rowKeys.map((k, i) => answer(k, { at: 2_000, n: i + 2, task: 'place' })),
    ];
    const tested = foldLog(events, { stats: false }).state;
    expect(tested.learner.lastTaskAt).toBeNull();
    const plain = habitsOf(tested);
    const from = startOf(tested, plain, 2_000 + 60_000);
    expect(from).toEqual({ at: 2_000 + plain.gapMs, sitting: 2_000 + plain.gapMs });
    const forecast = (now: number) =>
      forecastRow(tested, 'hiragana:k', {
        now,
        track: 'hiragana',
        rng: seeded(12),
        habits: plain,
        history: [],
      });
    expect(forecast(2_000 + plain.gapMs + DAY_MS - 1)).toEqual(forecast(2_000 + 60_000));
  });

  it('never begins before a placement test taken after the last task', () => {
    const testAt = last + 5 * DAY_MS;
    const rowKeys = trackRows('katakana')[0]?.keys ?? [];
    const events = [
      ...log,
      testEvent('katakana', 0, { at: testAt, n: 1 }),
      ...rowKeys.map((k, i) => answer(k, { at: testAt, n: i + 2, task: 'place' })),
    ];
    const tested = foldLog(events, { stats: false }).state;
    expect(tested.learner.lastTaskAt).toBe(last);
    const plain = habitsOf(tested);
    // Within the hour of the last task: not before the test either.
    const soon = foldLog(
      [
        ...log,
        testEvent('katakana', 0, { at: last + 600_000, n: 1 }),
        ...rowKeys.map((k, i) => answer(k, { at: last + 600_000, n: i + 2, task: 'place' })),
      ],
      { stats: false },
    ).state;
    expect(startOf(soon, habitsOf(soon), last + 1_200_000).at).toBe(last + 600_000);
    // Later: one usual gap after the test, not after the last task.
    expect(startOf(tested, plain, testAt + 2 * GAP_MIN_MS)).toEqual({
      at: testAt + plain.gapMs,
      sitting: testAt + plain.gapMs,
    });
  });

  it('keeps what is left of the sitting after a word session (P13 plan, D3)', () => {
    const from = last + 60_000;
    // Ten words, 8 s apart: the reading as an answer of the rule, which grades no kana.
    const read = Array.from({ length: 10 }, (_, i) => {
      const id = { at: from + i * 8_000, dev: 'w', n: 2 * i + 2 };
      return [
        answer('rule:sokuon', { ...id, task: 'word', w: 'きって' }),
        meaning('word:きって', { ...id, at: id.at + 3_000, n: id.n + 1 }),
      ];
    }).flat();
    const events = [...log, wordsEvent(0, { at: from, dev: 'w', n: 1 }), ...read];
    const after = foldLog(events, { stats: false }).state;
    const end = from + 72_000;
    expect(after.learner.lastTaskAt).toBe(end);
    expect(habitsOf(after)).toEqual(habits);
    // As if the learner had waited: what is left of the sitting is the same, only later.
    const { sittingStart } = state.learner;
    if (sittingStart === null) throw new Error('no sitting');
    const moved = { lastTaskAt: end, sittingStart: sittingStart + (end - last) };
    const waited: ModelState = { ...state, learner: { ...state.learner, ...moved } };
    expect(startOf(after, habits, end + 1)).toEqual({
      at: end + habits.taskMs,
      sitting: moved.sittingStart,
    });
    for (const now of [end + 1, end + 2 * GAP_MIN_MS]) {
      expect(at(after, now)).toEqual(at(waited, now));
    }
  });

  it('begins the next sitting one usual gap after words alone', () => {
    const at0 = last + 2 * DAY_MS;
    const alone = [
      wordsEvent(0, { at: at0, dev: 'w', n: 1 }),
      answer('rule:sokuon', { at: at0, dev: 'w', n: 2, task: 'word', w: 'きって' }),
    ];
    const after = foldLog([...log, ...alone], { stats: false }).state;
    const next = at0 + habitsOf(after).gapMs;
    expect(startOf(after, habitsOf(after), at0 + 60_000)).toEqual({ at: next, sitting: next });
  });
});
