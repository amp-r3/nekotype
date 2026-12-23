import { t, tParts, tPluralParts } from '@/shared/i18n';
import type { TranslationPart } from '@/shared/i18n';

/**
 * What one word session holds (design decision 235): `8 to review, 3 new`, a part at 0 left out. The
 * strings are in the lazy part `home`.
 */
export function wordsHeld(reviews: number, fresh: number): readonly TranslationPart[] {
  const parts: TranslationPart[] = [];
  if (reviews > 0) parts.push(...tParts('home.learn.reviews', { count: reviews }));
  if (reviews > 0 && fresh > 0) parts.push({ text: ', ', param: false });
  if (fresh > 0) parts.push(...tPluralParts('home.learn.new', fresh));
  return parts;
}

/** The same in the place of the reason (design decision 236): `words: 8 to review, 3 new`. */
export function wordsTitle(reviews: number, fresh: number): string {
  const what = wordsHeld(reviews, fresh).map((part) => part.text);
  return t('home.learn.title', { what: what.join('') });
}
