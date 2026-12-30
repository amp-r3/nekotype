import { allKanaRows } from './tables';

const soundByKana: ReadonlyMap<string, string> = new Map(
  allKanaRows.flatMap((row) =>
    row.entries.flatMap(({ hiragana, katakana, sound }): [string, string][] =>
      (hiragana === undefined ? [katakana] : [hiragana, katakana]).map((kana) => [kana, sound]),
    ),
  ),
);

/** The name of the sound of a kana; null for one that has none (a small kana). */
export function soundOf(kana: string): string | null {
  return soundByKana.get(kana) ?? null;
}

/** One name for the kana that the ear cannot tell apart: a leading `v` is `b`, as ヴ is said ブ. */
export function heardAs(kana: string): string | null {
  return soundOf(kana)?.replace(/^v/, 'b') ?? null;
}
