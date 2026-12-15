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
 * The kana a typed error named (ADR 132). First the introduced kana that look like `asked` (the
 * engine's table of similar pairs) one of whose spellings in the strictness starts with `typed`
 * (the accepted prefix plus the first rejected key): ね typed `r` gives れ, わ typed `n` gives ね,
 * though relaxed `n` alone spells ん. When two of them do (ツ typed `s`: シ and ソ), the rejected keys
 * right after the first (`more`, none accepted between) narrow them a letter at a time; a tie they
 * leave is null, not ん. Only when no similar kana is left, `wrongKana` of `typed`: し typed `su`
 * gives す, め typed `nn` gives ん in relaxed mode, ね typed `h` gives null. When `typed` spells
 * none, `more` is added a letter at a time (P16 plan, D6): ひ typed `f`, `u` gives ふ, だ typed `t`,
 * `a` gives た.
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
  if (typed === '') return null;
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
  if (left.length === 1) return left[0]?.key ?? null;
  // A tie of similar kana names none: neither of them, nor the kana `typed` alone spells.
  if (left.length > 1) return null;
  // The keys rejected right after the first, a letter at a time: ひ typed `f`, `u` names ふ (P16
  // plan, D6). The first spelling of one kana names it.
  let spelled = typed;
  let named = wrongKana(track, strictness, spelled);
  for (const letter of more) {
    if (named !== null) break;
    spelled += letter;
    named = wrongKana(track, strictness, spelled);
  }
  return named;
}

/**
 * Whether `named` looks like `asked` (the engine's table of similar pairs), introduced or not: a
 * typo that named it is still an error, since the two are what learning must tell apart (P16 plan,
 * D3).
 */
export function looksLike(asked: LearnKanaKey, named: LearnKanaKey): boolean {
  if (trackOfKey(asked) !== trackOfKey(named)) return false;
  const kanaOf = (key: LearnKanaKey): string => key.slice(key.indexOf(':') + 1);
  return similarKana(kanaOf(asked)).includes(kanaOf(named));
}
