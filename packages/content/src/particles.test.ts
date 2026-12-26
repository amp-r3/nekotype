import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ReadingHint } from '@nekotype/engine';
import { hintParticles, parseWordParticles } from './particles';

type Word = { id: string; text: string; readingHints?: ReadingHint[] };

const word = (text: string): Word => ({ id: `w:hiragana:${text}`, text });
const row = (text: string, particles: number[]) => ({
  id: `w:hiragana:${text}`,
  particles,
  reason: 'x',
});

describe('hintParticles', () => {
  it('reads は as wa and へ as e where the table says so, by the engine’s token', () => {
    const words = [word('こんにちは'), word('ってことは'), word('いずこへ'), word('おはよう')];
    // っ and て are one token.
    hintParticles(words, [
      row('こんにちは', [4]),
      row('ってことは', [3]),
      row('いずこへ', [3]),
      row('おはよう', []),
    ]);
    expect(words.map((each) => each.readingHints)).toEqual([
      [{ tokenIndex: 4, learner: ['wa'] }],
      [{ tokenIndex: 3, learner: ['wa'] }],
      [{ tokenIndex: 3, learner: ['e'] }],
      undefined,
    ]);
  });

  it('asks nothing of a word that has は or へ first or not at all', () => {
    const words = [word('はい'), word('へや'), word('ねこ')];
    expect(() => {
      hintParticles(words, []);
    }).not.toThrow();
  });

  it('fails on a word with は or へ inside that nobody has read', () => {
    expect(() => {
      hintParticles([word('こんにちは'), word('では')], [row('こんにちは', [4])]);
    }).toThrow(/does not say.*w:hiragana:では$/);
  });

  it('fails on a row without a word, and on one whose token is no particle', () => {
    expect(() => {
      hintParticles([word('ねこ')], [row('では', [1])]);
    }).toThrow(/names no word.*では/);
    expect(() => {
      hintParticles([word('こんにちは')], [row('こんにちは', [3])]);
    }).toThrow('こんにちは has no particle at 3');
  });
});

describe('word-particles.json', () => {
  const file = readFileSync(new URL('../word-particles.json', import.meta.url), 'utf8');

  it('reads each row, and refuses a repeated word and a row without a reason', () => {
    expect(parseWordParticles(file).length).toBeGreaterThan(0);
    const good = row('では', [1]);
    expect(() => parseWordParticles(JSON.stringify([good, good]))).toThrow(/twice/);
    expect(() => parseWordParticles(JSON.stringify([{ ...good, reason: ' ' }]))).toThrow(/match/);
    expect(() => parseWordParticles(JSON.stringify([{ ...good, particles: ['1'] }]))).toThrow(
      /match/,
    );
  });
});
