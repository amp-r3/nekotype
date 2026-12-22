import { readFileSync } from 'node:fs';
import { wordEntry } from '@nekotype/model';
import type { SetWord, SpareMeaning, WordSet } from '@nekotype/model';
import type { MeaningKey, Track, WordClass } from '@nekotype/shared/types';

/** The parts of speech of the table; a question's options are of one. */
const CLASSES: readonly WordClass[] = ['noun', 'verb', 'adjective', 'adverb', 'pointing', 'phrase'];

/** A meaning a question can show: that of a word of the set, or a spare one. */
export interface Meaning {
  readonly key: MeaningKey;
  readonly track: Track;
  readonly cls: WordClass;
  readonly groups: readonly string[];
  /** What the option says, in English and in Russian. */
  readonly shown: readonly [string, string];
}

/** The two tables as the model reads them, and the meanings, which it never sees. */
export interface SetTable {
  readonly set: WordSet;
  /** Those of the words in table order, then the spare ones. */
  readonly meanings: readonly Meaning[];
}

const WORDS = 'kana-words.tsv';
const SPARES = 'spare-meanings.tsv';

/** The rows of a table of `packages/content`: the cell of a column, empty when there is none. */
function readTable(file: string): readonly ((column: string) => string)[] {
  const url = new URL(`../../content/${file}`, import.meta.url);
  const [head = '', ...rows] = readFileSync(url, 'utf8').trimEnd().split('\n');
  const names = head.split('\t');
  return rows.map((row) => {
    const cells = row.split('\t');
    return (column) => cells[names.indexOf(column)] ?? '';
  });
}

type Columns = Pick<Meaning, 'track' | 'cls' | 'groups' | 'shown'>;

/** The columns both tables have. */
function columnsOf(cell: (column: string) => string, row: string): Columns {
  const track = cell('script');
  const cls = CLASSES.find((c) => c === cell('class'));
  if ((track !== 'hiragana' && track !== 'katakana') || cls === undefined) {
    throw new Error(`the row of ${row} cannot be read`);
  }
  return {
    track,
    // The part of speech a question goes by: every katakana word counts as a noun.
    cls: track === 'katakana' ? 'noun' : cls,
    groups: cell('groups')
      .split(' ')
      .filter((group) => group !== ''),
    shown: [cell('meaning_en'), cell('meaning_ru')],
  };
}

/** Reads both tables. A word that `wordEntry` rejects is left out: the content build fails on one. */
export function readSet(): SetTable {
  const meanings: Meaning[] = [];
  const words: SetWord[] = [];
  const spares: SpareMeaning[] = [];
  for (const cell of readTable(WORDS)) {
    const text = cell('word');
    const entry = wordEntry(text);
    if (entry === null) continue;
    const { shown, ...columns } = columnsOf(cell, text);
    const key = `word:${text}` as const;
    const also = cell('also');
    const { cls, groups } = columns;
    words.push({ key, entry, also: also === '' ? null : also, cls, groups });
    meanings.push({ key, shown, ...columns });
  }
  for (const cell of readTable(SPARES)) {
    const id = cell('id');
    const { shown, ...columns } = columnsOf(cell, id);
    const key = `spare:${id}` as const;
    spares.push({ key, ...columns });
    meanings.push({ key, shown, ...columns });
  }
  return { set: { words, spares }, meanings };
}
