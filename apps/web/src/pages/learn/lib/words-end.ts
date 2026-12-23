import { WORDS_MILESTONE, wordOutline } from '@nekotype/model';
import type { ModelState, WordState } from '@nekotype/model';
import type { Track, WordKey } from '@nekotype/shared/types';
import type { LoadedSet, SetItem } from '@/entities/prompt';

/** What a word session did (P13 plan, D13; design decisions 233, 234). */
export type WordsEnd = {
  /** The words whose meaning was asked in a check, each once. */
  readonly checked: number;
  /**
   * The words with an error or `I don't know`, in the order of the first one, each once, with the
   * meaning chosen at the last one; null when that was `I don't know`.
   */
  readonly errors: readonly { readonly word: SetItem; readonly chosen: SetItem | null }[];
  /** New when the session started and not at its end, in table order. */
  readonly introduced: readonly SetItem[];
  /** Learned at its end and not when it started, in table order. */
  readonly learned: readonly SetItem[];
  /** The words that still wait for their check. */
  readonly waiting: number;
  /** The local day of the next check; null with no word in the state. */
  readonly nextDay: number | null;
  /** No kana and no meaning was wrong, and there was no `I don't know`. */
  readonly clean: boolean;
  /** The learned words to mark, once each `WORDS_MILESTONE`; `all`: the whole set is learned. */
  readonly milestone: { readonly learned: number; readonly all: boolean } | null;
};

export type WordsAsked = {
  readonly checked: ReadonlySet<WordKey>;
  /** By word, in the order of the first error: the meaning chosen at the last one. */
  readonly errors: ReadonlyMap<WordKey, SetItem | null>;
};

export type WordsEndDeps = {
  readonly loaded: LoadedSet;
  readonly track: Track;
  /** Minutes east of UTC of this device. */
  readonly tz: number;
  /** The words of the state when the session started, and the state at its end. */
  readonly before: ReadonlyMap<WordKey, WordState>;
  readonly state: ModelState;
  readonly now: number;
  /** A kana was read wrong. */
  readonly missedKana: boolean;
};

export function wordsEnd(
  { checked, errors }: WordsAsked,
  { loaded: { set, byKey }, track, tz, before, state, now, missedKana }: WordsEndDeps,
): WordsEnd {
  const isLearned = (words: ReadonlyMap<WordKey, WordState>, key: WordKey): boolean =>
    words.get(key)?.phase === 'learned';
  const itemsOf = (fits: (key: WordKey) => boolean): readonly SetItem[] =>
    set.words.flatMap(({ key }) => {
      const item = byKey.get(key);
      return item !== undefined && fits(key) ? [item] : [];
    });

  const { reviews, more, nextDay } = wordOutline(state, set, { clock: { now, tz }, track });

  // `wordsBest` is the number learned at the end of an earlier session: a mark it had is not given
  // again when words were forgotten and learned once more.
  const learned = set.words.filter(({ key }) => isLearned(state.words, key)).length;
  const marked = learned - (learned % WORDS_MILESTONE);
  const all = learned === set.words.length && state.wordsBest < learned;

  return {
    checked: checked.size,
    errors: [...errors].flatMap(([key, chosen]) => {
      const word = byKey.get(key);
      return word === undefined ? [] : [{ word, chosen }];
    }),
    introduced: itemsOf((key) => !before.has(key) && state.words.has(key)),
    learned: itemsOf((key) => !isLearned(before, key) && isLearned(state.words, key)),
    waiting: reviews + more,
    nextDay,
    clean: !missedKana && errors.size === 0,
    milestone: all ? { learned, all } : marked > state.wordsBest ? { learned: marked, all } : null,
  };
}
