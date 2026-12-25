// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { setLocale } from '@/shared/i18n';
import type { SetItem } from '../model/word-set';
import { MeaningsNote } from './meanings-note';

const container = document.createElement('div');

const item: SetItem = {
  key: 'word:ねこ',
  text: 'ねこ',
  also: null,
  meaning: { en: 'cat', ru: 'кошка' },
  hint: {},
  names: {},
};
const own = { text: 'ねこ', meaning: 'feline', set: item };
// No chunk of Russian meanings is loaded here, as after a failure.
const other = { text: 'うがい', meaning: 'gargling', set: null };

function noteOf(words: readonly (typeof own | typeof other)[]): string {
  render(null, container);
  render(<MeaningsNote words={words} />, container);
  return container.textContent;
}

afterEach(async () => {
  render(null, container);
  await setLocale('en');
});

describe('MeaningsNote', () => {
  it('says nothing in English, or when every meaning is in the language of the interface', async () => {
    expect(noteOf([own, other])).toBe('');
    await setLocale('ru');
    expect(noteOf([own])).toBe('');
    expect(noteOf([])).toBe('');
  });

  it('says that some meanings, or all of them, are in English', async () => {
    await setLocale('ru');
    expect(noteOf([own, other])).toBe('Часть значений на английском.');
    expect(noteOf([other, other])).toBe('Значения на английском.');
  });
});
