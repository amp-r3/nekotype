import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { kanaOrigins } from '@nekotype/engine';
import { isObject } from '@nekotype/shared/runtime';
import { describe, expect, it } from 'vitest';
import { CHUNK_GZIP_LIMIT, STROKE_FILES } from '../output';
import { SMALL_KANA, charactersOf } from './glyphs';

// The committed stroke chunks (the P9 plan, D2): the build is run by hand, so these tests read
// what it wrote.
const OUT = new URL('../../../../apps/web/src/entities/prompt/content/', import.meta.url);
const AUDIT = new URL('../../audit-origins.svg', import.meta.url);

function text(name: string): string {
  return readFileSync(new URL(name, OUT), 'utf8');
}

function chunk(name: string): Record<string, unknown> {
  const data: unknown = JSON.parse(text(name));
  if (!isObject(data)) throw new Error(`${name} is not an object`);
  return data;
}

const isNumberPair = (value: unknown): boolean =>
  Array.isArray(value) && value.length === 2 && value.every((v) => typeof v === 'number');

describe('stroke chunks', () => {
  it('have a glyph for every character of every learnable kana, and nothing else', () => {
    expect(Object.keys(chunk('strokes-hiragana.json')).sort()).toEqual(
      charactersOf('hiragana').sort(),
    );
    expect(Object.keys(chunk('strokes-katakana.json')).sort()).toEqual(
      charactersOf('katakana').sort(),
    );
  });

  it('have the reference shape: s and n of one length, small only when true', () => {
    for (const name of ['strokes-hiragana.json', 'strokes-katakana.json']) {
      for (const [character, glyph] of Object.entries(chunk(name))) {
        if (!isObject(glyph)) throw new Error(character);
        const { s, n, small } = glyph;
        expect(
          Object.keys(glyph).every((k) => ['s', 'n', 'small'].includes(k)),
          character,
        ).toBe(true);
        expect(Array.isArray(s) && s.length > 0 && s.every((d) => typeof d === 'string')).toBe(
          true,
        );
        expect(Array.isArray(n) && Array.isArray(s) && n.length === s.length, character).toBe(true);
        expect(Array.isArray(n) && n.every(isNumberPair), character).toBe(true);
        expect(small, character).toBe(SMALL_KANA.has(character) ? true : undefined);
      }
    }
  });

  it('mark ゃ and ャ small, not や', () => {
    expect(chunk('strokes-hiragana.json')['ゃ']).toMatchObject({ small: true });
    expect(chunk('strokes-katakana.json')['ャ']).toMatchObject({ small: true });
    expect(chunk('strokes-hiragana.json')['や']).not.toHaveProperty('small');
  });

  it('write one decimal at most', () => {
    for (const name of STROKE_FILES) expect(text(name)).not.toMatch(/\d\.\d\d/);
  });

  it('are each at most 40 KB gzip', () => {
    for (const name of STROKE_FILES) {
      expect(gzipSync(text(name)).length, name).toBeLessThanOrEqual(CHUNK_GZIP_LIMIT);
    }
  });
});

describe('origins.json', () => {
  it('holds the kanji of every entry of kanaOrigins, with kept strokes and no numbers', () => {
    const origins = chunk('origins.json');
    expect(Object.keys(origins).sort()).toEqual(
      Object.values(kanaOrigins)
        .map((o) => o.kanji)
        .sort(),
    );
    for (const [kanji, glyph] of Object.entries(origins)) {
      if (!isObject(glyph)) throw new Error(kanji);
      expect(Object.keys(glyph).sort(), kanji).toEqual(['kept', 's']);
      const { s, kept } = glyph;
      expect(Array.isArray(s) && Array.isArray(kept) && kept.length > 0, kanji).toBe(true);
      if (Array.isArray(s) && Array.isArray(kept)) {
        for (const i of kept) expect(typeof i === 'number' && i >= 0 && i < s.length).toBe(true);
      }
    }
  });

  it('keeps the parts the plan names: 力 of 加, the first two strokes of 久', () => {
    expect(chunk('origins.json')['加']).toMatchObject({ kept: [0, 1] });
    expect(chunk('origins.json')['久']).toMatchObject({ kept: [0, 1] });
  });
});

describe('audit-origins.svg', () => {
  it('has one cell per entry of kanaOrigins, in its order', () => {
    const svg = readFileSync(AUDIT, 'utf8');
    const cells = [...svg.matchAll(/<g class="cell" data-kana="([^"]+)"/g)].map((m) => m[1]);
    expect(cells).toEqual(Object.keys(kanaOrigins));
  });
});
