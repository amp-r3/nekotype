import type { LearnKanaKey } from '@nekotype/shared/types';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { StrokeOrder, type StrokeChunk, type StrokeGlyph } from '@/shared/ui/strokes';
import { trackOfKey } from '@/entities/learn';
import { loadStrokes } from '@/entities/prompt';

export type KanaStrokesProps = {
  readonly kanaKey: LearnKanaKey;
  readonly open: boolean;
  /** What stands right of the boxes (decision 186). */
  readonly aside?: ComponentChildren;
  /** The button before `draw`. */
  readonly listen?: ComponentChildren;
};

/** A glyph for each character of a kana (a yōon gives two), or null if the chunk lacks one. */
function glyphsOf(chunk: StrokeChunk, kana: string): readonly StrokeGlyph[] | null {
  const glyphs: StrokeGlyph[] = [];
  for (const character of kana) {
    const glyph = chunk[character];
    if (glyph === undefined) return null;
    glyphs.push(glyph);
  }
  return glyphs;
}

/**
 * The stroke order of the kana of the details: the chunk of its track loads when the dialog opens.
 * Until then, and after a failure, the place is empty; the next opening asks again.
 */
export function KanaStrokes({ kanaKey, open, aside, listen }: KanaStrokesProps): JSX.Element {
  const [glyphs, setGlyphs] = useState<readonly StrokeGlyph[] | null>(null);
  const kana = kanaKey.slice(kanaKey.indexOf(':') + 1);
  const loaded = glyphs !== null;

  useEffect(() => {
    if (!open || loaded) return undefined;
    let current = true;
    void loadStrokes(trackOfKey(kanaKey)).then(
      (chunk) => {
        if (current) setGlyphs(glyphsOf(chunk, kana));
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [open, loaded, kanaKey, kana]);

  return (
    <StrokeOrder
      glyphs={glyphs}
      label={t('details.strokes.label', { kana })}
      drawLabel={t('details.strokes.draw')}
      aside={aside}
      listen={listen}
      pair={kana.length > 1}
    />
  );
}
