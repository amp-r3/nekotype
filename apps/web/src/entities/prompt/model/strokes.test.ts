import { describe, expect, it } from 'vitest';
import { kanaOf, originOf } from '@nekotype/engine';
import { loadOrigins, loadStrokes } from './strokes';

describe('loadStrokes', () => {
  it('has a numbered glyph for every character of every kana of its track', async () => {
    for (const track of ['hiragana', 'katakana'] as const) {
      const chunk = await loadStrokes(track);
      for (const character of new Set(kanaOf(track).flatMap((kana) => Array.from(kana)))) {
        const glyph = chunk[character];
        expect(glyph?.s.length, character).toBeGreaterThan(0);
        expect(glyph?.n?.length, character).toBe(glyph?.s.length);
      }
    }
  });

  it('marks the small kana of a yōon', async () => {
    const chunk = await loadStrokes('hiragana');
    expect(chunk['ゃ']?.small).toBe(true);
    expect(chunk['や']?.small).toBeUndefined();
  });
});

describe('loadOrigins', () => {
  it('draws the kanji of every kana that has an origin, with the strokes the katakana kept', async () => {
    const chunk = await loadOrigins();
    const kanji = new Set(
      kanaOf('hiragana')
        .map((kana) => originOf(kana))
        .filter((each) => each !== null),
    );
    expect(kanji.size).toBeGreaterThan(0);
    for (const each of kanji) {
      const glyph = chunk[each];
      expect(glyph?.s.length, each).toBeGreaterThan(0);
      expect(glyph?.kept?.length, each).toBeGreaterThan(0);
    }
  });
});
