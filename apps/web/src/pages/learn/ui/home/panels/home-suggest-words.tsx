import type { JSX } from 'preact';
import { tPluralParts } from '@/shared/i18n';
import { Parts } from '@/shared/ui';
import { shownCount } from '@/entities/prompt';
import { useWordIndex } from '../../use-word-index';

// The end of the katakana suggestion: the words katakana opens (design decision 197). Mounted only
// while the suggestion shows, so only then is the katakana index loaded.
export function HomeSuggestWords(): JSX.Element | null {
  const index = useWordIndex('katakana');
  const count = index === null ? null : shownCount(index.words.length);
  if (count === null) return null;
  return (
    <>
      {' '}
      <Parts
        parts={tPluralParts('home.suggest.words', count)}
        valueClass="text-mono-romaji text-fur font-mono"
      />
    </>
  );
}
