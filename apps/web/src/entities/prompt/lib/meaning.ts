import type { Locale } from '@/shared/i18n';
import type { SetItem } from '../model/word-set';

/** A meaning as a screen shows it (P13 plan, D8; design decision 242). */
export type ShownMeaning = {
  readonly text: string;
  readonly short: string;
  readonly lang: Locale;
  /** Not in the language of the interface: a screen marks it. */
  readonly foreign: boolean;
};

/**
 * A word of the set has its own meaning in the language of the interface, in every place the same;
 * any other word has the dictionary's, in English.
 */
export function shownMeaning(
  word: { readonly meaning: string; readonly short?: string; readonly set: SetItem | null },
  locale: Locale,
): ShownMeaning {
  if (word.set !== null) {
    const text = word.set.meaning[locale];
    return { text, short: text, lang: locale, foreign: false };
  }
  const { meaning, short = meaning } = word;
  return { text: meaning, short, lang: 'en', foreign: locale !== 'en' };
}

/** The word as a tile of a list shows it: its short meaning, never cut when it is of the set. */
export function wordTile<
  W extends { readonly meaning: string; readonly short: string; readonly set: SetItem | null },
>(word: W, locale: Locale): W & { readonly lang: Locale; readonly whole: boolean } {
  const { short, lang } = shownMeaning(word, locale);
  return { ...word, short, lang, whole: word.set !== null };
}
