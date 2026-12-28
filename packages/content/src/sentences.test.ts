import { readFileSync } from 'node:fs';
import { createEngine, engineTable } from '@nekotype/engine';
import { describe, expect, it } from 'vitest';
import { WORD_FILES, serialize } from './output';
import { SENTENCES_FILE, buildSentences, readSentenceTable } from './sentences';
import { buildWordSet, readSetTables } from './word-set';

const OUT = new URL('../../../apps/web/src/entities/prompt/content/', import.meta.url);

const COLUMNS =
  'id author text words forms translation_en translation_ru author_en author_ru note_en note_ru';

type Row = Partial<Record<string, string>>;

const table = (rows: readonly Row[]): string => {
  const names = COLUMNS.split(' ');
  const lines = [names, ...rows.map((row) => names.map((name) => row[name] ?? ''))];
  return `${lines.map((cells) => cells.join('\t')).join('\n')}\n`;
};

const SET = {
  words: 'いい これ これに これは ここ コーヒー きっと まっ ほん つく する こんにちは ヷ'
    .split(' ')
    .map((text) => ({
      text,
      class: 'noun' as const,
      meaning: { en: 'x', ru: 'х' },
      groups: [],
    })),
  spares: [],
};

const WORDS = new Map([
  [
    'words-hiragana.json',
    JSON.stringify([
      { text: 'いい' },
      { text: 'こんにちは', readingHints: [{ tokenIndex: 4, learner: ['wa'] }] },
    ]),
  ],
  ['words-katakana.json', '[]'],
]);

const GOOD: Row = {
  id: '1000',
  author: 'someone',
  text: 'いいよ。',
  words: 'いい',
  translation_en: 'Sure.',
  translation_ru: 'Хорошо.',
};

/** Enough other rows for the table to be long enough. */
const REST = Array.from({ length: 99 }, (_, index) => ({ ...GOOD, id: String(index + 1) }));

const build = (...rows: readonly Row[]) => buildSentences(table([...rows, ...REST]), SET, WORDS);

/** The row of the chunk that the first row of the table gives. */
const first = (row: Row) => build({ ...GOOD, ...row })[0];

const engine = createEngine(engineTable);

/** The kana each hint of a sentence stands at, with its reading. */
const hinted = (row: Row): string[] => {
  const { text = '', readingHints = [] } = first(row) ?? {};
  const { tokens } = engine.compile([{ key: text, text }], 'learner');
  return readingHints.map(
    ({ tokenIndex, learner }) => `${tokenIndex} ${tokens[tokenIndex]?.glyph} ${learner.join()}`,
  );
};

describe('the chunk of the sentences', () => {
  it('leaves out what a row has not', () => {
    expect(first({})).toStrictEqual({
      id: 1000,
      text: 'いいよ。',
      words: ['いい'],
      translation: { en: 'Sure.', ru: 'Хорошо.' },
      author: 'someone',
    });
  });

  it('holds the forms, the note and the authors of the translations', () => {
    expect(
      first({
        text: 'ここに つかないよ。',
        words: 'ここ つく',
        forms: 'つかない=つく:not',
        note_en: 'つく: a "note"',
        note_ru: 'дословно: «заметка»',
        author_ru: 'other',
      }),
    ).toMatchObject({
      words: ['ここ', 'つく'],
      forms: [{ form: 'つかない', word: 'つく', kind: 'not' }],
      note: {
        term: { en: 'つく', ru: 'дословно' },
        text: { en: 'a "note"', ru: '«заметка»' },
      },
      translators: { ru: 'other' },
    });
  });

  it('keeps the order of the table', () => {
    const ids = build({ ...GOOD, id: '900' }, { ...GOOD, id: '800' }).map(({ id }) => id);
    expect(ids.slice(0, 3)).toEqual([900, 800, 1]);
  });

  it('is the committed chunk when built from the committed table', () => {
    const chunks = new Map(
      WORD_FILES.map((name) => [name, readFileSync(new URL(name, OUT), 'utf8')]),
    );
    const built = buildSentences(readSentenceTable(), buildWordSet(readSetTables(chunks)), chunks);
    expect(serialize(built)).toBe(readFileSync(new URL(SENTENCES_FILE, OUT), 'utf8'));
  });
});

describe('the hints of the particles', () => {
  it.each<[string, Row, string[]]>([
    ['は in には', { text: 'ここには いいよ。', words: 'ここ いい' }, ['3 は wa']],
    ['へ in への', { text: 'ここへの。', words: 'ここ' }, ['2 へ e']],
    // コ, ー, ヒ, ー and を; the space is a token too.
    ['を in a later part', { text: 'いい コーヒーを。', words: 'いい コーヒー' }, ['7 を o']],
    // っと is one token, so は is the third.
    ['は after a merged っX', { text: 'きっとは。', words: 'きっと' }, ['2 は wa']],
    ['は twice', { text: 'これは ここは', words: 'これ ここ' }, ['2 は wa', '6 は wa']],
  ])('%s', (_, row, hints) => {
    expect(hinted(row)).toEqual(hints);
  });

  it('stand where every way to read the part puts them', () => {
    expect(hinted({ text: 'これには。', words: 'これ これに' })).toEqual(['3 は wa']);
  });
});

