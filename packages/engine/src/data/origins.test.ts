import { describe, expect, it } from 'vitest';
import { basicRows } from './basic';
import { kanaOrigins, originOf } from './origins';

const basicPairs = new Map(
  basicRows.flatMap((row) => row.entries).map((entry) => [entry.hiragana, entry.katakana]),
);

describe('kanaOrigins', () => {
  it('holds basic hiragana that have a katakana pair, in table order', () => {
    const keys = Object.keys(kanaOrigins);
    expect(keys.length).toBe(30);
    for (const kana of keys) expect(basicPairs.get(kana), kana).toBeDefined();
    const order = [...basicPairs.keys()];
    expect(keys).toEqual(order.filter((kana) => kana !== undefined && kana in kanaOrigins));
  });

  it('gives one kanji and a part that is a name or ascending stroke indexes', () => {
    for (const [kana, { kanji, part }] of Object.entries(kanaOrigins)) {
      expect(Array.from(kanji), kana).toHaveLength(1);
      if (typeof part === 'string') {
        expect(part.length, kana).toBeGreaterThan(0);
        continue;
      }
      expect(part.length, kana).toBeGreaterThan(0);
      part.forEach((index, i) => {
        expect(Number.isInteger(index) && index >= 0, kana).toBe(true);
        if (i > 0) expect(index, kana).toBeGreaterThan(part[i - 1] ?? -1);
      });
    }
  });

  it('keeps the parts the plan names', () => {
    expect(kanaOrigins['か']).toEqual({ kanji: '加', part: '力' });
    expect(kanaOrigins['く']?.kanji).toBe('久');
  });
});

describe('originOf', () => {
  it('gives the same kanji for both scripts', () => {
    expect(originOf('か')).toBe('加');
    expect(originOf('カ')).toBe('加');
    expect(originOf('ク')).toBe('久');
  });

  it('is null for a pair from two kanji and for kana outside the basic table', () => {
    expect(originOf('あ')).toBeNull();
    expect(originOf('ア')).toBeNull();
    expect(originOf('が')).toBeNull();
    expect(originOf('x')).toBeNull();
  });
});
