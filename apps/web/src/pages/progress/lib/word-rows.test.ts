import { describe, expect, it } from 'vitest';
import { foldLog } from '@nekotype/model';
import { intro } from '@nekotype/model/testing';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { chartRows } from '@/entities/learn';
import { loadWordIndex } from '@/entities/prompt';
import { wordRows } from './word-rows';

const index = await loadWordIndex('hiragana');

/** The statistics of a log that introduces the kana one after another. */
function statsOf(chars: string | readonly string[]) {
  const { stats } = foldLog(
    Array.from(chars, (char, n) =>
      intro(`hiragana:${char}` satisfies LearnKanaKey, { at: n * 1000, n: n + 1 }),
    ),
    { stats: true },
  );
  if (stats === null) throw new Error('no statistics');
  return stats;
}

const rowsOf = (chars: string | readonly string[]) => wordRows(index, statsOf(chars));

describe('the rows of the word list', () => {
  it('are the rows of the track that open a word, in track order, with their words', () => {
    const { rows } = rowsOf('');
    const order = chartRows('hiragana').map((row) => `hiragana:${row.id}`);
    expect(rows.map((row) => row.id)).toEqual(order.filter((id) => rows.some((r) => r.id === id)));
    for (const row of rows) {
      expect(row.total, row.id).toBeGreaterThan(0);
      expect(row.readable.length + row.waiting.length + row.others.length, row.id).toBe(row.total);
    }
    expect(rows.flatMap((row) => [...row.readable, ...row.waiting, ...row.others])).toHaveLength(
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

  it('numbers every row with all of its words, below 20 too', () => {
    const { rows } = rowsOf('');
    for (const row of rows) expect(row.total, row.id).toBe(index.byRow.get(row.id)?.length);
    expect(rows.some((row) => row.total < 20)).toBe(true);
    expect(rows.find((row) => row.id === 'hiragana:r')?.total).toBe(220);
  });

  it('sets apart the words whose kana are all introduced and whose rule is not', () => {
    const all = chartRows('hiragana').flatMap((row) => row.kana.filter((char) => char !== null));
    const { rows } = rowsOf(all);
    const waiting = rows.flatMap((row) => row.waiting);
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.every((word) => word.entry.rules.length > 0)).toBe(true);
    // Every kana is introduced, so no word needs more of them.
    expect(rows.flatMap((row) => row.others)).toEqual([]);
    expect(rows.flatMap((row) => row.readable).every((word) => word.entry.rules.length === 0)).toBe(
      true,
    );
    // A word with a rule and a kana not introduced needs more kana first.
    expect(rowsOf('あい').rows.flatMap((row) => row.waiting)).toEqual([]);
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
