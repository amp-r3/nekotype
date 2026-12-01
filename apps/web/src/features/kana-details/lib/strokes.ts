import type { Track } from '@nekotype/shared/types';
import { readStrokeChunk, type StrokeChunk } from '@/shared/ui/strokes';

// The chunks are the content pipeline's, in `entities/prompt/content/`: data without a slice until
// the session's words give `entities/prompt` its second consumer (P9 plan, D20).

/** The stroke chunk of a track, by dynamic import: a chunk of its own. */
export async function loadStrokes(track: Track): Promise<StrokeChunk> {
  const module = await (track === 'hiragana'
    ? import('@/entities/prompt/content/strokes-hiragana.json')
    : import('@/entities/prompt/content/strokes-katakana.json'));
  return readStrokeChunk(module.default);
}
