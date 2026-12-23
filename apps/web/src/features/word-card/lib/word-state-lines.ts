import { isMastered, isWordDue, nextCheckDay } from '@nekotype/model';
import type { ModelState, WordClock } from '@nekotype/model';
import type { IndexedWord } from '@/entities/prompt';

export type WordStateLines = {
  readonly name: 'todo' | 'known' | 'learning' | 'learned' | 'mastered';
  /** The right checks of a word being learned; null otherwise. */
  readonly checks: number | null;
  /** When it is checked next; null for a word not started. */
  readonly check:
    { readonly kind: 'due' } | { readonly kind: 'next' | 'oneMore'; readonly day: number } | null;
};

/** The state of a word of the set on its card (design decision 241); null for any other word. */
export function wordStateLines(
  { set }: Pick<IndexedWord, 'set'>,
  state: ModelState,
  clock: WordClock,
): WordStateLines | null {
  if (set === null || set.text === null) return null;
  // The set has the word under its main spelling, which either of its cards reads.
  const key = `word:${set.text}` as const;
  const word = state.words.get(key);
  const day = nextCheckDay(state, key, clock.tz);
  if (word === undefined || day === null) return { name: 'todo', checks: null, check: null };
  return {
    name: isMastered(word) ? 'mastered' : word.phase,
    checks: word.phase === 'learning' ? word.right : null,
    check: isWordDue(state, key, clock)
      ? { kind: 'due' }
      : { kind: word.phase === 'known' ? 'oneMore' : 'next', day },
  };
}
