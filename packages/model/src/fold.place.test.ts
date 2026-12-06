import type { AnswerEvent, LearnKanaKey, LogEvent, Track } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, GAP_MIN_MS, GRADUATE, STEP_MS } from './constants';
import { createFold, foldLog } from './fold';
import type { Fold, LearnerState } from './fold';
import { habitsOf } from './forecast';
import { firstMemory, nextMemory } from './fsrs';
import { trackRows } from './items';
import type { RowId } from './items';
import { answer, intro, learnAts, start, testEvent } from './testing';
import { describe as describeView } from './view';

// The fold of the placement test (P11 plan, D2): `place` answers and `test` events.

const A = 'hiragana:あ';
const KA = 'hiragana:か';
const KI = 'hiragana:き';
const GA = 'hiragana:が';
const GI = 'hiragana:ぎ';
const SA = 'hiragana:さ';
const CHI = 'hiragana:ち';
const KATA_A = 'katakana:ア';

/** A `place` answer, right unless `over` says otherwise. */
function place(k: LearnKanaKey, over: Partial<Omit<AnswerEvent, 't' | 'k'>> = {}): AnswerEvent {
  return answer(k, { task: 'place', ms: 900, ...over });
}

/** The events numbered 1, 2, 3, … in their order, on device `d1` unless one says otherwise. */
function numbered(events: readonly LogEvent[]): LogEvent[] {
  return events.map((event, i) => ({ ...event, n: i + 1 }));
}

function folded(events: readonly LogEvent[]): Fold {
  return foldLog(numbered(events), { stats: true });
}

function rowKeys(track: Track, row: string): readonly LearnKanaKey[] {
  const found = trackRows(track).find((r) => r.id === `${track}:${row}`);
  if (found === undefined) throw new Error(`no row ${row}`);
  return found.keys;
}

/** The answers of one test row at `at`: `right` decides each kana. */
function row(
  track: Track,
  id: string,
  at: number,
  right: (key: LearnKanaKey) => boolean,
): AnswerEvent[] {
  return rowKeys(track, id).map((key) =>
    right(key) ? place(key, { at }) : place(key, { at, ok: false, hint: true }),
  );
}

function viewOf(fold: Fold) {
  const { state, stats } = fold.snapshot();
  if (stats === null) throw new Error('no statistics');
  return describeView(state, stats);
}

function stats(fold: Fold) {
  const s = fold.stats;
  if (s === null) throw new Error('no statistics');
  return s;
}

/** Five recalls on `key`, each after its step: learned (ADR 131). */
function learned(key: LearnKanaKey, at: number): LogEvent[] {
  return [intro(key, { at }), ...learnAts(at).map((t) => answer(key, { at: t }))];
}

describe('a place answer on a new kana', () => {
  it('introduces it as learned with the first memory of good, at the number of sessions before', () => {
    const fold = folded([
      start(0, { at: 500 }),
      testEvent('hiragana', 0, { at: 1000 }),
      place(KA, { at: 1000 }),
      place(KI, { at: 1000, ok: false, misses: 2 }),
    ]);
    const item = {
      phase: 'learned',
      memory: firstMemory(3),
      lastAt: 1000,
      lastDay: 0,
      streak: GRADUATE,
      lastTask: 0,
      stepAt: 1000,
    };
    expect(fold.state.items.get(KA)).toEqual(item);
    // Two rejected keys that named no kana, and no reveal: a typo, right (D2).
    expect(fold.state.items.get(KI)).toEqual(item);
    // One row is one task.
    expect(fold.state.learner.tasks).toBe(1);
    expect([...stats(fold).introducedIn]).toEqual([
      [KA, 1],
      [KI, 1],
    ]);
    expect([...stats(fold).placedAt]).toEqual([
      [KA, 1000],
      [KI, 1000],
    ]);
  });

  it('leaves it new when not ok with no rejected key or 3, a reveal or a named kana', () => {
    const fold = folded([
      // Not `ok` with no rejected key and no reveal is no typo (D2).
      place(A, { at: 1000, ok: false, misses: 0 }),
      place(KA, { at: 1000, ok: false, misses: 3 }),
      place(KI, { at: 1000, ok: false, hint: true }),
      place(SA, { at: 1000, ok: false, misses: 1, wrong: CHI }),
    ]);
    expect(fold.state.items.size).toBe(0);
    expect(stats(fold).introducedIn.size).toBe(0);
    expect([...fold.state.confusions].map(([k, r]) => [k, [...r]])).toEqual([[SA, [[CHI, 1]]]]);
  });

  it('gives its parts no credit, and they need not be learned', () => {
    const before = folded(learned(KA, 1000));
    const ka = before.snapshot().state.items.get(KA);
    const at = 100 * STEP_MS;
    const fold = folded([...learned(KA, 1000), place(GA, { at }), place(GI, { at })]);
    expect(fold.state.items.get(KA)).toEqual(ka);
    expect(fold.state.items.get(GA)?.phase).toBe('learned');
    // ぎ is placed though き, its part, was never seen.
    expect(fold.state.items.get(GI)?.phase).toBe('learned');
    expect(fold.state.items.has(KI)).toBe(false);
  });

  it('takes the day of the zone a test set', () => {
    const at = DAY_MS - 60_000;
    expect(folded([place(A, { at })]).state.items.get(A)?.lastDay).toBe(0);
    const fold = folded([testEvent('hiragana', 540, { at }), place(A, { at })]);
    expect(fold.state.items.get(A)?.lastDay).toBe(1);
  });
});

