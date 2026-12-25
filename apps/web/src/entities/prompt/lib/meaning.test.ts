import { afterAll, describe, expect, it } from 'vitest';
import { setLocale } from '@/shared/i18n';
import { loadWordItems } from '../model/content';
import { loadWordSet } from '../model/word-set';
import { shownMeaning, wordTile } from './meaning';

// A text of no chunk: its Russian meaning is never there.
const dictionary = { text: 'ねこね', meaning: 'idiot; fool', short: 'idiot', set: null };

afterAll(async () => {
  await setLocale('en');
});

describe('shownMeaning', () => {
  it('gives a word of the set its own meaning under both spellings', async () => {
    const { byText } = await loadWordSet();
    for (const text of ['バカ', 'ばか']) {
      const word = { ...dictionary, set: byText.get(text) ?? null };
      expect(shownMeaning(word, 'en'), text).toEqual({
        text: 'idiot, stupid',
        short: 'idiot, stupid',
        lang: 'en',
        foreign: false,
      });
      expect(shownMeaning(word, 'ru'), text).toMatchObject({ text: 'дурак', lang: 'ru' });
      expect(wordTile(word, 'ru')).toMatchObject({ short: 'дурак', lang: 'ru', whole: true });
    }
  });

  it('gives a word without a translation the dictionary’s, foreign outside English', () => {
    expect(shownMeaning(dictionary, 'en')).toEqual({
      text: 'idiot; fool',
      short: 'idiot',
      lang: 'en',
      foreign: false,
    });
    expect(shownMeaning(dictionary, 'ru')).toMatchObject({ lang: 'en', foreign: true });
    expect(wordTile(dictionary, 'ru')).toMatchObject({ short: 'idiot', whole: false });
  });

  it('gives any other word its translation in Russian, the first part as the short one', async () => {
    await setLocale('ru');
    const item = (await loadWordItems('hiragana')).find(({ text }) => text === 'あざ');
    if (item === undefined) throw new Error('あざ is not in the chunk');
    expect(shownMeaning(item, 'ru')).toEqual({
      text: 'родимое пятно; синяк',
      short: 'родимое пятно',
      lang: 'ru',
      foreign: false,
    });
    expect(wordTile(item, 'ru')).toMatchObject({
      short: 'родимое пятно',
      lang: 'ru',
      whole: false,
    });
    expect(shownMeaning(item, 'en')).toMatchObject({ text: 'birthmark; bruise', lang: 'en' });
  });
});
