import { createEngine, engineTable } from '@nekotype/engine';
import type { ReadingHint } from '@nekotype/engine';
import { isObject } from '@nekotype/shared/runtime';

/** How は and へ are read as particles (docs/spec/engine.md, "Accepted input"). */
export const PARTICLE_READINGS: Readonly<Record<string, string>> = { は: 'wa', へ: 'e' };

/**
 * は or へ after the first kana of a word. It may be the particle (こんにちは) or not (おはよう), and
 * the dictionary does not say which.
 */
const INSIDE = /.[はへ]/u;

/** An entry of `word-particles.json`: how は and へ inside a word are read, reviewed by hand. */
export interface WordParticles {
  id: string;
  /** The engine's token of each particle, from 0 (a merged っX is one); empty: `ha` and `he`. */
  particles: number[];
  reason: string;
}

const engine = createEngine(engineTable);

function isWordParticles(value: unknown): value is WordParticles {
  if (!isObject(value)) return false;
  const { id, particles, reason } = value;
  return (
    typeof id === 'string' &&
    Array.isArray(particles) &&
    particles.every((index) => Number.isInteger(index)) &&
    typeof reason === 'string' &&
    reason.trim() !== ''
  );
}

export function parseWordParticles(text: string): WordParticles[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || !data.every(isWordParticles)) {
    throw new Error('word-particles.json does not match [{ id, particles, reason }]');
  }
  const ids = new Set(data.map(({ id }) => id));
  if (ids.size < data.length) throw new Error('word-particles.json lists a word twice');
  return data;
}

/** The hints of a word whose tokens at `particles` are particles; throws on any other kana. */
function particleHints(text: string, particles: readonly number[]): ReadingHint[] {
  const { tokens } = engine.compile([{ key: text, text }], 'learner');
  return particles.map((tokenIndex) => {
    const reading = PARTICLE_READINGS[tokens[tokenIndex]?.glyph ?? ''];
    if (reading === undefined) throw new Error(`${text} has no particle at ${tokenIndex}`);
    return { tokenIndex, learner: [reading] };
  });
}

/**
 * Sets the hints of the words with a particle. The table must name every word with は or へ inside,
 * and no other: a word nobody has read would teach `konnichiha` and reject `konnichiwa`.
 */
export function hintParticles(
  words: readonly { id: string; text: string; readingHints?: ReadingHint[] }[],
  table: readonly WordParticles[],
): void {
  const reviewed = new Map(table.map(({ id, particles }) => [id, particles]));
  const open: string[] = [];
  for (const word of words) {
    if (!INSIDE.test(word.text)) continue;
    const particles = reviewed.get(word.id);
    if (particles === undefined) open.push(word.id);
    else if (particles.length > 0) word.readingHints = particleHints(word.text, particles);
    reviewed.delete(word.id);
  }
  if (open.length > 0) {
    throw new Error(`word-particles.json does not say how は or へ is read: ${open.join(', ')}`);
  }
  if (reviewed.size > 0) {
    throw new Error(
      `word-particles.json names no word with は or へ inside: ${[...reviewed.keys()].join(', ')}`,
    );
  }
}
