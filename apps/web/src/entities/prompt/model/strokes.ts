import type { Track } from '@nekotype/shared/types';
import { readStrokeChunk, type StrokeChunk } from '@/shared/ui/strokes';

/** The stroke chunk of a track, by dynamic import: a chunk of its own. */
export async function loadStrokes(track: Track): Promise<StrokeChunk> {
  const module = await (track === 'hiragana'
    ? import('../content/strokes-hiragana.json')
    : import('../content/strokes-katakana.json'));
  return readStrokeChunk(module.default);
}

/** The origin kanji of the kana a transfer introduces, keyed by kanji: a chunk of its own. */
export async function loadOrigins(): Promise<StrokeChunk> {
  const module = await import('../content/origins.json');
  return readStrokeChunk(module.default);
}
