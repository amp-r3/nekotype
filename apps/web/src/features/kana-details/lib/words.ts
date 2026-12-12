import { readableFrom } from '@nekotype/model';
import type { LogStats } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import type { IndexedWord, WordIndex } from '@/entities/prompt';

/** The most words the details of a kana list. */
export const WORDS_DETAILS = 5;

/** The first words with the kana that the learner can read, the shortest first (decision 195). */
export function wordsWithKana(
  index: WordIndex,
  stats: LogStats,
  key: LearnKanaKey,
): readonly IndexedWord[] {
  const words: IndexedWord[] = [];
  for (const word of index.byKana.get(key) ?? []) {
    if (words.length === WORDS_DETAILS) break;
    if (readableFrom(stats, word.entry) !== null) words.push(word);
  }
  return words;
}
