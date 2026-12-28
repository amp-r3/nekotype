import { readFileSync } from 'node:fs';
import { createEngine, engineTable } from '@nekotype/engine';
import type { ReadingHint, Strictness } from '@nekotype/engine';
import { isObject } from '@nekotype/shared/runtime';
import { readTable } from './table';
import type { Cell } from './table';
import type { KanaWordsChunk } from './word-set';

// The chunk of the sentences (P15): `kana-sentences.tsv` -> the sentences with their words, forms,
// translations and authors. Every error names the row by its id and its text.

export const SENTENCES_FILE = 'kana-sentences.json';

const TABLE = 'kana-sentences.tsv';
const COLUMNS =
  'id author text words forms translation_en translation_ru author_en author_ru note_en note_ru';

/** What a sentence may use beside the words of the set (docs/spec/learning-sentences.md, "Service words"). */
const SERVICE_WORDS =
  'は が を に へ の と も から まで でも なら って か ね よ な ん だ です だった でした じゃない'.split(
    ' ',
  );

/** How a particle is said; は, へ and を among the service words are always particles. */
const PARTICLES: ReadonlyMap<string, string> = new Map([
  ['は', 'wa'],
  ['へ', 'e'],
  ['を', 'o'],
]);

const FORM_KINDS = [
  'not',
  'past',
  'polite',
  'polite-past',
  'polite-not',
  'polite-now',
  'want',
  'lets',
  'ask',
  'polite-ask',
  'ask-not',
  'order',
] as const;

const STRICTNESS: readonly Strictness[] = ['learner', 'ime'];

const SENTENCES_MIN = 100;
const KANA_MIN = 2;
const KANA_MAX = 12;
/** The lines a phone has room for under the translation. */
const LINES_MAX = 3;

type FormKind = (typeof FORM_KINDS)[number];
type Texts = { en: string; ru: string };

interface SentenceForm {
  /** As it stands in the line. */
  form: string;
  /** The word of the set it is a form of. */
  word: string;
  kind: FormKind;
}

/** What the words alone do not tell: `もう いい` or `literally`, and what it says. */
interface SentenceNote {
  term: Texts;
  text: Texts;
}

export interface SentenceRow {
  /** The number of the sentence in Tatoeba. */
  id: number;
  text: string;
  words: string[];
  readingHints?: ReadingHint[];
  forms?: SentenceForm[];
  translation: Texts;
  note?: SentenceNote;
  author: string;
  /** The authors of the translations that are Tatoeba's; ours have none. */
  translators?: Partial<Texts>;
}

const engine = createEngine(engineTable);

const listOf = (cell: string): string[] => (cell === '' ? [] : cell.split(' '));

/** The words of the serialised word chunks that have a particle of their own inside. */
function hintedWords(chunks: ReadonlyMap<string, string>): Set<string> {
  const hinted = new Set<string>();
  for (const name of ['words-hiragana.json', 'words-katakana.json']) {
    const items: unknown = JSON.parse(chunks.get(name) ?? 'null');
    if (!Array.isArray(items)) throw new Error(`${name} is not a list`);
    const list: readonly unknown[] = items;
    for (const item of list) {
      if (!isObject(item) || typeof item['text'] !== 'string') {
        throw new Error(`${name} has an entry of another shape`);
      }
      if (item['readingHints'] !== undefined) hinted.add(item['text']);
    }
  }
  return hinted;
}

interface Unit {
  text: string;
  /** Its offset in the part. */
  at: number;
  service: boolean;
}

/** Every way to read a part of a line: one or more of `own`, then any number of service words. */
function splits(part: string, own: readonly string[]): Unit[][] {
  const found: Unit[][] = [];
  const walk = (at: number, units: readonly Unit[]): void => {
    if (at === part.length) {
      if (units.length > 0) found.push([...units]);
      return;
    }
    const next = (words: readonly string[], service: boolean): void => {
      for (const text of words) {
        if (part.startsWith(text, at)) walk(at + text.length, [...units, { text, at, service }]);
      }
    };
    if (units.at(-1)?.service !== true) next(own, false);
    if (units.length > 0) next(SERVICE_WORDS, true);
  };
  walk(0, []);
  return found;
}

