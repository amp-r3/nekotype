import type { JSX } from 'preact';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import { MeaningsNote } from '@/entities/prompt';
import type { IndexedWord } from '@/entities/prompt';
import { WordButtons, WORDS_LISTED } from './word-buttons';

/**
 * `new words you can read` (design decision 199): a row across the summary. The words come by
 * track, in the order given; a track is named only when two have words.
 */
export function SummaryWords({
  words,
  tracks,
}: {
  readonly words: readonly IndexedWord[];
  /** The session's track first. */
  readonly tracks: readonly Track[];
}): JSX.Element {
  const groups = tracks
    .map((track) => ({ track, words: words.filter((word) => word.track === track) }))
    .filter((group) => group.words.length > 0);
  return (
    <section data-testid="summary-words" className="col-span-full flex min-w-0 flex-col gap-2">
      <h2 className="text-fur-dim text-ui-caption">{t('summary.words.title')}</h2>
      <MeaningsNote words={groups.flatMap((group) => group.words.slice(0, WORDS_LISTED))} small />
      {groups.map((group) => (
        <div key={group.track} className="flex flex-col gap-2" data-track={group.track}>
          {groups.length > 1 && (
            <h3 className="text-fur-dim text-ui-caption">{t(`learn.track.${group.track}`)}</h3>
          )}
          <WordButtons words={group.words} track={group.track} note={false} />
        </div>
      ))}
    </section>
  );
}
