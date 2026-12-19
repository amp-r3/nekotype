import { trackRows } from '@nekotype/model';
import type { LearnView, RowId } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';

/** What a placement test did (P11 plan, D6; decision 184). */
export type TestResult = {
  readonly track: Track;
  /** The kana the test asked and introduced, in track order. */
  readonly placed: readonly LearnKanaKey[];
  /** The kana of the track that its tests have placed, this one and those before (decision 220). */
  readonly total: number;
  /** The kana the test asked and did not introduce, in track order. */
  readonly missed: readonly LearnKanaKey[];
  /** The row learning starts from: the first of the track with a kana not introduced; else null. */
  readonly next: RowId | null;
  /** The row a new test can continue from (the view's, so "Progress" offers the same); else null. */
  readonly continueFrom: RowId | null;
  /** The learner left; otherwise the test ended by its own rules. */
  readonly left: boolean;
};

/** A kana is introduced once its state is not `locked`; a view not loaded introduces none. */
function introduced(view: LearnView | null, key: LearnKanaKey): boolean {
  const state = view?.kana.get(key)?.state;
  return state !== undefined && state !== 'locked';
}

/**
 * The row a test of `track` asks first (decision 220): the first one, from the row `from` on or from
 * the start of the track, with a kana not introduced; null when there is none.
 */
export function firstRowToAsk(track: Track, view: LearnView | null, from?: RowId): RowId | null {
  const rows = trackRows(track);
  const start = from === undefined ? 0 : rows.findIndex((row) => row.id === from);
  const found = rows.slice(start).find((row) => row.keys.some((key) => !introduced(view, key)));
  return found?.id ?? null;
}

/**
 * What a test of `track` did (P11 plan, D6): the kana of its recorded rows (`asked`) introduced
 * after it, in track order, and the first row of the track that still has a kana not introduced.
 * The test asks only kana not introduced yet, so a kana a sync brings in meanwhile is not counted.
 */
export function testResultOf(
  track: Track,
  asked: ReadonlySet<string>,
  after: LearnView | null,
  left: boolean,
): TestResult {
  const rows = trackRows(track);
  const keys = rows.flatMap((row) => row.keys);
  const placed = keys.filter((key) => asked.has(key) && introduced(after, key));
  const missed = keys.filter((key) => asked.has(key) && !introduced(after, key));
  const total = keys.filter((key) => after?.stats.placedIn.has(key) === true).length;
  const next = rows.find((row) => row.keys.some((key) => !introduced(after, key)));
  const continueFrom = after?.continueFrom[track] ?? null;
  return { track, placed, total, missed, next: next?.id ?? null, continueFrom, left };
}
