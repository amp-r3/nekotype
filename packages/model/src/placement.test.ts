import type { LearnKanaKey, Rng, Track } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { PLACE_STOP_ROWS } from './constants';
import { createFold } from './fold';
import type { ItemState, ModelState } from './fold';
import { trackRows } from './items';
import type { RowId } from './items';
import { createPlacementPlan } from './session';
import type { PlanInput, SessionPlan, SessionTask } from './session';
import { seededRng } from './rng';

// The placement plan (P11 plan, D3).

const learned: ItemState = {
  phase: 'learned',
  memory: { difficulty: 5, stability: 100 },
  lastAt: 0,
  lastDay: 0,
  streak: 0,
  lastTask: 0,
  stepAt: 0,
};

/** A state with `keys` introduced (learned) and nothing else. */
function stateWith(keys: readonly LearnKanaKey[] = []): ModelState {
  const base = createFold({ stats: false }).state;
  return { ...base, items: new Map(keys.map((key) => [key, learned])) };
}

const input = (state: ModelState = stateWith()): PlanInput => ({ state, stats: null });

function rowOf(id: RowId): readonly LearnKanaKey[] {
  const row = trackRows('hiragana').find((r) => r.id === id);
  if (row === undefined) throw new Error(`no row ${id}`);
  return row.keys;
}

function placeTask(task: SessionTask | null): Extract<SessionTask, { kind: 'place' }> {
  if (task?.kind !== 'place') throw new Error(`not a place task: ${task?.kind ?? 'null'}`);
  return task;
}

/** Plays the test, answering each row with `wrongOf`; returns the rows given in order. */
function play(
  plan: SessionPlan,
  wrongOf: (row: RowId, keys: readonly LearnKanaKey[]) => readonly LearnKanaKey[],
  state: ModelState = stateWith(),
): RowId[] {
  const rows: RowId[] = [];
  for (let task = plan.next(input(state), 0); task !== null; task = plan.next(input(state), 0)) {
    const { row, keys } = placeTask(task);
    rows.push(row);
    plan.record(wrongOf(row, keys));
  }
  return rows;
}

const plan = (track: Track = 'hiragana', from?: RowId, rng: Rng = seededRng(1)): SessionPlan =>
  createPlacementPlan(from === undefined ? { track, rng } : { track, rng, from });

const allRows = (track: Track): RowId[] => trackRows(track).map((row) => row.id);

