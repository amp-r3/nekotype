import { readableFrom } from '@nekotype/model';
import type { LogStats } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { readableWords } from '@/entities/prompt';
import type { IndexedWord, WordIndex } from '@/entities/prompt';

/**
 * The words that became readable between two statistics (P12 plan, D7): those of each index, in the
 * order of the indexes and then of `readableWords`.
 */
export function summaryWords(
  indexes: readonly WordIndex[],
  before: LogStats,
  after: LogStats,
): readonly IndexedWord[] {
  return indexes.flatMap((index) =>
    readableWords(index, after).filter((word) => readableFrom(before, word.entry) === null),
  );
}

/** A kana of `track`, or a rule, entered between the two: words of `track` may have opened. */
export function mayOpenWords(track: Track, before: LogStats, after: LogStats): boolean {
  for (const key of after.introOrder.keys()) {
    if (before.introOrder.has(key)) continue;
    if (key.startsWith('rule:') || key.startsWith(`${track}:`)) return true;
  }
  return false;
}