/** The offsets of the particles in a part that is read as `units`. */
const particlesOf = (units: readonly Unit[]): number[] =>
  units.flatMap(({ text, at, service }) =>
    service ? Array.from(text).flatMap((kana, i) => (PARTICLES.has(kana) ? [at + i] : [])) : [],
  );

/** The words and forms of the row that the line has, and the offsets of its particles. */
function readParts(
  text: string,
  own: readonly string[],
): { used: ReadonlySet<string>; particles: ReadonlySet<number> } {
  const used = new Set<string>();
  const particles = new Set<number>();
  let from = 0;
  for (const part of text.split(' ')) {
    const bare = part.replace(/[、。！？]+$/u, '');
    if (/[、。！？]/u.test(bare)) throw new Error(`a mark stands inside "${part}"`);
    const found = splits(bare, own);
    const [first] = found;
    if (first === undefined) {
      throw new Error(`"${bare}" is not words of the row and service words after them`);
    }
    const offsets = particlesOf(first);
    if (found.some((units) => particlesOf(units).join() !== offsets.join())) {
      throw new Error(`"${bare}" can be read with its particles in different places`);
    }
    for (const unit of found.flat()) if (!unit.service) used.add(unit.text);
    for (const offset of offsets) particles.add(from + offset);
    from += part.length + 1;
  }
  return { used, particles };
}

/** The hints of the kana at `particles`, offsets in the text, by the engine's tokens. */
function hintsOf(text: string, particles: ReadonlySet<number>): ReadingHint[] {
  const hints: ReadingHint[] = [];
  let at = 0;
  engine.compile([{ key: text, text }], 'learner').tokens.forEach(({ glyph }, tokenIndex) => {
    const said = particles.has(at) ? PARTICLES.get(glyph) : undefined;
    if (said !== undefined) hints.push({ tokenIndex, learner: [said] });
    at += glyph.length;
  });
  // っ before a particle would make one token of both.
  if (hints.length !== particles.size) throw new Error('a particle is no token of its own');
  return hints;
}

function checkText(text: string): void {
  if (!/^[ぁ-ゖァ-ヺー 、。！？]+$/u.test(text)) {
    throw new Error('the text has a character other than kana, ー, a space and 、。！？');
  }
  const kana = text.replace(/[ 、。！？]/gu, '');
  if (kana.length < KANA_MIN || kana.length > KANA_MAX) {
    throw new Error(`${kana.length} kana, not ${KANA_MIN} to ${KANA_MAX}`);
  }
  if (/[んン][をへ]/u.test(kana)) throw new Error('ん stands before を or へ');
  if (/^ | $| {2}| [、。！？]|、(?! )/u.test(text)) {
    throw new Error('a space is doubled, at an end or before a mark, or is missing after 、');
  }
}

function readForms(cell: string, words: readonly string[]): SentenceForm[] {
  return listOf(cell).map((item) => {
    const [, form = '', word = '', name = ''] = /^([^=:]+)=([^=:]+):([^=:]+)$/u.exec(item) ?? [];
    const kind = FORM_KINDS.find((each) => each === name);
    if (kind === undefined) throw new Error(`the form "${item}" cannot be read`);
    if (!words.includes(word)) throw new Error(`${form} is a form of ${word}, no word of the row`);
    return { form, word, kind };
  });
}

/** Both languages of a pair of cells; null when both are empty. */
function readTexts(cell: Cell, column: 'translation' | 'note'): Texts | null {
  const texts = { en: cell(`${column}_en`), ru: cell(`${column}_ru`) };
  if (texts.en === '' && texts.ru === '') return null;
  if (texts.en === '' || texts.ru === '') throw new Error(`the ${column} is in one language only`);
  // The interface font has the straight ones alone.
  if (/[“”„‘’]/u.test(texts.en + texts.ru)) throw new Error(`the ${column} has curly quotes`);
  return texts;
}