describe('a row that a reading could not show', () => {
  const threeForms = {
    text: 'した したい しない',
    words: 'する',
    forms: 'した=する:past したい=する:want しない=する:not',
  };

  it.each<[string, Row, RegExp]>([
    ['an id that is no number', { id: '12a' }, /the id is not a number/],
    ['an id given twice', { id: '7' }, /the id is given twice/],
    ['no author', { author: '' }, /no author/],
    ['no words', { words: '' }, /no words/],
    ['no translation', { translation_en: '', translation_ru: '' }, /no translation/],
    ['a translation in one language', { translation_ru: '' }, /translation is in one language/],
    ['a note in one language', { note_en: 'x' }, /note is in one language/],
    ['a note without a term', { note_en: 'いい: x', note_ru: 'х' }, /"х" is not one term/],
    ['a note with an empty term', { note_en: ': x', note_ru: 'いい: х' }, /": x" is not one term/],
    ['a note with two terms', { note_en: 'a: b: c', note_ru: 'いい: х' }, /is not one term and/],
    ['curly quotes', { note_en: '“x”', note_ru: '«х»' }, /the note has curly quotes/],

    ['a kanji', { text: '本 いい。' }, /other than kana/],
    ['a Latin letter', { text: 'いい a' }, /other than kana/],
    ['one kana', { text: 'よ。' }, /1 kana/],
    ['13 kana', { text: 'いいよねよねよね よねよねよ' }, /13 kana/],
    ['ん before を', { text: 'ほんを。', words: 'ほん' }, /ん stands before/],
    ['ん before へ', { text: 'ほん へ', words: 'ほん' }, /ん stands before/],
    ['a space at an end', { text: 'いいよ。 ' }, /a space is doubled/],
    ['two spaces', { text: 'いい  いいよ。' }, /a space is doubled/],
    ['a space before a mark', { text: 'いい 。' }, /a space is doubled/],
    ['no space after 、', { text: 'いい、いいよ。' }, /missing after 、/],
    ['a mark inside a part', { text: 'いい。いいよ' }, /a mark stands inside "いい。いいよ"/],

    ['a word that is not listed', { text: 'ここ いい' }, /"ここ" is not words of the row/],
    ['a service word before the words', { text: 'もいい' }, /"もいい" is not words/],
    ['a word after a service word', { text: 'いいよいい' }, /"いいよいい" is not words/],
    ['service words alone', { text: 'いい です' }, /"です" is not words/],
    [
      'a part whose particles depend on how it is read',
      { text: 'これは。', words: 'これ これは' },
      /"これは" can be read with its particles in different places/,
    ],
    ['a word the line does not have', { words: 'いい ここ' }, /the line has no ここ/],
    ['a word outside the set', { words: 'いい あれ' }, /あれ is no main spelling of the set/],
    [
      'a word with a particle of its own',
      { text: 'こんにちは。', words: 'こんにちは' },
      /こんにちは has a particle of its own/,
    ],
    ['a form of an unknown kind', { forms: 'いい=いい:past-not' }, /the form "いい=いい:past-not"/],
    ['a form without its word', { forms: 'いい:past' }, /the form "いい:past" cannot be read/],
    ['a form of a word not listed', { forms: 'した=する:past' }, /した is a form of する/],
    ['a form the line does not have', { forms: 'よかった=いい:past' }, /has no よかった/],

    ['a particle that っ takes in', { text: 'まっは。', words: 'まっ' }, /no token of its own/],
    ['a kana the engine cannot read', { text: 'ヷよ。', words: 'ヷ' }, /Unrepresentable/],
    ['four lines', { ...threeForms, note_en: 'する: x', note_ru: 'する: х' }, /4 lines/],
    ['four lines with a particle', { ...threeForms, text: 'したは したい しない' }, /4 lines/],
  ])('fails on %s', (_, change, message) => {
    const row = { ...GOOD, ...change };
    expect(() => build(row)).toThrow(message);
    // The row is named.
    expect(() => build(row)).toThrow(`${row['id']} ${row['text']}: `);
  });

  it('is not one with three lines, nor one of 2 or 12 kana', () => {
    expect(first(threeForms)?.forms).toHaveLength(3);
    expect(first({ text: 'いい。' })?.text).toBe('いい。');
    expect(first({ text: 'いいよねよね いいよねよね' })?.text).toHaveLength(13);
  });

  it('fails on a table of fewer than 100 rows', () => {
    expect(() => buildSentences(table(REST), SET, WORDS)).toThrow(/99 rows, fewer than 100/);
  });
});
