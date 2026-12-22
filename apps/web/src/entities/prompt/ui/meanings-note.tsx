import type { JSX } from 'preact';
import { locale, t } from '@/shared/i18n';
import { shownMeaning } from '../lib/meaning';
import type { SetItem } from '../model/word-set';

/**
 * The line over a list of words that says once which meanings are not in the language of the
 * interface (design decision 242); nothing when all of them are.
 */
export function MeaningsNote({
  words,
}: {
  readonly words: readonly { readonly meaning: string; readonly set: SetItem | null }[];
}): JSX.Element | null {
  const language = locale.value;
  const foreign = words.filter((word) => shownMeaning(word, language).foreign).length;
  if (foreign === 0) return null;
  return (
    <p className="text-ui-caption text-fur-dim">
      {t(foreign === words.length ? 'meaning.allEnglish' : 'meaning.someEnglish')}
    </p>
  );
}
