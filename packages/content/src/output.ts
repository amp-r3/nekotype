import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { StrokeChunks } from './kanjivg/glyphs';
import type { ContentItem } from './types';

/** The gzip limit of one chunk (content.md, "Build checks"). */
export const CHUNK_GZIP_LIMIT = 40 * 1024;

export const WORD_FILES = ['words-hiragana.json', 'words-katakana.json'] as const;

export type WordFile = (typeof WORD_FILES)[number];

/** The stroke chunks of KanjiVG (the P9 plan, D2); `apps/web` loads them lazily. */
export const STROKE_FILES = [
  'strokes-hiragana.json',
  'strokes-katakana.json',
  'origins.json',
] as const;

export type StrokeFile = (typeof STROKE_FILES)[number];

export interface ContentManifest {
  contentVersion: string;
  counts: Record<string, number>;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(entries.map(([key, v]) => [key, sortKeys(v)]));
  }
  return value;
}

/** C11: sorted keys, 2-space indentation, a final newline. */
export function serialize(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

/** C11: first 12 hex digits of sha256 over `<name>\n<bytes>\n` for sources.json, then each chunk by name. */
export function contentVersion(sourcesJson: string, chunks: ReadonlyMap<string, string>): string {
  const hash = createHash('sha256');
  hash.update(`sources.json\n${sourcesJson}\n`);
  for (const name of [...chunks.keys()].sort()) hash.update(`${name}\n${chunks.get(name)}\n`);
  return hash.digest('hex').slice(0, 12);
}

export type WordChunks = Record<ContentItem['script'], ContentItem[]>;

/** The serialised word chunks by name. */
export function serializeWordChunks(words: WordChunks): Map<WordFile, string> {
  return new Map<WordFile, string>([
    ['words-hiragana.json', serialize(words.hiragana)],
    ['words-katakana.json', serialize(words.katakana)],
  ]);
}

/** The serialised stroke chunks by name. */
export function serializeStrokeChunks(chunks: StrokeChunks): Map<StrokeFile, string> {
  return new Map<StrokeFile, string>([
    ['strokes-hiragana.json', serialize(chunks.hiragana)],
    ['strokes-katakana.json', serialize(chunks.katakana)],
    ['origins.json', serialize(chunks.origins)],
  ]);
}

export function strokeCounts(chunks: StrokeChunks): Record<string, number> {
  return {
    'strokes-hiragana': Object.keys(chunks.hiragana).length,
    'strokes-katakana': Object.keys(chunks.katakana).length,
    origins: Object.keys(chunks.origins).length,
  };
}

export function wordCounts(words: WordChunks): Record<string, number> {
  return {
    'words-hiragana': words.hiragana.length,
    'words-katakana': words.katakana.length,
  };
}

export interface ChunkSize {
  raw: number;
  gzip: number;
}

export function chunkSizes(chunks: ReadonlyMap<string, string>): Record<string, ChunkSize> {
  const sizes: Record<string, ChunkSize> = {};
  for (const [name, text] of chunks) {
    sizes[name] = { raw: Buffer.byteLength(text), gzip: gzipSync(text).length };
  }
  return sizes;
}

/** Throws when a chunk exceeds the gzip limit. */
export function checkChunkSizes(sizes: Readonly<Record<string, ChunkSize>>): void {
  for (const [name, { gzip }] of Object.entries(sizes)) {
    if (gzip > CHUNK_GZIP_LIMIT) {
      throw new Error(`Chunk ${name} is ${gzip} bytes gzip, the limit is ${CHUNK_GZIP_LIMIT}`);
    }
  }
}

/** Throws when compile failures exceed 5% of the selected words (content.md, "Build checks"). */
export function checkCompileFailures(failed: number, selected: number): void {
  if (failed > selected * 0.05) {
    throw new Error(`words: compile failures ${failed} exceed 5% of ${selected}`);
  }
}

/** The manifest of the chunks; the build serialises it as `manifest.json`. */
export function buildManifest(
  sourcesJson: string,
  chunks: ReadonlyMap<string, string>,
  counts: Record<string, number>,
): ContentManifest {
  return { contentVersion: contentVersion(sourcesJson, chunks), counts };
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}
