import { ROUND_MAX } from '@nekotype/model';
import type { SessionPlan, SessionTask, WordEntry } from '@nekotype/model/session';
import type { LearnKanaKey, Rng } from '@nekotype/shared/types';
import { READ_WORDS } from '../lib/constants';
import { shuffled } from '../lib/shuffle';

export type ReadingPlanDeps = {
  /** The words the learner can read, of both tracks, each once. */
  readonly words: readonly WordEntry[];
  readonly rng: Rng;
  /** The tasks its sentences take of `READ_WORDS` (P15 plan, D8). Default: none. */
  readonly taken?: number;
};

/** The words of a reading; `size` is the number of its tasks before the round. */
export type WordsReadingPlan = SessionPlan & { readonly size: number };

/**
 * The plan of a reading session (P12 plan, D10): `READ_WORDS` of the words, none twice, then the
 * round of the kana read wrong, as the session plan gives its own. It reads nothing of the model's
 * state: what to read does not depend on what is due.
 */
export function createReadingPlan({ words, rng, taken = 0 }: ReadingPlanDeps): WordsReadingPlan {
  const drawn = shuffled(words, rng).slice(0, READ_WORDS - taken);
  /** The kana read wrong and the kana met, each once, in the order of the first time. */
  const wrong = new Set<LearnKanaKey>();
  const seen = new Set<LearnKanaKey>();
  let given = 0;
  let round: readonly LearnKanaKey[] | null = null;
  let roundGiven = 0;

  return {
    size: drawn.length,
    next(): SessionTask | null {
      const word = drawn[given];
      if (word !== undefined) {
        given += 1;
        for (const key of word.keys) seen.add(key);
        return { kind: 'word', word, closing: false };
      }
      round ??= [...wrong].slice(0, ROUND_MAX);
      const key = round[roundGiven];
      if (key === undefined) return null;
      roundGiven += 1;
      return { kind: 'recall', key, review: false, round: true };
    },
    // Nothing in a reading is asked by ear.
    instead: () => null,
    record(keys) {
      if (round !== null) return;
      for (const key of keys) wrong.add(key);
    },
    get count() {
      return given;
    },
    get roundSize() {
      return round === null ? null : round.length;
    },
    get roundKana() {
      return round;
    },
    get roundCount() {
      return roundGiven;
    },
    get seen() {
      return [...seen];
    },
  };
}
