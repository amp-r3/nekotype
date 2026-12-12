const SMALL = 'ゃゅょぁぃぅぇぉャュョァィゥェォ';

/** The kana of a word as the eye counts them: a small kana joins the one before it (きゃ is one). */
export function kanaCount(text: string): number {
  return Array.from(text).filter((char) => !SMALL.includes(char)).length;
}
