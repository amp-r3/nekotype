import { readFileSync } from 'node:fs';
import { wordEntry } from '@nekotype/model';
import type { Track, WordClass } from '@nekotype/shared/types';

// The chunk of the set of words (P13, D7): `kana-words.tsv` and `spare-meanings.tsv` -> the words
// with their meanings in both languages, and the spare meanings.

export const SET_FILE = 'kana-words.json';

const CLASSES: readonly WordClass[] = ['noun', 'verb', 'adjective', 'adverb', 'pointing', 'phrase'];
const LANGUAGES = ['en', 'ru'] as const;
/** A run of kana in a hint. */
const KANA_RUN = /[ぁ-ゖァ-ヺー]+/g;
const SPARE_ID = /^[a-z0-9-]{1,32}$/;
/** The wrong options of a question, which spare meanings alone must be able to fill. */
const SPARES_BESIDE = 3;

type Language = (typeof LANGUAGES)[number];
type Texts = Record<Language, string>;

export interface SetWordRow {
  text: string;
  also?: string;
  class: WordClass;
  meaning: Texts;
  hint?: Partial<Texts>;
  /** The words of the set each hint names, by main spelling. */
  names?: Partial<Record<Language, string[]>>;
  groups: string[];
}

export interface SpareRow {
  id: string;
  script: Track;
  class: WordClass;
  meaning: Texts;
  groups: string[];
}

export interface KanaWordsChunk {
  words: SetWordRow[];
  spares: SpareRow[];
}

export interface SetTables {
  /** The text of `kana-words.tsv`. */
  words: string;
  /** The text of `spare-meanings.tsv`. */
  spares: string;
  /** Every spelling of the word chunks. */
  spellings: ReadonlySet<string>;
}

type Cell = (column: string) => string;

/** The rows of a table: the cell of a column by its name in the first line. */
function readTable(file: string, text: string, columns: readonly string[]): Cell[] {
  const [head = '', ...rows] = text.replace(/\n+$/, '').split('\n');
  const names = head.split('\t');
  for (const column of columns) {
    if (!names.includes(column)) throw new Error(`${file} has no column ${column}`);
  }
  return rows.map((row, index) => {
    const cells = row.split('\t');
    if (cells.length !== names.length) {
      throw new Error(`${file}, line ${index + 2}: ${cells.length} cells of ${names.length}`);
    }
    return (column) => cells[names.indexOf(column)] ?? '';
  });
}

const toHiragana = (text: string): string =>
  text.replace(/[ァ-ヶ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60));

/** `readWords` has already rejected a word without an entry. */
const scriptOf = (word: SetWordRow): Track | undefined => wordEntry(word.text)?.track;

/** The columns both tables have; `row` names the row in an error. */
function readColumns(cell: Cell, row: string): Omit<SpareRow, 'id'> {
  const script = cell('script');
  if (script !== 'hiragana' && script !== 'katakana') {
    throw new Error(`${row}: the script "${script}" cannot be read`);
  }
  const cls = CLASSES.find((c) => c === cell('class'));
  if (cls === undefined) throw new Error(`${row}: the class "${cell('class')}" cannot be read`);
  const meaning = { en: cell('meaning_en'), ru: cell('meaning_ru') };
  for (const language of LANGUAGES) {
    if (wordings(meaning[language]).length === 0) {
      throw new Error(`${row}: no meaning in ${language}`);
    }
  }
  return {
    script,
    // The part of speech a question goes by: every katakana word counts as a noun.
    class: script === 'katakana' ? 'noun' : cls,
    meaning,
    groups: cell('groups')
      .split(' ')
      .filter((group) => group !== ''),
  };
}

/** The wordings of a meaning, without the notes in brackets. */
function wordings(text: string): string[] {
  return text
    .replace(/\(.*?\)/g, '')
    .split(/[;,]/)
    .map((part) => part.replace(/[!?]/g, '').trim().toLowerCase())
    .filter((part) => part !== '');
}

const sharesGroup = (a: { groups: string[] }, b: { groups: string[] }): boolean =>
  a.groups.some((group) => b.groups.includes(group));

