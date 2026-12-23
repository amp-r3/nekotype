import type { JSX } from 'preact';
import { tPluralParts } from '@/shared/i18n';
import { Parts } from '@/shared/ui';
import { shownCount } from '@/entities/prompt';
import { useWordIndex, useWordSet } from '../../use-word-index';

// The end of the katakana suggestion: the words katakana opens and how many of them are of the set
// (design decisions 197, 237). Mounted only while the suggestion shows, so only then is the katakana
// index loaded. It waits for the set, so the line changes once; without the set the first number
// stands alone.
export function HomeSuggestWords(): JSX.Element | null {
  const index = useWordIndex('katakana');
  const set = useWordSet();
  const count = index === null ? null : shownCount(index.words.length);
  if (count === null || set === undefined) return null;
  const learn = set?.words.filter((word) => word.entry.track === 'katakana').length;
  return (
    <>
      {' '}
      <Parts
        parts={
          learn === undefined
            ? tPluralParts('home.suggest.words', count)
            : tPluralParts('home.suggest.learn', count, { learn })
        }
        valueClass="text-mono-romaji text-fur font-mono"
      />
    </>
  );
}