describe('a place answer on an introduced kana', () => {
  it('is good and counts by the step rule when right, and again when wrong (ADR 131)', () => {
    const base = [intro(KA, { at: 1000 })];
    // Before the step has passed: graded good, no count.
    const early = folded([...base, place(KA, { at: 6000 })]);
    expect(early.state.items.get(KA)).toMatchObject({
      phase: 'learning',
      streak: 0,
      stepAt: 1000,
      memory: nextMemory(firstMemory(1), 3, 5000 / DAY_MS, true),
    });
    const late = 1000 + STEP_MS;
    const counted = folded([...base, place(KA, { at: late, ok: false, misses: 2 })]);
    expect(counted.state.items.get(KA)).toMatchObject({ streak: 1, stepAt: late });
    const wrong = folded([
      ...base,
      place(KA, { at: late }),
      place(KA, { at: late + 5000, ok: false, hint: true }),
    ]);
    expect(wrong.state.items.get(KA)).toMatchObject({
      phase: 'learning',
      streak: 0,
      stepAt: late + 5000,
    });
  });

  it('keeps a learned kana learned when right and sends it back when wrong', () => {
    const at = 1000 + 100 * STEP_MS;
    const base = learned(KA, 1000);
    const ka = folded(base).snapshot().state.items.get(KA);
    if (ka === undefined) throw new Error('not learned');
    const right = folded([...base, place(KA, { at })]);
    expect(right.state.items.get(KA)).toMatchObject({
      phase: 'learned',
      memory: nextMemory(ka.memory, 3, (at - ka.lastAt) / DAY_MS, true),
    });
    const wrong = folded([...base, place(KA, { at, ok: false, misses: 1, wrong: KI })]);
    expect(wrong.state.items.get(KA)).toMatchObject({ phase: 'learning', streak: 0, stepAt: at });
    expect(wrong.state.confusions.get(KA)?.get(KI)).toBe(1);
  });

  it('moves no outcome and no observed retention, and credits no part', () => {
    const at = 1000 + 100 * STEP_MS;
    const base = [...learned(KA, 1000), ...learned(KI, 2000), intro(GA, { at: 3000 })];
    const before = folded(base).snapshot().state;
    const fold = folded([
      ...base,
      place(KI, { at }),
      place(KI, { at: at + 1000, ok: false, hint: true }),
      place(GA, { at: at + 2000 }),
      place(GA, { at: at + 3000, ok: false, misses: 5 }),
    ]);
    const { learner } = fold.state;
    expect(learner.outcomes).toEqual(before.learner.outcomes);
    expect(learner.observed).toBe(before.learner.observed);
    expect(fold.state.items.get(KA)).toEqual(before.items.get(KA));
  });
});

