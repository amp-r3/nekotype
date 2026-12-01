import type { Track } from '@nekotype/shared/types';
import { readStrokeChunk, type StrokeChunk } from '@/shared/ui/strokes';

/** The stroke chunk of a track, by dynamic import: a chunk of its own. */
export async function loadStrokes(track: Track): Promise<StrokeChunk> {
  const module = await (track === 'hiragana'
    ? import('../content/strokes-hiragana.json')
    : import('../content/strokes-katakana.json'));
  return readStrokeChunk(module.default);
}
