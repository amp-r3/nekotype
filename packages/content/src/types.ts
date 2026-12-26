import type { ReadingHint } from '@nekotype/engine';

/** A word of the generated chunks (docs/spec/content.md, "Output"). */
export interface ContentItem {
  /** `w:<script>:<reading>` */
  id: string;
  text: string;
  script: 'hiragana' | 'katakana';
  meaning: { en: string };
  /** Written when it differs from `meaning`: the gloss a list shows. */
  short?: { en: string };
  /** The particles は and へ, read `wa` and `e`; not written when the text has none. */
  readingHints?: ReadingHint[];
}

export interface SelectionReport {
  /** Distinct readings the rule selects, before the learnable filter and the exclusion list. */
  readings: { hiragana: number; katakana: number };
  /** Items that passed the selection filters (before the compile check). */
  selected: number;
  excluded: Record<string, number>;
  compileFailed: { id: string; text: string }[];
}
