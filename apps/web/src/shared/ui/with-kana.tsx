import type { ComponentChildren } from 'preact';

/** A line with its kana in the Japanese face, without its size (design `jp-inline`). */
export function withKana(text: string): ComponentChildren[] {
  return text
    .split(/([ぁ-ヿ]+)/)
    .filter((piece) => piece !== '')
    .map((piece) =>
      /^[ぁ-ヿ]+$/.test(piece) ? (
        <span lang="ja" className="font-jp font-normal">
          {piece}
        </span>
      ) : (
        piece
      ),
    );
}
