import { describe, it, expect } from 'vitest';
import { chartRows } from './rows';
import { headOfRow } from './row-label';

// The table is what a head comes from; `row-label.ts` only repeats it, so it stays in step here.
describe('headOfRow', () => {
  it.each(['hiragana', 'katakana'] as const)('follows the kana table: %s', (track) => {
    for (const row of chartRows(track)) {
      const first = (row.name.split(' ')[0] ?? '').toLowerCase();
      const expected =
        row.id === 'vowels'
          ? ''
          : row.id === 'w_n'
            ? 'w'
            : row.category === 'extended'
              ? first
              : row.id;
      expect(headOfRow(`${track}:${row.id}`)).toBe(expected);
    }
  });
});
