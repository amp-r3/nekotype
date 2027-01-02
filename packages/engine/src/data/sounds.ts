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

/** っ is silent and ー has no sound of its own: in the name of a word each has a sign. */
const LENGTHS: ReadonlyMap<string, string> = new Map([
  ['っ', 'q'],
  ['ッ', 'q'],
  ['ー', '-'],
]);

/**
 * The name of the sound of a word: the sounds of its kana, っ as `q` and ー as `-` (ちょっと is
 * `choqto`); null when a character is no kana of the table. Two words can share a name (まま and
 * ママ), so it names a file and never says that a word has one.
 */
export function soundName(text: string): string | null {
  let name = '';
  for (let at = 0; at < text.length;) {
    // A kana of two characters first: きょ is not き and a small ょ.
    const kana =
      soundOf(text.slice(at, at + 2)) === null ? text.charAt(at) : text.slice(at, at + 2);
    const sound = soundOf(kana) ?? LENGTHS.get(kana);
    if (sound === undefined) return null;
    name += sound;
    at += kana.length;
  }
  return name === '' ? null : name;
}

/** One name for the kana that the ear cannot tell apart: a leading `v` is `b`, as ヴ is said ブ. */
export function heardAs(kana: string): string | null {
  return soundOf(kana)?.replace(/^v/, 'b') ?? null;
}