/** A note, `term: text` in both languages: the screen shows the two apart. */
function readNote(cell: Cell): SentenceNote | null {
  const texts = readTexts(cell, 'note');
  if (texts === null) return null;
  const split = (note: string): readonly [term: string, text: string] => {
    const [term = '', text = '', ...rest] = note.split(': ').map((part) => part.trim());
    if (term === '' || text === '' || rest.length > 0) {
      throw new Error(`the note "${note}" is not one term and its text`);
    }
    return [term, text];
  };
  const [en, ru] = [split(texts.en), split(texts.ru)];
  return { term: { en: en[0], ru: ru[0] }, text: { en: en[1], ru: ru[1] } };
}

function readRow(cell: Cell, set: ReadonlySet<string>, hinted: ReadonlySet<string>): SentenceRow {
  if (!/^[1-9]\d*$/.test(cell('id'))) throw new Error('the id is not a number');
  const author = cell('author');
  if (author === '') throw new Error('no author');
  const text = cell('text');
  checkText(text);

  const words = listOf(cell('words'));
  if (words.length === 0) throw new Error('no words');
  for (const word of words) {
    if (!set.has(word)) throw new Error(`${word} is no main spelling of the set`);
    if (hinted.has(word)) throw new Error(`${word} has a particle of its own`);
  }
  const forms = readForms(cell('forms'), words);

  const { used, particles } = readParts(text, [
    ...new Set([...words, ...forms.map(({ form }) => form)]),
  ]);
  for (const { form } of forms) {
    if (!used.has(form)) throw new Error(`the line has no ${form}`);
  }
  for (const word of words) {
    if (!used.has(word) && !forms.some((form) => form.word === word)) {
      throw new Error(`the line has no ${word}`);
    }
  }

  const readingHints = hintsOf(text, particles);
  for (const strictness of STRICTNESS) {
    engine.compile([{ key: text, text }], strictness);
    engine.compile([{ key: text, text, readingHints }], strictness);
  }

  const translation = readTexts(cell, 'translation');
  if (translation === null) throw new Error('no translation');
  const note = readNote(cell);
  const said = new Set(readingHints.flatMap(({ learner }) => learner));
  const lines = forms.length + (note === null ? 0 : 1) + said.size;
  if (lines > LINES_MAX) {
    throw new Error(`${lines} lines under the translation, not ${LINES_MAX} at most`);
  }

  const row: SentenceRow = { id: Number(cell('id')), text, words, translation, author };
  if (readingHints.length > 0) row.readingHints = readingHints;
  if (forms.length > 0) row.forms = forms;
  if (note !== null) row.note = note;
  const translators: Partial<Texts> = {};
  if (cell('author_en') !== '') translators.en = cell('author_en');
  if (cell('author_ru') !== '') translators.ru = cell('author_ru');
  if (Object.keys(translators).length > 0) row.translators = translators;
  return row;
}

/** The sentences in table order; throws on a row that a reading could not show as it is. */
export function buildSentences(
  table: string,
  set: KanaWordsChunk,
  words: ReadonlyMap<string, string>,
): SentenceRow[] {
  const mains = new Set(set.words.map(({ text }) => text));
  const hinted = hintedWords(words);
  const ids = new Set<number>();
  const rows = readTable(TABLE, table, COLUMNS.split(' ')).map((cell) => {
    try {
      const row = readRow(cell, mains, hinted);
      if (ids.has(row.id)) throw new Error('the id is given twice');
      ids.add(row.id);
      return row;
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      throw new Error(`${TABLE}, ${cell('id')} ${cell('text')}: ${why}`, { cause: error });
    }
  });
  if (rows.length < SENTENCES_MIN) {
    throw new Error(`${TABLE} has ${rows.length} rows, fewer than ${SENTENCES_MIN}`);
  }
  return rows;
}

/** The committed table. */
export function readSentenceTable(): string {
  return readFileSync(new URL(`../${TABLE}`, import.meta.url), 'utf8');
}