describe('createPlacementPlan', () => {
  it('gives the rows of the track in order, each with its kana', () => {
    for (const track of ['hiragana', 'katakana'] as const) {
      const p = plan(track);
      const given: { row: RowId; keys: readonly LearnKanaKey[] }[] = [];
      for (let task = p.next(input(), 0); task !== null; task = p.next(input(), 0)) {
        given.push(placeTask(task));
        p.record([]);
      }
      expect(given.map((t) => t.row)).toEqual(allRows(track));
      for (const { row, keys } of given) {
        const all = trackRows(track).find((r) => r.id === row)?.keys ?? [];
        expect([...keys].sort()).toEqual([...all].sort());
      }
      expect(p.count).toBe(given.length);
    }
  });

  it('asks only the kana not introduced, and skips a row that has none', () => {
    const state = stateWith([...rowOf('hiragana:vowels'), 'hiragana:か', 'hiragana:き']);
    const p = plan();
    const first = placeTask(p.next(input(state), 0));
    expect(first.row).toBe('hiragana:k');
    expect([...first.keys].sort()).toEqual(['hiragana:く', 'hiragana:け', 'hiragana:こ'].sort());
    p.record([]);
    expect(placeTask(p.next(input(state), 0)).row).toBe('hiragana:s');
    // The skipped row was never given.
    expect(p.count).toBe(2);
  });

  it('starts from `from`', () => {
    const rows = play(plan('hiragana', 'hiragana:m'), () => []);
    expect(rows[0]).toBe('hiragana:m');
    expect(rows).toEqual(allRows('hiragana').slice(allRows('hiragana').indexOf('hiragana:m')));
  });

  it('shuffles a row with the Rng, the same Rng giving the same order', () => {
    const orders = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const keys = placeTask(plan('hiragana', undefined, seededRng(seed)).next(input(), 0)).keys;
      orders.add(keys.join());
    }
    expect(orders.size).toBeGreaterThan(1);
    const a = placeTask(plan('hiragana', undefined, seededRng(7)).next(input(), 0)).keys;
    const b = placeTask(plan('hiragana', undefined, seededRng(7)).next(input(), 0)).keys;
    expect(a).toEqual(b);
  });

  it('asks a kana whose parts are not learned: が after か failed, きゃ after や failed', () => {
    const wrong = new Set<LearnKanaKey>(['hiragana:か', 'hiragana:や']);
    const p = plan();
    const asked: LearnKanaKey[] = [];
    // The learner knows every kana but か and や: a fold would leave those two new.
    for (let task = p.next(input(), 0); task !== null; task = p.next(input(), 0)) {
      const { keys } = placeTask(task);
      asked.push(...keys);
      p.record(keys.filter((key) => wrong.has(key)));
    }
    expect(asked).toContain('hiragana:が');
    expect(asked).toContain('hiragana:きゃ');
    expect(asked).toHaveLength(trackRows('hiragana').flatMap((row) => row.keys).length);
  });

  it('holds a row known when more than half of it is right', () => {
    // The y row has 3 kana and w_n 3; the vowels 5: 3 of 5 right is known.
    const allBut = (keys: readonly LearnKanaKey[], right: number): readonly LearnKanaKey[] =>
      keys.slice(right);
    // 2 of 4 right is not known: with a 4-kana row (k with か introduced) and the s row both not
    // known, the test ends after s.
    const state = stateWith(['hiragana:か']);
    const half = play(
      plan(),
      (row, keys) => (row === 'hiragana:k' ? allBut(keys, 2) : row === 'hiragana:s' ? keys : []),
      state,
    );
    expect(half.at(-1)).toBe('hiragana:s');
    expect(half).toHaveLength(3);
    // 3 of 5 right is known: the vowels with 2 wrong and s not known do not end the test.
    const most = play(plan(), (row, keys) =>
      row === 'hiragana:vowels' ? allBut(keys, 3) : row === 'hiragana:k' ? keys : [],
    );
    expect(most).toEqual(allRows('hiragana'));
  });

  it(`ends after ${PLACE_STOP_ROWS} rows not known in a row, and not after rows apart`, () => {
    const stopped = play(plan(), (row, keys) =>
      row === 'hiragana:s' || row === 'hiragana:t' ? keys : [],
    );
    expect(stopped).toEqual(['hiragana:vowels', 'hiragana:k', 'hiragana:s', 'hiragana:t']);
    const apart = play(plan(), (row, keys) =>
      row === 'hiragana:s' || row === 'hiragana:n' ? keys : [],
    );
    expect(apart).toEqual(allRows('hiragana'));
  });

  it('a row skipped between two rows not known does not break the run', () => {
    const state = stateWith(rowOf('hiragana:t'));
    const rows = play(
      plan(),
      (row, keys) => (row === 'hiragana:s' || row === 'hiragana:n' ? keys : []),
      state,
    );
    expect(rows.at(-1)).toBe('hiragana:n');
  });

  it('ends after the last row and gives nothing more', () => {
    const p = plan('hiragana', 'hiragana:py');
    expect(placeTask(p.next(input(), 0)).row).toBe('hiragana:py');
    p.record([]);
    expect(p.next(input(), 0)).toBeNull();
    expect(p.next(input(), 0)).toBeNull();
    expect(p.count).toBe(1);
  });

  it('has no round and no seen kana', () => {
    const p = plan();
    p.next(input(), 0);
    p.record([]);
    expect(p.roundSize).toBeNull();
    expect(p.roundKana).toBeNull();
    expect(p.roundCount).toBe(0);
    expect(p.seen).toEqual([]);
  });

  it('has nothing by ear to replace', () => {
    const p = plan();
    p.next(input(), 0);
    expect(p.instead(input(), 0)).toBeNull();
  });
});
