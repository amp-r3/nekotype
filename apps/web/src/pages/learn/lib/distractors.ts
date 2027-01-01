import { heardAs, kanaRows, similarKana } from '@nekotype/engine';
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

/** What both kinds of options are drawn from: the spellings matter to a recognition alone. */
export type ListeningInput = Omit<OptionsInput, 'strictness'>;

/**
 * Three distractors, each an introduced kana of the track: at most one confusion (highest count
 * first), at most one of each list of `near`, then kana of the same row, then the other introduced
 * kana at random. A kana the learner has not met is never an option: it could only be ruled out. The
 * session plan gives a choice only when three such kana exist, so fewer come back only for a state
 * the plan never makes.
 * `tellsApart`: `key` may stand beside the answer and the ones already chosen.
 */
function draw(
  input: ListeningInput,
  near: readonly (readonly LearnKanaKey[])[],
  tellsApart: (key: LearnKanaKey, chosen: readonly LearnKanaKey[]) => boolean,
): LearnKanaKey[] {
  const { track, answer, introduced, confusions, rng } = input;
  const need = OPTION_COUNT - 1;
  const inTrack = new Set(keysOfTrack(track));
  const open = new Set(introduced);
  const chosen: LearnKanaKey[] = [];
  const fits = (key: LearnKanaKey): boolean =>
    !chosen.includes(key) && inTrack.has(key) && open.has(key) && tellsApart(key, chosen);
  const take = (key: LearnKanaKey): boolean => {
    if (chosen.length >= need || !fits(key)) return false;
    chosen.push(key);
    return true;
  };

  for (const { key } of confusions) if (take(key)) break;

  for (const keys of near) for (const key of keys) if (take(key)) break;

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

/** The kana of the same script that look like `answer`, the closest first. */
function lookalikes({ track, answer }: ListeningInput): readonly LearnKanaKey[] {
  return similarKana(kanaOfKey(answer)).map((kana) => keyOf(track, kana));
}

/** The distractors of a recognition (learning.md, "Recognition options"). */
export function distractorsFor(input: OptionsInput): LearnKanaKey[] {
  const { answer, strictness } = input;
  return draw(input, [lookalikes(input)], (key) => isDistinct(answer, key, strictness));
}

/** The kana without its ゛ or ゜: か for が, きゃ for ぎゃ. */
function unvoiced(key: LearnKanaKey): string {
  return kanaOfKey(key)
    .normalize('NFD')
    .replace(/[\u3099\u309a]/g, '');
}

/**
 * The answer of a listening task and its three distractors in a random order (learning-sound.md,
 * "Listening"): after the confusion at most one that differs only by ゛ or ゜. No two of them sound
 * the same, whatever the strictness.
 */
export function listeningOptions(input: ListeningInput): LearnKanaKey[] {
  const { track, answer, rng } = input;
  const plain = unvoiced(answer);
  const voiced = keysOfTrack(track).filter((key) => key !== answer && unvoiced(key) === plain);
  const sound = (key: LearnKanaKey): string | null => heardAs(kanaOfKey(key));
  const distractors = draw(input, [shuffled(voiced, rng), lookalikes(input)], (key, chosen) =>
    [answer, ...chosen].every((other) => sound(other) !== sound(key)),
  );
  return shuffled([answer, ...distractors], rng);
}

/** The answer and its three distractors in a random order. */
export function recognitionOptions(input: OptionsInput): LearnKanaKey[] {
  return shuffled([input.answer, ...distractorsFor(input)], input.rng);
}
