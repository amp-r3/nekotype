import { describe, expect, it } from 'vitest';
import { loadWordSet } from '../model/word-set';
import { shownMeaning, wordTile } from './meaning';

const dictionary = { meaning: 'idiot; fool', short: 'idiot', set: null };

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

  it('gives any other word the dictionary’s, foreign outside English', () => {
    expect(shownMeaning(dictionary, 'en')).toEqual({
      text: 'idiot; fool',
      short: 'idiot',
      lang: 'en',
      foreign: false,
    });
    expect(shownMeaning(dictionary, 'ru')).toMatchObject({ lang: 'en', foreign: true });
    expect(wordTile(dictionary, 'ru')).toMatchObject({ short: 'idiot', whole: false });
  });
});
