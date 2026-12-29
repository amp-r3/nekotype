import { kanaOf, kanaOrigins, type KanaOrigin, type Script } from '@nekotype/engine';
import type { KanjiVgGlyph } from './read';

/** The strokes of a glyph as `shared/ui/strokes.tsx` draws them; the P9 plan, D2. */
export interface StrokeGlyph {
  /** The path data of each stroke in writing order, in KanjiVG's 109 × 109 box, one decimal. */
  s: string[];
  /** The stroke chunks only: where each stroke's number stands, one decimal. */
  n?: [x: number, y: number][];
  /** The stroke chunks only, written when true: a small kana, drawn at 70% (decision 174). */
  small?: boolean;
  /** `origins.json` only: the indexes of the strokes of the part the katakana kept. */
  kept?: number[];
}

export type StrokeChunk = Record<string, StrokeGlyph>;

/** The small kana of D2. */
export const SMALL_KANA: ReadonlySet<string> = new Set(
  Array.from('ぁぃぅぇぉゃゅょっゎァィゥェォャュョッヮ'),
);

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gy;
const COMMAND = /[MmLlHhVvCcSsQqTtAaZz]/y;
const SEPARATOR = /[\s,]+/y;

function oneDecimal(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Path data with every number rounded to one decimal; a command letter then its numbers by commas. */
export function roundPath(d: string): string {
  let out = '';
  let index = 0;
  let afterCommand = true;
  while (index < d.length) {
    SEPARATOR.lastIndex = index;
    if (SEPARATOR.test(d)) {
      index = SEPARATOR.lastIndex;
      continue;
    }
    COMMAND.lastIndex = index;
    const command = COMMAND.exec(d);
    if (command !== null) {
      out += command[0];
      index = COMMAND.lastIndex;
      afterCommand = true;
      continue;
    }
    NUMBER.lastIndex = index;
    const number = NUMBER.exec(d);
    if (number === null) throw new Error(`unreadable path data at ${index}: ${d}`);
    const text = String(oneDecimal(Number(number[0])));
    out += afterCommand || text.startsWith('-') ? text : `,${text}`;
    index = NUMBER.lastIndex;
    afterCommand = false;
  }
  return out;
}

/** A glyph of `strokes-<script>.json`. */
export function strokeGlyph(glyph: KanjiVgGlyph, small: boolean): StrokeGlyph {
  const result: StrokeGlyph = {
    s: glyph.strokes.map(roundPath),
    n: glyph.numbers.map(([x, y]) => [oneDecimal(x), oneDecimal(y)]),
  };
  if (small) result.small = true;
  return result;
}

/** The strokes of the part a katakana kept; throws on a name that is no group or an index out of range. */
export function keptStrokes(
  glyph: KanjiVgGlyph,
  kanji: string,
  part: KanaOrigin['part'],
): number[] {
  if (typeof part === 'string') {
    const group = glyph.groups.find((g) => g.element === part);
    if (group === undefined) throw new Error(`${kanji}: no group ${part} in its KanjiVG file`);
    return [...group.strokes];
  }
  for (const index of part) {
    if (!Number.isInteger(index) || index < 0 || index >= glyph.strokes.length) {
      throw new Error(`${kanji}: stroke ${index} is outside its ${glyph.strokes.length} strokes`);
    }
  }
  return [...part];
}

/** A glyph of `origins.json`: the strokes and the kept part, no numbers. */
export function originGlyph(
  glyph: KanjiVgGlyph,
  kanji: string,
  part: KanaOrigin['part'],
): StrokeGlyph {
  return { s: glyph.strokes.map(roundPath), kept: keptStrokes(glyph, kanji, part) };
}

/** Every character of every learnable kana of a track, in table order, once. */
export function charactersOf(script: Script): string[] {
  return [...new Set(kanaOf(script).flatMap((kana) => Array.from(kana)))];
}

export interface StrokeChunks {
  hiragana: StrokeChunk;
  katakana: StrokeChunk;
  origins: StrokeChunk;
}

/** Reads a character's KanjiVG file; throws when the archive has none. */
export type ReadGlyph = (character: string) => KanjiVgGlyph;

export function buildStrokeChunks(read: ReadGlyph): StrokeChunks {
  const chunk = (script: Script): StrokeChunk =>
    Object.fromEntries(
      charactersOf(script).map((c) => [c, strokeGlyph(read(c), SMALL_KANA.has(c))]),
    );
  const origins: StrokeChunk = {};
  for (const { kanji, part } of Object.values(kanaOrigins)) {
    origins[kanji] = originGlyph(read(kanji), kanji, part);
  }
  return { hiragana: chunk('hiragana'), katakana: chunk('katakana'), origins };
}
