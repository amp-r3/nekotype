// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { loadDictionaryPart } from '@/shared/i18n';
import { outlineParts } from './home-copy';

const line = (): string =>
  outlineParts({ reviews: 5, learning: 18, introductions: 2, words: 5, rows: [] })
    .map((part) => part.text)
    .join('');

describe('the words of the outline (P9 plan, D18)', () => {
  // The first test of the file: the `home` part has not been asked for.
  it('are left out until the `home` part has loaded, and still count in the total', async () => {
    expect(line()).toBe('about 30 tasks: 5 reviews, 2 new kana');
    await loadDictionaryPart('home');
    expect(line()).toBe('about 30 tasks: 5 reviews, 2 new kana, 5 words');
  });
});
