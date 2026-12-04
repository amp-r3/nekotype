import { similarKana } from '@nekotype/engine';
import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { keyOf, keysOfTrack, trackOfKey } from '@/entities/learn';
import { spellingsFor } from './prompt';
import type { Strictness } from './prompt';

const maps = new Map<string, ReadonlyMap<string, LearnKanaKey | null>>();

/** Spelling → its kana, or null when more than one kana of the track accepts it. */
function spellingMap(
  track: Track,
  strictness: Strictness,
): ReadonlyMap<string, LearnKanaKey | null> {
  const id = `${track}:${strictness}`;
  const known = maps.get(id);
  if (known !== undefined) return known;
  const built = new Map<string, LearnKanaKey | null>();
  for (const key of keysOfTrack(track)) {
    for (const spelling of spellingsFor(key, strictness)) {
      built.set(spelling, built.has(spelling) ? null : key);
    }
  }
  maps.set(id, built);
  return built;
}

/**
 * The kana that a typed romaji matched (P7 plan, D18): the accepted prefix plus the first rejected
 * key, when it is exactly one spelling of exactly one kana of the track in the strictness; else
 * null. し typed `su` gives す; か typed `g` gives null; ぢ in relaxed `ji` is two kana, so null.
 */
export function wrongKana(
  track: Track,
  strictness: Strictness,
  typed: string,
): LearnKanaKey | null {
  return spellingMap(track, strictness).get(typed) ?? null;
}

/** Whether a kana is introduced in `view` (not locked); none is without a view. */
export function introducedIn(view: LearnView | null): (key: LearnKanaKey) => boolean {
  return (key) => {
    const state = view?.kana.get(key)?.state;
    return state !== undefined && state !== 'locked';
  };
}

/**
 * The kana a typed error named (ADR 132). First `wrongKana` of `typed` (the accepted prefix plus the
 * first rejected key). When that names none, the introduced kana that look like `asked` (the
 * engine's table of similar pairs) one of whose spellings in the strictness starts with `typed`:
 * ね typed `r` gives れ, シ typed `t` gives ツ. When two of them do (ツ typed `s`: シ and ソ), the
 * rejected keys right after the first (`more`, none accepted between) narrow them a letter at a
 * time; a tie they leave, or none, is null: the error is a slip of the finger, not a kana.
 */
export function namedKana(input: {
  readonly asked: LearnKanaKey;
  readonly strictness: Strictness;
  readonly typed: string;
  readonly more: string;
  readonly introduced: (key: LearnKanaKey) => boolean;
}): LearnKanaKey | null {
  const { asked, strictness, typed, more, introduced } = input;
  const track = trackOfKey(asked);
  const exact = wrongKana(track, strictness, typed);
  if (exact !== null || typed === '') return exact;
  const kana = asked.slice(asked.indexOf(':') + 1);
  const neighbours = similarKana(kana)
    .map((other) => keyOf(track, other))
    .filter(introduced)
    .map((key) => ({ key, spellings: spellingsFor(key, strictness) }));
  let prefix = typed;
  let left = neighbours.filter(({ spellings }) => spellings.some((s) => s.startsWith(prefix)));
  for (const letter of more) {
    if (left.length < 2) break;
    prefix += letter;
    left = left.filter(({ spellings }) => spellings.some((s) => s.startsWith(prefix)));
  }
  return left.length === 1 ? (left[0]?.key ?? null) : null;
}
