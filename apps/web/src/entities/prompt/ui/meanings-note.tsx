import type { JSX } from 'preact';
import { locale, t } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import { shownMeaning } from '../lib/meaning';
import type { SetItem } from '../model/word-set';

/**
 * The line over a list of words that says once which meanings are not in the language of the
 * interface (design decision 242); nothing when all of them are.
 */
export function MeaningsNote({
  words,
  small = false,
  className,
}: {
  readonly words: readonly { readonly meaning: string; readonly set: SetItem | null }[];
  /** In the caption's size, under a title of that size. */
  readonly small?: boolean;
  readonly className?: string;
}): JSX.Element | null {
  const language = locale.value;
  const foreign = words.filter((word) => shownMeaning(word, language).foreign).length;
  if (foreign === 0) return null;
  return (
    <p className={cx('text-fur-dim', small ? 'text-ui-caption' : 'text-ui-label', className)}>
      {t(foreign === words.length ? 'meaning.allEnglish' : 'meaning.someEnglish')}
    </p>
  );
}
