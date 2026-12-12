import { kanaRows, similarKana } from '@nekotype/engine';
import type { LearnKanaKey, Rng, Track } from '@nekotype/shared/types';
import { keyOf, keysOfTrack } from '@/entities/learn';
import { spellingsFor } from './prompt';
import type { Strictness } from './prompt';
import { OPTION_COUNT } from './constants';
import { shuffled } from './shuffle';

export type OptionsInput = {
  readonly track: Track;
  /** The right answer. */
  readonly answer: LearnKanaKey;
  /** Kana of the track that are introduced: the only ones an option may be. */
  readonly introduced: readonly LearnKanaKey[];
  /** Kana given instead of the answer, most first (`KanaView.confusions`). */
  readonly confusions: readonly { readonly key: LearnKanaKey; readonly count: number }[];
  readonly strictness: Strictness;
  readonly rng: Rng;
};

function kanaOfKey(key: LearnKanaKey): string {
  return key.slice(key.indexOf(':') + 1);
}

/** Kana of the same script that share no accepted spelling with `answer` in the strictness. */
function isDistinct(answer: LearnKanaKey, other: LearnKanaKey, strictness: Strictness): boolean {
  if (other === answer) return false;
  const own = new Set(spellingsFor(answer, strictness));
  return !spellingsFor(other, strictness).some((spelling) => own.has(spelling));
}

/**
 * Three distractors (learning.md, "Recognition options"), each an introduced kana of the track: at
 * most one confusion (highest count first), at most one visually similar kana, then kana of the
 * same row, then the other introduced kana at random. A kana the learner has not met is never an
 * option: it could only be ruled out, not recognised. The session plan gives a choice only when
 * three such kana exist, so fewer come back only for a state the plan never makes.
 */
export function distractorsFor(input: OptionsInput): LearnKanaKey[] {
  const { track, answer, introduced, confusions, strictness, rng } = input;
  const need = OPTION_COUNT - 1;
  const inTrack = new Set(keysOfTrack(track));
  const open = new Set(introduced);
  const chosen: LearnKanaKey[] = [];
  const fits = (key: LearnKanaKey): boolean =>
    !chosen.includes(key) &&
    inTrack.has(key) &&
    open.has(key) &&
    isDistinct(answer, key, strictness);
  const take = (key: LearnKanaKey): boolean => {
    if (chosen.length >= need || !fits(key)) return false;
    chosen.push(key);
    return true;
  };

  for (const { key } of confusions) if (take(key)) break;

  for (const kana of similarKana(kanaOfKey(answer))) if (take(keyOf(track, kana))) break;

  const row = kanaRows(track).find((candidate) => candidate.kana.includes(kanaOfKey(answer)));
  const sameRow = (row?.kana ?? []).map((kana) => keyOf(track, kana));
  for (const key of shuffled(sameRow, rng)) take(key);

  // The rest at random, one draw for each kana still needed.
  const rest = introduced.filter(fits);
  while (chosen.length < need && rest.length > 0) {
    const at = Math.min(rest.length - 1, Math.floor(rng.next() * rest.length));
    const [key] = rest.splice(at, 1);
    if (key !== undefined) take(key);
  }
  return chosen;
}

/** The answer and its three distractors in a random order. */
export function recognitionOptions(input: OptionsInput): LearnKanaKey[] {
  return shuffled([input.answer, ...distractorsFor(input)], input.rng);
}
