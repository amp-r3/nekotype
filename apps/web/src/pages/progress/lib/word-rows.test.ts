import { describe, expect, it } from 'vitest';
import { foldLog } from '@nekotype/model';
import { intro } from '@nekotype/model/testing';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { chartRows } from '@/entities/learn';
import { loadWordIndex } from '@/entities/prompt';
import { wordRows } from './word-rows';

const index = await loadWordIndex('hiragana');

/** The statistics of a log that introduces the kana one after another. */
function statsOf(chars: string) {
  const { stats } = foldLog(
    Array.from(chars, (char, n) =>
      intro(`hiragana:${char}` satisfies LearnKanaKey, { at: n * 1000, n: n + 1 }),
    ),
    { stats: true },
  );
  if (stats === null) throw new Error('no statistics');
  return stats;
}

const rowsOf = (chars: string) => wordRows(index, statsOf(chars));

describe('the rows of the word list', () => {
  it('are the rows of the track that open a word, in track order, with their words', () => {
    const { rows } = rowsOf('');
    const order = chartRows('hiragana').map((row) => `hiragana:${row.id}`);
    expect(rows.map((row) => row.id)).toEqual(order.filter((id) => rows.some((r) => r.id === id)));
    for (const row of rows) {
      expect(row.readable.length + row.others.length, row.id).toBeGreaterThan(0);
    }
    expect(rows.flatMap((row) => [...row.readable, ...row.others])).toHaveLength(
      index.words.length,
    );
    const k = rows.find((row) => row.id === 'hiragana:k');
    expect(k?.head).toBe('k');
    expect(k?.kana.join('')).toBe('かきくけこ');
  });

  it('leaves out a row with no word', () => {
    const vowels = index.byRow.get('hiragana:vowels') ?? [];
    const only = { ...index, byRow: new Map([['hiragana:vowels', vowels] as const]) };
    expect(wordRows(only, statsOf('')).rows.map((row) => row.id)).toEqual(['hiragana:vowels']);
  });

  it('unfolds the last 2 rows in track order with a kana introduced', () => {
    expect([...rowsOf('').open]).toEqual([]);
    expect([...rowsOf('あ').open]).toEqual(['hiragana:vowels']);
    // The order of introduction does not count: the k and s rows are later in the table.
    expect([...rowsOf('さかあ').open]).toEqual(['hiragana:k', 'hiragana:s']);
  });

  it('tells the readable words from the others, also below 20 of them', () => {
    const vowels = rowsOf('いえ').rows.find((row) => row.id === 'hiragana:vowels');
    expect(vowels?.intro).toBe(true);
    expect(vowels?.readable.map((word) => word.text)).toContain('いいえ');
    expect(vowels?.readable.every((word) => /^[いえ]+$/.test(word.text))).toBe(true);
    expect(vowels?.others.length).toBeGreaterThan(0);
  });

  it('numbers the words of a row from 20 on', () => {
    const { rows } = rowsOf('');
    for (const row of rows) {
      const words = row.readable.length + row.others.length;
      expect(row.total, row.id).toBe(words >= 20 ? words : null);
    }
    expect(rows.some((row) => row.total === null)).toBe(true);
    expect(rows.find((row) => row.id === 'hiragana:r')?.total).toBe(220);
  });

  it('knows when every word of the track can be read', () => {
    expect(rowsOf('いえ').every).toBe(false);
    const all = chartRows('hiragana').flatMap((row) => row.kana.filter((char) => char !== null));
    const keys = [
      ...all.map((char) => `hiragana:${char}` as const),
      'rule:sokuon' as const,
      'rule:choon' as const,
    ];
    const { stats } = foldLog(
      keys.map((key, n) => intro(key, { at: n * 1000, n: n + 1 })),
      { stats: true },
    );
    if (stats === null) throw new Error('no statistics');
    expect(wordRows(index, stats).every).toBe(true);
  });
});
