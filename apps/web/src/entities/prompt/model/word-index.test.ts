import { describe, expect, it } from 'vitest';
import { foldLog, kanaOfReading, openingKana, ITEMS } from '@nekotype/model';
import { intro } from '@nekotype/model/testing';
import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { cachedPerTrack, loadWordItems } from './content';
import type { WordItem } from './content';
import { createWordIndex, loadWordIndex, readableWords, shownCount } from './word-index';
import type { IndexedWord } from './word-index';

const TRACKS = ['hiragana', 'katakana'] as const;

const items = (...texts: readonly string[]): readonly WordItem[] =>
  texts.map((text) => ({ id: `w:hiragana:${text}`, text, meaning: 'm', short: 's', set: null }));

const texts = (words: readonly IndexedWord[] | undefined) => words?.map((word) => word.text);

/** The statistics of a log that introduces the kana and rules one after another. */
function statsOf(keys: readonly (LearnKanaKey | RuleKey)[]) {
  const { stats } = foldLog(
    keys.map((key, n) => intro(key, { at: n * 1000, n: n + 1 })),
    { stats: true },
  );
  if (stats === null) throw new Error('no statistics');
  return stats;
}

describe('the word index', () => {
  it('drops only the words of fewer than 2 kana from the shipped chunks', async () => {
    const dropped: string[] = [];
    for (const track of TRACKS) {
      const index = await loadWordIndex(track);
      const chunk = await loadWordItems(track);
      dropped.push(...chunk.filter((item) => !index.byId.has(item.id)).map((item) => item.text));
      expect(index.words.map((word) => word.id)).toEqual(
        chunk.filter((item) => index.byId.has(item.id)).map((item) => item.id),
      );
    }
    for (const text of dropped) expect(kanaOfReading(text).length, text).toBeLessThan(2);
    expect(dropped).toEqual(['あっ', 'え', 'にゃー', 'アッ', 'キー', 'グー', 'パー']);
  });

  it('puts each word under the row of its kana that comes last in track order', async () => {
    for (const track of TRACKS) {
      const index = await loadWordIndex(track);
      for (const word of index.words) {
        expect(word.row, word.text).toBe(ITEMS.get(openingKana(word.entry))?.row);
      }
      const listed = [...index.byRow].flatMap(([row, words]) =>
        words.map((word) => (word.row === row ? word.id : `misplaced ${word.id}`)),
      );
      expect(listed.sort()).toEqual(index.words.map((word) => word.id).sort());
    }
    expect((await loadWordIndex('hiragana')).byRow.get('hiragana:r')).toHaveLength(220);
  });

  it('lists a row and a kana shortest first, then in chunk order, a word once', () => {
    const index = createWordIndex('hiragana', items('いいえ', 'ここ', 'いえ', 'あい', 'アイ'));
    expect(texts(index.words)).toEqual(['いいえ', 'ここ', 'いえ', 'あい']);
    expect(texts(index.byRow.get('hiragana:vowels'))).toEqual(['いえ', 'あい', 'いいえ']);
    expect(texts(index.byKana.get('hiragana:い'))).toEqual(['いえ', 'あい', 'いいえ']);
    expect(texts(index.byKana.get('hiragana:こ'))).toEqual(['ここ']);
    expect(index.byKana.has('hiragana:う')).toBe(false);
    expect(index.byRow.has('hiragana:s')).toBe(false);
  });

  it('orders the readable words by the last to become readable, then length, then chunk', () => {
    const index = createWordIndex(
      'hiragana',
      items('いいえ', 'あい', 'いえ', 'あお', 'かい', 'きって', 'いか'),
    );
    const stats = statsOf([
      'hiragana:あ',
      'hiragana:い',
      'hiragana:え',
      'hiragana:か',
      'hiragana:き',
      'hiragana:て',
    ]);
    // お and the rule of っ never entered, so あお and きって are not readable.
    expect(texts(readableWords(index, stats))).toEqual(['かい', 'いか', 'いえ', 'いいえ', 'あい']);
    expect(readableWords(index, statsOf([]))).toEqual([]);
  });

  it('puts the words of the newest kana before those a new rule made readable', () => {
    const index = createWordIndex('hiragana', items('きって', 'あい', 'かい'));
    const stats = statsOf([
      'hiragana:あ',
      'hiragana:い',
      'hiragana:き',
      'hiragana:て',
      'hiragana:か',
      'rule:sokuon',
    ]);
    // きって became readable last (the rule), but its latest kana, て, is older than か.
    expect(texts(readableWords(index, stats))).toEqual(['かい', 'きって', 'あい']);
  });

  it('keeps the readings of the particles of a word', async () => {
    const { byId } = await loadWordIndex('hiragana');
    expect(byId.get('w:hiragana:こんにちは')?.readingHints).toEqual([
      { tokenIndex: 4, learner: ['wa'] },
    ]);
    expect(byId.get('w:hiragana:おはよう')?.readingHints).toBeUndefined();
  });

  it('is built once for a track', async () => {
    expect(await loadWordIndex('katakana')).toBe(await loadWordIndex('katakana'));
  });

  it('does not keep a failed load', async () => {
    let calls = 0;
    const load = cachedPerTrack((track) => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(track);
    });
    await expect(load('hiragana')).rejects.toThrow('offline');
    await expect(load('hiragana')).resolves.toBe('hiragana');
    await load('hiragana');
    expect(calls).toBe(2);
  });
});

describe('shownCount', () => {
  it('gives the number from 20 words on and none below', () => {
    expect(shownCount(0)).toBeNull();
    expect(shownCount(19)).toBeNull();
    expect(shownCount(20)).toBe(20);
    expect(shownCount(220)).toBe(220);
  });
});