describe('the time of a place answer', () => {
  it('changes nothing the fold keeps: no grade, no pace, no statistics', () => {
    const events = (ms: number): LogEvent[] => [
      intro(KA, { at: 1000 }),
      place(KA, { at: 1000 + STEP_MS, ms }),
      place(KI, { at: 1000 + STEP_MS, ms }),
      place(SA, { at: 1000 + STEP_MS, ms, ok: false, misses: 1 }),
    ];
    const fast = folded(events(0));
    const slow = folded(events(10_000));
    expect(slow.snapshot()).toEqual(fast.snapshot());
    expect(slow.state.learner.pace.size).toBe(0);
    // A line from the options is never asked for an answer that is not timed.
    const lined = foldLog(numbered(events(10_000)), {
      stats: false,
      line: () => {
        throw new Error('place is not timed');
      },
    });
    expect(lined.state.items.get(KI)?.phase).toBe('learned');
  });
});

describe('the learner’s clock (P11 plan, D2)', () => {
  const HOUR = GAP_MIN_MS;
  const clock = (l: LearnerState) => [l.lastTaskAt, l.sittingStart, l.gaps, l.sittings, l.taskMs];
  const session = [intro(A, { at: 1000 }), answer(A, { at: 6000 })];
  const later = [answer(A, { at: 6000 + 2 * HOUR }), answer(A, { at: 10_000 + 2 * HOUR })];

  it('numbers each test row as a task and moves none of the habits', () => {
    const test = [
      testEvent('hiragana', 0, { at: 20_000 }),
      ...row('hiragana', 'k', 20_000, () => true),
      ...row('hiragana', 's', 35_000, () => true),
    ];
    const without = folded([...session, ...later]).state;
    const fold = folded([...session, ...test, ...later]);
    expect(clock(fold.state.learner)).toEqual(clock(without.learner));
    expect(habitsOf(fold.state)).toEqual(habitsOf(without));
    // Two rows, two tasks of the count: the placed kana are ranked by the row that asked them.
    expect(fold.state.learner.tasks).toBe(without.learner.tasks + 2);
    expect(fold.state.items.get(KA)?.lastTask).toBe(2);
    expect(fold.state.items.get(SA)?.lastTask).toBe(3);
  });

  it('is not started by a test that comes first', () => {
    const test = folded([testEvent('hiragana', 0, { at: 1000 }), place(A, { at: 1000 })]);
    expect(clock(test.state.learner)).toEqual([null, null, [], [], []]);
    const fold = folded([place(A, { at: 1000 }), intro(KA, { at: 5000 }), intro(KI, { at: 8000 })]);
    expect(clock(fold.state.learner)).toEqual([8000, 5000, [], [], [3000]]);
  });
});

describe('the statistics of the test', () => {
  it('keep the moment a place answer introduced a kana, and only then', () => {
    const fold = folded([
      intro(A, { at: 1000 }),
      place(A, { at: 2000 }),
      place(KA, { at: 3000 }),
      place(KI, { at: 3000, ok: false, hint: true }),
      answer(SA, { at: 4000 }),
    ]);
    expect([...stats(fold).placedAt]).toEqual([[KA, 3000]]);
    const view = viewOf(fold);
    expect(view.kana.get(KA)?.placedAt).toBe(3000);
    const others: readonly LearnKanaKey[] = [A, KI, SA];
    expect(others.map((key) => view.kana.get(key)?.placedAt)).toEqual([null, null, null]);
  });

  it('count a place answer in its day and in no kana', () => {
    const fold = folded([
      intro(KA, { at: 1000 }),
      place(KA, { at: 2000 }),
      place(KI, { at: 2000, ok: false, hint: true }),
    ]);
    expect(stats(fold).kana.size).toBe(0);
    expect(stats(fold).days.get(0)?.answers).toBe(2);
  });

  it('count each test by track, as no session and no task, and set the zone', () => {
    const fold = folded([
      testEvent('katakana', 540, { at: 1000 }),
      testEvent('katakana', -60, { at: 2000 }),
      testEvent('hiragana', 0, { at: 3000, dev: 'd2' }),
    ]);
    const s = stats(fold);
    expect(s.tested).toEqual({ hiragana: 1, katakana: 2 });
    expect([s.started, s.finished]).toEqual([0, 0]);
    expect(fold.state.learner.tasks).toBe(0);
    expect(fold.state.learner.tz).toEqual({ d1: -60, d2: 0 });
  });

  it('keep the row of the last place answer of each track in the fold’s order', () => {
    const empty = folded([intro(A, { at: 1000 })]);
    expect(stats(empty).testedTo).toEqual({ hiragana: null, katakana: null });
    const fold = foldLog(
      [
        ...numbered([...row('hiragana', 'vowels', 1000, () => true), place(KATA_A, { at: 1000 })]),
        // Another device, later: its row is the last; a kana introduced already moves it too.
        { ...place(A, { at: 5000 }), dev: 'd2', n: 1 },
        { ...place(KA, { at: 6000, ok: false, hint: true }), dev: 'd2', n: 2 },
        // An earlier answer of another device does not move it.
        { ...place(SA, { at: 500 }), dev: 'd3', n: 1 },
      ],
      { stats: true },
    );
    expect(stats(fold).testedTo).toEqual({ hiragana: 'hiragana:k', katakana: 'katakana:vowels' });
  });

  it('are copied by a snapshot and a clone, which later answers leave', () => {
    const fold = createFold({ stats: true });
    fold.apply(testEvent('hiragana', 0, { at: 1000, n: 1 }));
    fold.apply(place(A, { at: 1000, n: 2 }));
    const snapshot = fold.snapshot().stats;
    const clone = fold.clone();
    fold.apply(testEvent('hiragana', 0, { at: 2000, n: 3 }));
    fold.apply(place(KA, { at: 2000, n: 4 }));
    expect([...(snapshot?.placedAt ?? [])]).toEqual([[A, 1000]]);
    expect(clone.stats?.placedAt.size).toBe(1);
    expect(stats(fold).placedAt.size).toBe(2);
    expect(snapshot?.tested).toEqual({ hiragana: 1, katakana: 0 });
    expect(snapshot?.testedTo.hiragana).toBe('hiragana:vowels');
    expect(clone.stats?.tested.hiragana).toBe(1);
    expect(clone.stats?.testedTo.hiragana).toBe('hiragana:vowels');
    expect(stats(fold).tested.hiragana).toBe(2);
    expect(stats(fold).testedTo.hiragana).toBe('hiragana:k');
  });
});

