import { describe, it, expect } from 'vitest';
import { engineTable, similarPairs } from '@nekotype/engine';
import type { Script } from '@nekotype/engine';
import { sessionEn } from './en';
import { sessionRu } from './ru';

// The romaji of a kana as learning shows it (`displayRomaji` of `entities/learn`, which `shared`
// cannot import): the table's first IME spelling, but `n` for ン.
const romaji = new Map<string, string>();
for (const row of engineTable) {
  for (const entry of row.entries) {
    const spelling = entry.ime[0] ?? '';
    if (entry.hiragana !== undefined) romaji.set(entry.hiragana, spelling);
    romaji.set(entry.katakana, spelling);
  }
}
romaji.set('ん', 'n');
romaji.set('ン', 'n');

const SCRIPT_LETTER: Readonly<Record<Script, string>> = { hiragana: 'h', katakana: 'k' };
const SCRIPTS: readonly Script[] = ['hiragana', 'katakana'];

const expected = SCRIPTS.flatMap((script) =>
  similarPairs[script].map(([a, b]) => ({
    key: `session.pair.${SCRIPT_LETTER[script]}.${romaji.get(a) ?? '?'}.${romaji.get(b) ?? '?'}`,
    a,
    b,
  })),
);

const DICTIONARIES: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  ['en', sessionEn],
  ['ru', sessionRu],
];

describe('the differences of similar pairs (D23)', () => {
  it('has one key per pair of the table, 47 in all', () => {
    expect(expected).toHaveLength(47);
    expect(new Set(expected.map((pair) => pair.key)).size).toBe(47);
  });

  it.each(DICTIONARIES)(
    'gives every pair a line naming both kana, in at most 60 characters: %s',
    (_name, dictionary) => {
      for (const { key, a, b } of expected) {
        const line = dictionary[key];
        expect(line, key).toBeDefined();
        if (line === undefined) continue;
        expect(line, key).toContain(a);
        expect(line, key).toContain(b);
        expect(line.length, key).toBeLessThanOrEqual(60);
        expect(line, key).toBe(line.toLowerCase());
      }
    },
  );

  it.each(DICTIONARIES)('names no pair outside the table: %s', (_name, dictionary) => {
    const keys = new Set(expected.map((pair) => pair.key));
    const pairKeys = Object.keys(dictionary).filter((key) => key.startsWith('session.pair.'));
    expect(pairKeys.filter((key) => !keys.has(key))).toEqual([]);
  });
});
