import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serialize } from './output';
import { RUSSIAN_FILES, buildRussian, readRussianTable } from './russian-meanings';
import { buildWordSet, readSetTables } from './word-set';

const OUT = new URL('../../../apps/web/src/entities/prompt/content/', import.meta.url);

const item = (text: string, en: string) => ({ text, meaning: { en } });

const CHUNKS = new Map([
  ['words-hiragana.json', JSON.stringify([item('うがい', 'gargling'), item('いる', 'to be')])],
  ['words-katakana.json', JSON.stringify([item('アイコン', 'icon'), item('バカ', 'fool')])],
]);

const word = { class: 'noun', meaning: { en: 'x', ru: 'х' }, groups: [] } as const;
const SET = {
  words: [
    { ...word, groups: [], text: 'いる' },
    { ...word, groups: [], text: 'ばか', also: 'バカ' },
  ],
  spares: [],
};

const UGAI = ['うがい', 'gargling', 'полоскание горла'];
const ICON = ['アイコン', 'icon', 'значок; иконка'];

const build = (...rows: readonly (readonly string[])[]) =>
  buildRussian(
    `${[['word', 'meaning_en', 'meaning_ru'], ...rows].map((row) => row.join('\t')).join('\n')}\n`,
    CHUNKS,
    SET,
  );

describe('the Russian meanings', () => {
  it('give every word outside the set its meaning, in the chunk of its script', () => {
    expect(build(ICON, UGAI)).toEqual({
      'meanings-ru-hiragana.json': { meanings: { うがい: 'полоскание горла' } },
      'meanings-ru-katakana.json': { meanings: { アイコン: 'значок; иконка' } },
    });
  });

  it.each<[string, readonly (readonly string[])[], RegExp]>([
    ['a word with no row', [UGAI], /no Russian meaning of アイコン/],
    ['a word given twice', [UGAI, UGAI, ICON], /twice/],
    ['a word of the set', [UGAI, ICON, ['いる', 'to be', 'быть']], /in the set/],
    [
      'the other spelling of a word of the set',
      [UGAI, ICON, ['バカ', 'fool', 'дурак']],
      /in the set/,
    ],
    ['a word in no chunk', [UGAI, ICON, ['ねこ', 'cat', 'кошка']], /no word chunk/],
    [
      'an English meaning that has changed',
      [['うがい', 'gargle', 'полоскание'], ICON],
      /now means/,
    ],
    ['an empty meaning', [['うがい', 'gargling', ''], ICON], /empty/],
    ['an empty part', [['うがい', 'gargling', 'полоскание; '], ICON], /empty/],
    ['a meaning over 60 characters', [['うがい', 'gargling', `а; ${'б'.repeat(58)}`]], /over 60/],
    ['a first part over 40 characters', [['うがい', 'gargling', 'а'.repeat(41)]], /over 40/],
  ])('fail on %s', (_, rows, message) => {
    expect(() => build(...rows)).toThrow(message);
  });

  it('are the committed chunks when built from the committed table', () => {
    const chunks = new Map(
      [...CHUNKS.keys()].map((name) => [name, readFileSync(new URL(name, OUT), 'utf8')]),
    );
    const built = buildRussian(readRussianTable(), chunks, buildWordSet(readSetTables(chunks)));
    for (const file of RUSSIAN_FILES) {
      expect(serialize(built[file]), file).toBe(readFileSync(new URL(file, OUT), 'utf8'));
    }
  });
});
