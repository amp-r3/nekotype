import { trackRows } from '@nekotype/model';
import type { LearnView, RowId } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';

/** What a placement test did (P11 plan, D6; decision 184). */
export type TestResult = {
  readonly track: Track;
  /** The kana the test asked and introduced, in track order. */
  readonly placed: readonly LearnKanaKey[];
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
  const placed = rows
    .flatMap((row) => row.keys)
    .filter((key) => asked.has(key) && introduced(after, key));
  const next = rows.find((row) => row.keys.some((key) => !introduced(after, key)));
  const continueFrom = after?.continueFrom[track] ?? null;
  return { track, placed, next: next?.id ?? null, continueFrom, left };
}
