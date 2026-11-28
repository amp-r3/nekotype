import type { KanaOrigin } from '@nekotype/engine';
import type { KanjiVgGlyph } from './read';

/** One entry of `kanaOrigins` with the strokes the audit draws. */
export interface AuditEntry {
  hiragana: string;
  katakana: string;
  origin: KanaOrigin;
  /** The kanji as read from KanjiVG, numbers included. */
  kanji: KanjiVgGlyph;
  kept: readonly number[];
  katakanaGlyph: KanjiVgGlyph;
  hiraganaGlyph: KanjiVgGlyph;
}

const COLUMNS = 6;
const CELL_WIDTH = 390;
const CELL_HEIGHT = 200;
const HEADER = 40;
const BOX = 109;
const INK = '#1a1a1a';
const KEPT = '#1a1a1a';
const REST = '#c8c8c8';
const NUMBER = '#c0392b';
const FONT = "'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', 'Meiryo', sans-serif";

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function strokes(glyph: KanjiVgGlyph, color: (index: number) => string): string {
  return glyph.strokes
    .map(
      (d, i) =>
        `<path d="${d}" fill="none" stroke="${color(i)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
}

function box(x: number, y: number, content: string): string {
  return (
    `<g transform="translate(${x} ${y})">` +
    `<rect width="${BOX}" height="${BOX}" fill="none" stroke="#e4e4e4"/>${content}</g>`
  );
}

/** A name outside the BMP (𠂊) is missing from most fonts, so its code point follows it. */
function partLabel(part: KanaOrigin['part']): string {
  if (typeof part !== 'string') return `[${part.join(', ')}]`;
  const code = part.codePointAt(0) ?? 0;
  return code > 0xffff ? `${part} (U+${code.toString(16).toUpperCase()})` : part;
}

function cell(entry: AuditEntry, index: number): string {
  const x = (index % COLUMNS) * CELL_WIDTH + 10;
  const y = Math.floor(index / COLUMNS) * CELL_HEIGHT + HEADER;
  const kept = new Set(entry.kept);
  const numbers = entry.kanji.numbers
    .map(
      ([nx, ny], i) =>
        `<text x="${nx}" y="${ny}" font-size="8" fill="${NUMBER}" font-family="monospace">${i}</text>`,
    )
    .join('');
  const kanji = box(0, 0, strokes(entry.kanji, (i) => (kept.has(i) ? KEPT : REST)) + numbers);
  const katakana = box(
    125,
    0,
    strokes(entry.katakanaGlyph, () => INK),
  );
  const hiragana = box(
    250,
    0,
    strokes(entry.hiraganaGlyph, () => INK),
  );
  const keptCount = entry.kept.length;
  const katakanaCount = entry.katakanaGlyph.strokes.length;
  const sign = keptCount === katakanaCount ? '=' : '≠';
  const counts = `kept ${keptCount} ${sign} ${entry.katakana} ${katakanaCount}`;
  const text = (line: number, content: string, weight = 'normal'): string =>
    `<text x="0" y="${BOX + 22 + line * 22}" font-size="16" font-weight="${weight}" font-family="${FONT}" fill="${INK}">${escapeXml(content)}</text>`;
  return (
    `<g class="cell" data-kana="${entry.hiragana}" transform="translate(${x} ${y})">` +
    kanji +
    katakana +
    hiragana +
    text(0, `${entry.origin.kanji} → ${entry.katakana} ${entry.hiragana}`, 'bold') +
    text(1, `part ${partLabel(entry.origin.part)}`) +
    text(2, counts, sign === '≠' ? 'bold' : 'normal') +
    `</g>`
  );
}

/**
 * `audit-origins.svg` (the P9 plan, D2): one cell per entry of `kanaOrigins` in its order, the kanji
 * with the kept strokes dark and the rest grey, each stroke numbered by its 0-based index, the
 * katakana and the hiragana beside it, the part and the two stroke counts under them.
 */
export function auditOrigins(entries: readonly AuditEntry[]): string {
  const rows = Math.ceil(entries.length / COLUMNS);
  const width = COLUMNS * CELL_WIDTH + 10;
  const height = rows * CELL_HEIGHT + HEADER;
  const title =
    `<text x="10" y="26" font-size="18" font-family="${FONT}" fill="${INK}">` +
    `kanaOrigins: the origin kanji (dark strokes: the part the katakana kept; red: 0-based stroke index), ` +
    `the katakana and the hiragana from KanjiVG. ≠: the kept part and the katakana differ in stroke count.</text>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n` +
    `<rect width="${width}" height="${height}" fill="#ffffff"/>\n` +
    `${title}\n` +
    entries.map((entry, i) => `${cell(entry, i)}\n`).join('') +
    `</svg>\n`
  );
}
