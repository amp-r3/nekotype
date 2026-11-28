import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auditOrigins, type AuditEntry } from './audit';
import { kanjiVgPath } from './build';
import { keptStrokes, originGlyph, roundPath, strokeGlyph } from './glyphs';
import { readKanjiVg, type KanjiVgGlyph } from './read';

const FIXTURES = new URL('../../fixtures/kanjivg/', import.meta.url);

function fixture(character: string): KanjiVgGlyph {
  const file = kanjiVgPath(character).replace('kanji/', '');
  return readKanjiVg(readFileSync(new URL(file, FIXTURES), 'utf8'));
}

describe('readKanjiVg', () => {
  it('reads the strokes in writing order with their numbers', () => {
    const ka = fixture('加');
    expect(ka.strokes).toHaveLength(5);
    expect(ka.strokes[0]).toMatch(/^M15\.4,43\.01c2\.22/);
    expect(ka.numbers[0]).toEqual([9.5, 45.13]);
    expect(ka.numbers[4]).toEqual([72.49, 76.33]);
  });

  it('reads the named groups and their strokes, the root first', () => {
    const ka = fixture('加');
    expect(ka.groups).toEqual([
      { element: '加', strokes: [0, 1, 2, 3, 4] },
      { element: '力', strokes: [0, 1] },
      { element: '口', strokes: [2, 3, 4] },
    ]);
    expect(fixture('久').groups.map((g) => g.element)).toEqual(['久', '𠂊', '丿']);
  });

  it('fails on a stroke without a number', () => {
    const svg = readFileSync(new URL('052a0.svg', FIXTURES), 'utf8').replace(
      /<text[^>]*>5<\/text>/,
      '',
    );
    expect(() => readKanjiVg(svg)).toThrow(/stroke 5 has no number/);
  });
});

describe('roundPath', () => {
  it('rounds every number to one decimal and keeps the commands', () => {
    expect(
      roundPath('M15.4,43.01c2.22,0.87,5.03,0.82,7.65,0.31c8.82-1.69,22.9-4.62,26.59-5.2'),
    ).toBe('M15.4,43c2.2,0.9,5,0.8,7.7,0.3c8.8-1.7,22.9-4.6,26.6-5.2');
    expect(roundPath('M1 2 L-0.04,3.96 z')).toBe('M1,2L0,4z');
  });

  it('fails on what is no path data', () => {
    expect(() => roundPath('M1,2 X3')).toThrow(/unreadable/);
  });
});

describe('glyphs', () => {
  it('writes a stroke glyph with numbers, and small only when true', () => {
    const ya = strokeGlyph(fixture('ゃ'), true);
    expect(ya.small).toBe(true);
    expect(ya.n).toHaveLength(ya.s.length);
    expect(Object.keys(strokeGlyph(fixture('や'), false)).sort()).toEqual(['n', 's']);
    for (const [x, y] of ya.n ?? []) {
      expect(Math.round(x * 10) / 10).toBe(x);
      expect(Math.round(y * 10) / 10).toBe(y);
    }
  });

  it('writes an origin with its kept strokes and no numbers', () => {
    expect(originGlyph(fixture('加'), '加', '力')).toEqual({
      s: fixture('加').strokes.map(roundPath),
      kept: [0, 1],
    });
    expect(originGlyph(fixture('久'), '久', '𠂊').kept).toEqual([0, 1]);
    expect(originGlyph(fixture('久'), '久', [0, 1]).kept).toEqual([0, 1]);
  });

  it('fails on a name that is no group and on an index out of range', () => {
    expect(() => keptStrokes(fixture('加'), '加', '刀')).toThrow(/no group 刀/);
    expect(() => keptStrokes(fixture('久'), '久', [0, 3])).toThrow(/stroke 3 is outside/);
    expect(() => keptStrokes(fixture('久'), '久', [-1])).toThrow(/outside/);
  });
});

describe('auditOrigins', () => {
  const entry = (hiragana: string, katakana: string, kana: KanjiVgGlyph): AuditEntry => ({
    hiragana,
    katakana,
    origin: { kanji: '加', part: '力' },
    kanji: fixture('加'),
    kept: [0, 1],
    katakanaGlyph: kana,
    hiraganaGlyph: kana,
  });

  it('draws one cell per entry, in order', () => {
    const svg = auditOrigins([entry('か', 'カ', fixture('加')), entry('や', 'ヤ', fixture('や'))]);
    expect(svg.match(/<g class="cell"/g)).toHaveLength(2);
    expect(svg.indexOf('data-kana="か"')).toBeLessThan(svg.indexOf('data-kana="や"'));
  });

  it('marks a kept part whose stroke count differs from the katakana', () => {
    // 加 kept 2 against a 5-stroke "katakana", then against the 2-stroke ゃ fixture.
    expect(auditOrigins([entry('か', 'カ', fixture('加'))])).toContain('kept 2 ≠ カ 5');
    const small = fixture('ゃ');
    const same = auditOrigins([
      entry('か', 'カ', { ...small, strokes: small.strokes.slice(0, 2) }),
    ]);
    expect(same).toContain('kept 2 = カ 2');
  });

  it('colours the kept strokes dark and the rest grey', () => {
    const svg = auditOrigins([entry('か', 'カ', fixture('加'))]);
    const kanji = svg.slice(svg.indexOf('<g class="cell"'), svg.indexOf('</g>'));
    expect(kanji.match(/stroke="#1a1a1a"/g)).toHaveLength(2);
    expect(kanji.match(/stroke="#c8c8c8"/g)).toHaveLength(3);
  });
});
