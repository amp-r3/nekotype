import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serialize } from './output';
import { SET_FILE, buildWordSet, readSetTables } from './word-set';

const OUT = new URL('../../../apps/web/src/entities/prompt/content/', import.meta.url);

const WORD_COLUMNS = 'word also script class meaning_en meaning_ru hint_en hint_ru groups';
const SPARE_COLUMNS = 'id script class meaning_en meaning_ru groups';

type Row = Partial<Record<string, string>>;

const table = (columns: string, rows: readonly Row[]): string => {
  const names = columns.split(' ');
  const lines = [names, ...rows.map((row) => names.map((name) => row[name] ?? ''))];
  return `${lines.map((cells) => cells.join('\t')).join('\n')}\n`;
};

const WORD: Row = {
  word: 'いる',
  script: 'hiragana',
  class: 'verb',
  meaning_en: 'to be',
  meaning_ru: 'быть',
};

const SPARES: readonly Row[] = ['a', 'b', 'c'].map((id) => ({
  id,
  script: 'hiragana',
  class: 'verb',
  meaning_en: `to ${id}`,
  meaning_ru: `делать ${id}`,
}));

const build = (words: readonly Row[], spares: readonly Row[] = SPARES) =>
  buildWordSet({
    words: table(WORD_COLUMNS, words),
    spares: table(SPARE_COLUMNS, spares),
    spellings: new Set(['いる', 'ある', 'ばか', 'バカ', 'ビル', 'ビール', 'あっ', 'き']),
  });

const second = (row: Row): Row => ({
  ...WORD,
  word: 'ある',
  meaning_en: 'x',
  meaning_ru: 'y',
  ...row,
});

describe('the chunk of the set', () => {
  it('omits the other spelling, the hint and the names that a row has not', () => {
    expect(build([WORD]).words).toStrictEqual([
      {
        text: 'いる',
        class: 'verb',
        meaning: { en: 'to be', ru: 'быть' },
        groups: [],
      },
    ]);
  });

  it('counts every katakana word as a noun', () => {
    const nouns = SPARES.map((row) => ({ ...row, script: 'katakana', class: 'noun' }));
    const word = { ...WORD, word: 'バカ', also: 'ばか', script: 'katakana', class: 'adjective' };
    expect(build([word], nouns).words[0]).toMatchObject({ class: 'noun', also: 'ばか' });
  });

  it('names the other words of the set in a hint, by their main spelling', () => {
    const nouns = SPARES.map((row) => ({ ...row, script: 'katakana', class: 'noun' }));
    const katakana = { script: 'katakana', class: 'noun' };
    const beer = {
      ...katakana,
      word: 'ビール',
      meaning_en: 'beer',
      meaning_ru: 'пиво',
      // Its own word and a word outside the set are not named.
      hint_en: 'ビール; ビル is a building, not イクラ',
      hint_ru: 'не ばか',
    };
    const building = { ...katakana, word: 'ビル', meaning_en: 'building', meaning_ru: 'здание' };
    const fool = {
      ...katakana,
      word: 'バカ',
      also: 'ばか',
      meaning_en: 'fool',
      meaning_ru: 'дурак',
    };
    expect(build([beer, building, fool], nouns).words[0]?.names).toEqual({
      en: ['ビル'],
      ru: ['バカ'],
    });
  });

  it.each<[string, readonly Row[], RegExp]>([
    ['an unknown script', [{ ...WORD, script: 'kanji' }], /script/],
    ['an unknown class', [{ ...WORD, class: 'particle' }], /class/],
    ['a script that is not that of the word', [{ ...WORD, script: 'katakana' }], /not katakana/],
    ['an empty meaning', [{ ...WORD, meaning_ru: '' }], /no meaning in ru/],
    ['a spelling given twice', [WORD, WORD], /given twice/],
    ['another spelling given twice', [WORD, second({ also: 'いる' })], /given twice/],
    ['a spelling the app cannot ask', [{ ...WORD, word: 'あっ' }], /cannot ask/],
    ['a word of one kana', [{ ...WORD, word: 'き' }], /cannot ask/],
    ['another spelling that is another word', [{ ...WORD, also: 'ある' }], /other script/],
    ['a spelling in no word chunk', [{ ...WORD, also: 'イル' }], /no word chunk/],
    ['one meaning of two words', [WORD, second({ meaning_en: 'to exist, to be' })], /both mean/],
    ['the meaning of a spare one', [{ ...WORD, meaning_ru: 'делать a' }], /both mean/],
  ])('fails on %s', (_, words, message) => {
    expect(() => build(words)).toThrow(message);
  });

  it('lets two rows that never share a question show one meaning', () => {
    const noun = { class: 'noun', meaning_en: 'to be' };
    const nouns = SPARES.map((row) => ({ ...row, id: `n${row['id']}`, class: 'noun' }));
    const spares = [
      ...SPARES,
      ...nouns.map((row, i) => ({ ...row, meaning_en: `n ${i}`, meaning_ru: `н ${i}` })),
    ];
    expect(build([WORD, second(noun)], spares).words).toHaveLength(2);
  });

  it('lets two rows of one group show one meaning', () => {
    const words = [{ ...WORD, groups: 'be' }, second({ meaning_en: 'to be', groups: 'be' })];
    expect(build(words).words).toHaveLength(2);
  });

  it.each<[string, readonly Row[], RegExp]>([
    ['an id outside [a-z0-9-]', [{ ...SPARES[0], id: 'To_go' }], /id/],
    ['an id over 32 characters', [{ ...SPARES[0], id: 'a'.repeat(33) }], /id/],
    ['an id given twice', [...SPARES, { ...SPARES[0], meaning_en: 'z', meaning_ru: 'я' }], /twice/],
    ['fewer than 3 spare meanings', SPARES.slice(0, 2), /fewer than 3/],
    [
      'spare meanings that cannot stand together',
      SPARES.map((row, index) => (index < 2 ? { ...row, groups: 'g' } : row)),
      /fewer than 3/,
    ],
  ])('fails on %s', (_, spares, message) => {
    expect(() => build([WORD], spares)).toThrow(message);
  });

  it('fails on a row with a cell too few', () => {
    expect(() =>
      buildWordSet({
        words: `${WORD_COLUMNS.replaceAll(' ', '\t')}\nいる\t\n`,
        spares: table(SPARE_COLUMNS, SPARES),
        spellings: new Set(),
      }),
    ).toThrow(/line 2/);
  });

  it('is the committed chunk when built from the committed tables', () => {
    const chunks = new Map(
      ['words-hiragana.json', 'words-katakana.json'].map((name) => [
        name,
        readFileSync(new URL(name, OUT), 'utf8'),
      ]),
    );
    const built = serialize(buildWordSet(readSetTables(chunks)));
    expect(built).toBe(readFileSync(new URL(SET_FILE, OUT), 'utf8'));
  });
});