function readWords(text: string, spellings: ReadonlySet<string>): SetWordRow[] {
  const columns = ['word', 'also', 'script', 'class', 'meaning_en', 'meaning_ru'];
  const rows = readTable('kana-words.tsv', text, [...columns, 'hint_en', 'hint_ru', 'groups']);
  /** Every spelling of the set, main and other, to the main one. */
  const mains = new Map<string, string>();
  const words = rows.map((cell) => {
    const main = cell('word');
    const also = cell('also');
    const { script, ...rest } = readColumns(cell, main);
    const entry = wordEntry(main);
    if (entry === null) throw new Error(`${main}: the app cannot ask this spelling`);
    if (entry.track !== script) throw new Error(`${main} is not ${script}`);
    for (const spelling of also === '' ? [main] : [main, also]) {
      if (mains.has(spelling)) throw new Error(`the spelling ${spelling} is given twice`);
      if (!spellings.has(spelling)) throw new Error(`${spelling} is in no word chunk`);
      mains.set(spelling, main);
    }
    if (
      also !== '' &&
      (wordEntry(also)?.track === script || toHiragana(also) !== toHiragana(main))
    ) {
      throw new Error(`${also} is not ${main} in the other script`);
    }
    const word: SetWordRow = { text: main, ...rest };
    if (also !== '') word.also = also;
    const hint: Partial<Texts> = {};
    for (const language of LANGUAGES) {
      const line = cell(`hint_${language}`);
      if (line !== '') hint[language] = line;
    }
    if (Object.keys(hint).length > 0) word.hint = hint;
    return word;
  });

  for (const word of words) {
    const names: Partial<Record<Language, string[]>> = {};
    for (const language of LANGUAGES) {
      const named = new Set<string>();
      for (const [run] of word.hint?.[language]?.matchAll(KANA_RUN) ?? []) {
        const main = mains.get(run);
        if (main !== undefined && main !== word.text) named.add(main);
      }
      if (named.size > 0) names[language] = [...named];
    }
    if (Object.keys(names).length > 0) word.names = names;
  }
  return words;
}

function readSpares(text: string): SpareRow[] {
  const columns = ['id', 'script', 'class', 'meaning_en', 'meaning_ru', 'groups'];
  const ids = new Set<string>();
  return readTable('spare-meanings.tsv', text, columns).map((cell) => {
    const id = cell('id');
    if (!SPARE_ID.test(id)) throw new Error(`the id "${id}" is not [a-z0-9-] of 32 at most`);
    if (ids.has(id)) throw new Error(`the id ${id} is given twice`);
    ids.add(id);
    return { id, ...readColumns(cell, id) };
  });
}

/**
 * Two rows that can stand in one question, so of one script and one class, must not show one
 * meaning without a common group.
 */
function checkMeanings({ words, spares }: KanaWordsChunk): void {
  const rows = [
    ...words.map((word) => ({ ...word, name: word.text, script: scriptOf(word) })),
    ...spares.map((spare) => ({ ...spare, name: spare.id })),
  ];
  for (const language of LANGUAGES) {
    const taken = new Map<string, (typeof rows)[number][]>();
    for (const row of rows) {
      for (const wording of new Set(wordings(row.meaning[language]))) {
        const key = `${row.script} ${row.class} ${wording}`;
        const before = taken.get(key) ?? [];
        const other = before.find((b) => !sharesGroup(b, row));
        if (other !== undefined) {
          throw new Error(`${other.name} and ${row.name} both mean "${wording}" with no group`);
        }
        taken.set(key, [...before, row]);
      }
    }
  }
}

/** Whether `count` of the rows can stand in one question: no two of them share a group. */
function canStandTogether(rows: readonly SpareRow[], count: number): boolean {
  if (count === 0) return true;
  return rows.some((row, index) =>
    canStandTogether(
      rows.slice(index + 1).filter((other) => !sharesGroup(row, other)),
      count - 1,
    ),
  );
}

function checkSpares({ words, spares }: KanaWordsChunk): void {
  for (const word of words) {
    const script = scriptOf(word);
    const beside = spares.filter(
      (s) => s.script === script && s.class === word.class && !sharesGroup(s, word),
    );
    if (!canStandTogether(beside, SPARES_BESIDE)) {
      throw new Error(`${word.text}: fewer than ${SPARES_BESIDE} spare meanings can stand by it`);
    }
  }
}

/** The chunk of the set; throws on a table that a question could not be made from. */
export function buildWordSet({ words, spares, spellings }: SetTables): KanaWordsChunk {
  const chunk = { words: readWords(words, spellings), spares: readSpares(spares) };
  checkMeanings(chunk);
  checkSpares(chunk);
  return chunk;
}

/** Every spelling of the serialised word chunks. */
export function chunkSpellings(chunks: ReadonlyMap<string, string>): Set<string> {
  const spellings = new Set<string>();
  for (const name of ['words-hiragana.json', 'words-katakana.json']) {
    const items: unknown = JSON.parse(chunks.get(name) ?? 'null');
    if (!Array.isArray(items)) throw new Error(`${name} is not a list`);
    const list: readonly unknown[] = items;
    for (const item of list) {
      if (typeof item === 'object' && item !== null && 'text' in item) {
        if (typeof item.text === 'string') spellings.add(item.text);
      }
    }
  }
  return spellings;
}

/** The two committed tables, with the spellings of the word chunks. */
export function readSetTables(chunks: ReadonlyMap<string, string>): SetTables {
  const read = (file: string): string =>
    readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  return {
    words: read('kana-words.tsv'),
    spares: read('spare-meanings.tsv'),
    spellings: chunkSpellings(chunks),
  };
}

export function setCounts({ words, spares }: KanaWordsChunk): Record<string, number> {
  return { 'kana-words': words.length, 'spare-meanings': spares.length };
}
