import { readFileSync } from 'node:fs';
import { readTable } from './table';
import type { KanaWordsChunk } from './word-set';
import { MEANING_LIMIT, SHORT_FLAG } from './words';

// The Russian meanings of the words outside the set (O3): `word-meanings-ru.tsv` -> one chunk per
// script, the meaning by the word under one key: Vite would export each word of the root by name. The words of the set have theirs in `kana-words.tsv`.

export const RUSSIAN_FILES = ['meanings-ru-hiragana.json', 'meanings-ru-katakana.json'] as const;

export type RussianFile = (typeof RUSSIAN_FILES)[number];

const TABLE = 'word-meanings-ru.tsv';

/** The word chunk each Russian chunk goes with. */
const WORDS_OF: Readonly<Record<RussianFile, string>> = {
  'meanings-ru-hiragana.json': 'words-hiragana.json',
  'meanings-ru-katakana.json': 'words-katakana.json',
};

export type RussianChunks = Record<RussianFile, { meanings: Record<string, string> }>;

/** The text and the English meaning of every word of a serialised word chunk. */
function englishMeanings(chunks: ReadonlyMap<string, string>, name: string): Map<string, string> {
  const items: unknown = JSON.parse(chunks.get(name) ?? 'null');
  if (!Array.isArray(items)) throw new Error(`${name} is not a list`);
  const list: readonly unknown[] = items;
  const meanings = new Map<string, string>();
  for (const item of list) {
    const text: unknown = typeof item === 'object' && item !== null && Reflect.get(item, 'text');
    const meaning: unknown =
      typeof item === 'object' && item !== null && Reflect.get(item, 'meaning');
    const en: unknown =
      typeof meaning === 'object' && meaning !== null && Reflect.get(meaning, 'en');
    if (typeof text !== 'string' || typeof en !== 'string') {
      throw new Error(`${name} has an entry of another shape`);
    }
    meanings.set(text, en);
  }
  return meanings;
}

/** A list shows the part before the first `;`, so that part has a limit of its own. */
function checkMeaning(word: string, meaning: string): void {
  const parts = meaning.split('; ');
  if (parts.some((part) => part === '' || part !== part.trim() || part.includes(';'))) {
    throw new Error(`${word}: the Russian meaning "${meaning}" is empty or has an empty part`);
  }
  if (meaning.length > MEANING_LIMIT) {
    throw new Error(`${word}: the Russian meaning is over ${MEANING_LIMIT} characters`);
  }
  if ((parts[0] ?? '').length > SHORT_FLAG) {
    throw new Error(`${word}: the first Russian meaning is over ${SHORT_FLAG} characters`);
  }
}

/**
 * The Russian chunks; throws unless the table has each word outside the set exactly once, beside
 * the English meaning the word has now: a meaning that changed asks for its translation again.
 */
export function buildRussian(
  table: string,
  chunks: ReadonlyMap<string, string>,
  set: KanaWordsChunk,
): RussianChunks {
  const ofSet = new Set(set.words.flatMap(({ text, also }) => [text, also ?? text]));
  const written = new Map<string, { en: string; ru: string }>();
  for (const cell of readTable(TABLE, table, ['word', 'meaning_en', 'meaning_ru'])) {
    const word = cell('word');
    if (written.has(word)) throw new Error(`${TABLE} gives ${word} twice`);
    if (ofSet.has(word)) throw new Error(`${word} is in the set: its row in ${TABLE} goes out`);
    const ru = cell('meaning_ru');
    checkMeaning(word, ru);
    written.set(word, { en: cell('meaning_en'), ru });
  }

  const out: RussianChunks = {
    'meanings-ru-hiragana.json': { meanings: {} },
    'meanings-ru-katakana.json': { meanings: {} },
  };
  for (const file of RUSSIAN_FILES) {
    for (const [word, en] of englishMeanings(chunks, WORDS_OF[file])) {
      if (ofSet.has(word)) continue;
      const row = written.get(word);
      if (row === undefined) throw new Error(`${TABLE} has no Russian meaning of ${word}`);
      if (row.en !== en) {
        throw new Error(`${word} now means "${en}": check its translation in ${TABLE}`);
      }
      out[file].meanings[word] = row.ru;
      written.delete(word);
    }
  }
  const [extra] = written.keys();
  if (extra !== undefined) throw new Error(`${TABLE} has ${extra}, which is in no word chunk`);
  return out;
}

/** The committed table. */
export function readRussianTable(): string {
  return readFileSync(new URL(`../${TABLE}`, import.meta.url), 'utf8');
}

export function russianCounts(chunks: RussianChunks): Record<string, number> {
  return Object.fromEntries(
    RUSSIAN_FILES.map((file) => [
      file.replace(/\.json$/, ''),
      Object.keys(chunks[file].meanings).length,
    ]),
  );
}
