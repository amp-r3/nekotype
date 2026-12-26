import { ITEMS, openingKana, readableFrom, wordEntry } from '@nekotype/model';
import type { LogStats, RowId, WordEntry } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { joinedPerTrack, loadWordChunk } from './content';
import type { WordItem } from './content';
import { withRussian } from './russian';
import { loadWordSet } from './word-set';
import type { SetItem } from './word-set';

// The words of a track as the screens of P12 list them (P12 plan, D3).

export type IndexedWord = {
  /** `w:<script>:<reading>`. */
  readonly id: string;
  readonly track: Track;
  readonly text: string;
  /** The full meaning, English. */
  readonly meaning: string;
  /** The short meaning, English. */
  readonly short: string;
  /** Its item of the set of words; null outside the set. */
  readonly set: SetItem | null;
  readonly entry: WordEntry;
  /** The row that opens the word: the row of `openingKana(entry)`. */
  readonly row: RowId;
};

export type WordIndex = {
  readonly track: Track;
  /** The items `wordEntry` keeps, in chunk order. */
  readonly words: readonly IndexedWord[];
  readonly byId: ReadonlyMap<string, IndexedWord>;
  /** The words each row opens, shortest first, then in chunk order; no entry for a row with none. */
  readonly byRow: ReadonlyMap<RowId, readonly IndexedWord[]>;
  /** The words that hold each kana, in the order of `byRow`; no entry for a kana with none. */
  readonly byKana: ReadonlyMap<LearnKanaKey, readonly IndexedWord[]>;
};

/** The fewest words of a row or of katakana whose number is shown. */
export const WORDS_COUNT_FROM = 20;

/** The number to show for the words a row or katakana opens; null below `WORDS_COUNT_FROM`. */
export function shownCount(n: number): number | null {
  return n >= WORDS_COUNT_FROM ? n : null;
}

function add<K>(map: Map<K, IndexedWord[]>, key: K, word: IndexedWord): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [word]);
  else list.push(word);
}

export function createWordIndex(track: Track, items: readonly WordItem[]): WordIndex {
  const words: IndexedWord[] = [];
  for (const { id, text, meaning, short, set } of items) {
    const entry = wordEntry(text);
    if (entry === null || entry.track !== track) continue;
    const opening = ITEMS.get(openingKana(entry));
    if (opening === undefined) continue;
    words.push({ id, track, text, meaning, short, set, entry, row: opening.row });
  }
  const byRow = new Map<RowId, IndexedWord[]>();
  const byKana = new Map<LearnKanaKey, IndexedWord[]>();
  // The sort is stable, so words of one length keep their chunk order.
  for (const word of [...words].sort((a, b) => a.text.length - b.text.length)) {
    add(byRow, word.row, word);
    for (const key of new Set(word.entry.keys)) add(byKana, key, word);
  }
  return { track, words, byId: new Map(words.map((word) => [word.id, word])), byRow, byKana };
}

/**
 * The words the learner can read: the one whose latest kana was introduced last first (a rule that
 * made it readable later does not count), then the shortest, then in chunk order.
 */
export function readableWords(index: WordIndex, stats: LogStats): readonly IndexedWord[] {
  const readable: { readonly word: IndexedWord; readonly from: number }[] = [];
  for (const word of index.words) {
    if (readableFrom(stats, word.entry) === null) continue;
    let from = -1;
    for (const key of word.entry.keys) from = Math.max(from, stats.introOrder.get(key) ?? -1);
    readable.push({ word, from });
  }
  readable.sort((a, b) => b.from - a.from || a.word.text.length - b.word.text.length);
  return readable.map(({ word }) => word);
}

const indexes = /* @__PURE__ */ joinedPerTrack(loadWordChunk, loadWordSet, createWordIndex);

/**
 * The index of a track, built once, with its Russian meanings in the Russian interface; it rejects
 * when the word chunk cannot be loaded.
 */
export function loadWordIndex(track: Track): Promise<WordIndex> {
  return withRussian(track, indexes(track));
}
