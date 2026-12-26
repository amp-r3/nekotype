// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_MS, foldLog } from '@nekotype/model';
import type { ModelState } from '@nekotype/model';
import { intro } from '@nekotype/model/testing';
import type { Sentence } from '@/entities/prompt';
import { addReadId, clearReadIds, readIds } from '../lib/read-sentences';
import { openSentenceKit, pickSentences } from './sentences';

/** い is introduced, so a line of い alone is open. */
const STATE: ModelState = foldLog([intro('hiragana:い', { at: 0, n: 1 })], { stats: false }).state;
/** Long after its learning step. */
const NOW = 100 * DAY_MS;

const sentence = (id: number, text = 'いい', words: readonly string[] = []): Sentence => ({
  id,
  text,
  words,
  readingHints: [],
  forms: [],
  translation: { en: 'good', ru: 'хорошо' },
  note: null,
  author: 'someone',
  translators: {},
});

const rows = (count: number): readonly Sentence[] =>
  Array.from({ length: count }, (_, i) => sentence(count - i));

const picked = (sentences: readonly Sentence[]): readonly number[] =>
  pickSentences(sentences, STATE, NOW).map(({ id }) => id);

beforeEach(() => {
  clearReadIds();
});

describe('pickSentences', () => {
  it('takes the first five open ones not read, in table order', () => {
    const table = [sentence(1, 'ねこ'), sentence(2, 'いい', ['いい']), ...rows(10)];
    addReadId(9);
    expect(picked(table)).toEqual([10, 8, 7, 6, 5]);
  });

  it('gives what is left when fewer than five are not read', () => {
    addReadId(3);
    expect(picked(rows(4))).toEqual([4, 2, 1]);
  });

  it('holds nothing while fewer than 25 are open and all are read', () => {
    const table = rows(24);
    for (const { id } of table) addReadId(id);
    expect(picked(table)).toEqual([]);
    expect(readIds().size).toBe(24);
  });

  it('starts over from the first when 25 are open and all are read', () => {
    const table = rows(25);
    for (const { id } of table) addReadId(id);
    expect(picked(table)).toEqual([25, 24, 23, 22, 21]);
    expect(readIds().size).toBe(0);
  });

  it('is not moved by a number the table does not have', () => {
    addReadId(999);
    expect(picked(rows(2))).toEqual([2, 1]);
  });
});

describe('openSentenceKit', () => {
  it('makes a kit of the sentences picked', () => {
    const kit = openSentenceKit(rows(7), STATE, NOW);
    expect(kit?.plan([], { next: () => 0 }).size).toBe(5);
    expect(kit?.end()).toEqual([]);
  });

  it('gives none without a sentence to read, or without a state', () => {
    expect(openSentenceKit([sentence(1, 'ねこ')], STATE, NOW)).toBeNull();
    expect(openSentenceKit(rows(7), null, NOW)).toBeNull();
  });
});