describe('continueFrom (P11 plan, D2)', () => {
  const continueFrom = (events: readonly LogEvent[]): Record<Track, RowId | null> => ({
    ...viewOf(folded(events)).continueFrom,
  });

  it('is null before any test', () => {
    expect(continueFrom([...learned(A, 1000)])).toEqual({ hiragana: null, katakana: null });
  });

  it('is the first row after the last row answered with a kana not introduced', () => {
    const test = [
      testEvent('hiragana', 0, { at: 1000 }),
      ...row('hiragana', 'vowels', 1000, () => true),
      ...row('hiragana', 'k', 2000, () => true),
      ...row('hiragana', 's', 3000, () => false),
      ...row('hiragana', 't', 4000, () => false),
    ];
    expect(continueFrom(test)).toEqual({ hiragana: 'hiragana:n', katakana: null });
    // A row whose kana are all introduced is passed over.
    const n = rowKeys('hiragana', 'n').map((key, i) => intro(key, { at: 5000 + i }));
    expect(continueFrom([...test, ...n]).hiragana).toBe('hiragana:h');
    // A later row with some kana introduced still has one that is not.
    const partly = [
      ...row('hiragana', 'vowels', 1000, () => true),
      ...row('hiragana', 'k', 2000, () => true),
      intro(SA, { at: 3000 }),
    ];
    expect(continueFrom(partly).hiragana).toBe('hiragana:s');
  });

  it('is null when no later row has a kana not introduced', () => {
    const last = trackRows('hiragana').at(-1);
    const key = last?.keys[0];
    if (last === undefined || key === undefined) throw new Error('no last row');
    expect(continueFrom([place(key, { at: 1000 })])).toEqual({ hiragana: null, katakana: null });
  });

  it('is null while the track has no kana introduced: a beginner is never offered to continue', () => {
    const beginner = [
      testEvent('hiragana', 0, { at: 1000 }),
      ...row('hiragana', 'vowels', 1000, () => false),
      ...row('hiragana', 'k', 2000, () => false),
    ];
    const fold = folded(beginner);
    expect(stats(fold).testedTo.hiragana).toBe('hiragana:k');
    expect(viewOf(fold).continueFrom).toEqual({ hiragana: null, katakana: null });
    // A katakana kana introduced does not make the hiragana test one to continue.
    expect(continueFrom([...beginner, intro(KATA_A, { at: 3000 })]).hiragana).toBeNull();
  });
});
