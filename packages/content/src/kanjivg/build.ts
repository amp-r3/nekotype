import { execFileSync } from 'node:child_process';
import { basicRows, kanaOrigins } from '@nekotype/engine';
import { auditOrigins, type AuditEntry } from './audit';
import { buildStrokeChunks, keptStrokes, type StrokeChunks } from './glyphs';
import { readKanjiVg, type KanjiVgGlyph } from './read';

/** The path of a character's file in the `main` archive: its code point, 5 hex digits. */
export function kanjiVgPath(character: string): string {
  const code = character.codePointAt(0);
  if (code === undefined || Array.from(character).length !== 1) {
    throw new Error(`not one character: ${character}`);
  }
  return `kanji/${code.toString(16).padStart(5, '0')}.svg`;
}

/** Reads characters from the KanjiVG archive with the system `unzip`; a missing file fails the build. */
export function archiveReader(zip: string): (character: string) => KanjiVgGlyph {
  const cache = new Map<string, KanjiVgGlyph>();
  return (character) => {
    const cached = cache.get(character);
    if (cached !== undefined) return cached;
    const path = kanjiVgPath(character);
    let svg: string;
    try {
      svg = execFileSync('unzip', ['-p', zip, path], { encoding: 'utf8' });
    } catch {
      throw new Error(`KanjiVG has no ${path} for ${character}`);
    }
    if (svg === '') throw new Error(`KanjiVG has no ${path} for ${character}`);
    const glyph = readKanjiVg(svg);
    cache.set(character, glyph);
    return glyph;
  };
}

export interface StrokeBuild {
  chunks: StrokeChunks;
  audit: string;
}

export function buildStrokes(read: (character: string) => KanjiVgGlyph): StrokeBuild {
  const chunks = buildStrokeChunks(read);
  const katakanaOf = new Map(
    basicRows.flatMap((row) => row.entries).map((e) => [e.hiragana, e.katakana]),
  );
  const entries: AuditEntry[] = Object.entries(kanaOrigins).map(([hiragana, origin]) => {
    const katakana = katakanaOf.get(hiragana);
    if (katakana === undefined) throw new Error(`kanaOrigins: ${hiragana} has no katakana`);
    const kanji = read(origin.kanji);
    return {
      hiragana,
      katakana,
      origin,
      kanji,
      kept: keptStrokes(kanji, origin.kanji, origin.part),
      katakanaGlyph: read(katakana),
      hiraganaGlyph: read(hiragana),
    };
  });
  return { chunks, audit: auditOrigins(entries) };
}
