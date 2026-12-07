import type { Item, Track } from './items';
import { SLIP_MS } from './learner';
import type { Learner } from './learner';
import type { Answer, KanaRead, Policy } from './policy';
import type { Rng } from './rng';

/** Reading a row of the test before typing it (P11 plan, D4). */
export const ROW_READ_MS = 1_000;
/** Reading the romaji of a kana skipped or typed wrong. */
export const ERROR_MS = 1_000;
/** The pause after a row, before the next one (the app's `ANSWER_PAUSE_MS`). */
export const ANSWER_PAUSE_MS = 400;
/** A kana is known when the learner's recall probability just before the test is at least this. */
export const KNOWN_P = 0.9;
/** A kana placed while its recall probability just before the test was below this is false. */
export const FALSE_P = 0.5;

/** The placement test of a run (P11 plan, D4). */
export interface PlacementOptions {
  readonly track: Track;
  /** The share of right answers on a known kana given with 2 rejected keys that name no kana. */
  readonly typos: number;
  /** Multiplies the motor part of each test answer's time, as `Timing.motor` does. */
  readonly motor: number;
  /** How many times the learner continues from `continueFrom` right after the result (0 or 1). */
  readonly continues: number;
}

export interface PlacementResult {
  /** The time of every test, continued ones included, ms. */
  readonly ms: number;
  readonly tests: number;
  readonly rows: number;
  /** The kana the tests introduced. */
  readonly placed: readonly number[];
  /** The kana known just before the first test (`KNOWN_P`). */
  readonly known: ReadonlySet<number>;
  /** Kana placed while their recall probability just before the test was below `FALSE_P`. */
  readonly falsePlacements: number;
  /** Every kana a test asked, and when it was last asked. */
  readonly asked: ReadonlyMap<number, number>;
}

/**
 * The learner takes the test of `options.track` at `start`, then continues it while
 * `continueFrom` is set, at most `options.continues` times. Each kana is answered as a recall;
 * `typoRng` draws the typos only when `typos` is above 0.
 */
export function takePlacement(
  policy: Policy,
  learner: Learner,
  items: readonly Item[],
  options: PlacementOptions,
  start: number,
  typoRng: Rng,
): PlacementResult {
  if (policy.placement === undefined) throw new Error(`${policy.name} has no placement test`);
  // The recall probability of each kana just before the first test.
  const before = new Map(items.map((item) => [item.id, learner.recallProbability(item.id, start)]));
  const known = new Set(
    items.filter((item) => (before.get(item.id) ?? 0) >= KNOWN_P).map((i) => i.id),
  );
  const asked = new Map<number, number>();
  let now = start;
  let tests = 0;
  let rows = 0;
  for (let round = 0; round <= options.continues; round += 1) {
    const from = round === 0 ? undefined : policy.continueFrom?.(options.track);
    if (round > 0 && from === undefined) break;
    const session = policy.placement(options.track, from);
    let first = true;
    for (let task = session.next(now); task !== undefined; task = session.next(now)) {
      // A test is logged with its first row: one that gives none leaves nothing.
      if (first) tests += 1;
      first = false;
      rows += 1;
      now += ROW_READ_MS;
      const reads = (task.word ?? []).map((id): KanaRead => {
        const r = learner.recall(id, now, options.motor);
        asked.set(id, now);
        const typo = r.ok && known.has(id) && options.typos > 0 && typoRng.next() < options.typos;
        // A typo's 2 rejected keys and their retyping; it replaces a slip's one.
        const ms = typo ? r.ms - (r.slip === true ? SLIP_MS : 0) + 2 * SLIP_MS : r.ms;
        now += ms + (r.ok ? 0 : ERROR_MS);
        const read = { item: id, ok: r.ok, ms, confusedWith: r.confusedWith };
        if (typo) return { ...read, typo: true };
        return r.slip === true ? { ...read, slip: true } : read;
      });
      const miss = reads.find((r) => !r.ok);
      const answer: Answer = {
        task,
        ok: miss === undefined,
        ms: reads.reduce((sum, r) => sum + r.ms, 0),
        at: Math.round(now),
        wrong: miss?.confusedWith,
        reads,
      };
      session.record(answer);
      now += ANSWER_PAUSE_MS;
    }
  }
  const placed = [...asked.keys()].filter((id) => policy.learned?.(id) === true);
  return {
    ms: now - start,
    tests,
    rows,
    placed,
    known,
    falsePlacements: placed.filter((id) => (before.get(id) ?? 0) < FALSE_P).length,
    asked,
  };
}
