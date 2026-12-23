// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { loadDictionaryPart } from '@/shared/i18n';
import {} from '@/entities/learn';
import { outlineParts, reasonParts } from './home-copy';

const reason = (): string =>
  reasonParts({ kind: 'new', key: 'hiragana:は', row: 'hiragana:h' }, 'hiragana', {
    reviews: 0,
    learning: 0,
    introductions: 6,
    words: 0,
    rows: ['hiragana:h', 'hiragana:m'],
  })
    .map((part) => part.text)
    .join('');

const line = (): string =>
  outlineParts({ reviews: 5, learning: 18, introductions: 2, words: 5, rows: [] })
    .map((part) => part.text)
    .join('');

describe('the words of the outline (P9 plan, D18)', () => {
  // The first test of the file: the `home` part has not been asked for.
  it('are left out until the `home` part has loaded, and still count in the total', async () => {
    expect(line()).toBe('about 30 tasks: 5 reviews, 2 new kana');
    // The reason reads as before until the part is in (design decision 213).
    expect(reason()).toBe('next: the h row');
    await loadDictionaryPart('home');
    expect(line()).toBe('about 30 tasks: 5 reviews, 2 new kana, 5 words to read');
    expect(reason()).toBe('next: the h row and the rows after');
  });
});
