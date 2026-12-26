import type { ModelState } from '@nekotype/model';
import { isSentenceOpen, sentenceEntry } from '@nekotype/model/session';
import type { Sentence } from '@/entities/prompt';
import { clearReadIds, readIds } from '../lib/read-sentences';

// What a reading takes of the sentences (docs/spec/p15-spec.md, "What it holds").

/** Sentences of a reading at most. */
export const READ_SENTENCES = 5;
/** Open sentences from which a list read through starts over. */
export const SENTENCES_AGAIN = 25;

/**
 * The open sentences not read yet, in table order. With none left and at least `SENTENCES_AGAIN`
 * open, the list of those read is cleared and they start from the first.
 */
export function pickSentences(
  sentences: readonly Sentence[],
  state: ModelState,
  now: number,
): readonly Sentence[] {
  const open = sentences.filter(({ text, words }) => {
    const entry = sentenceEntry(text, words);
    return entry !== null && isSentenceOpen(state, entry, now);
  });
  const read = readIds();
  let left = open.filter(({ id }) => !read.has(id));
  if (left.length === 0 && open.length >= SENTENCES_AGAIN) {
    clearReadIds();
    left = open;
  }
  return left.slice(0, READ_SENTENCES);
}
