import type { JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import type { LearnView } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import type { StrongerState } from '@/entities/learn';
import { readableWords } from '@/entities/prompt';
import { formatCount } from '../../../lib/format-count';
import { useWordIndex } from '../../use-word-index';
import { WordButtons } from '../../word-buttons';

// The words the learner can read of the selected track, the most recent first (design decision 196):
// a band across the page. It comes after "since the last session", and is left out until the words
// are loaded and while none is readable. With no session yet ("since" is `first`) it shows too: a
// placement test makes words readable without one. Once shown for a track it stays while "since"
// computes again (a sync): a tile may hold the focus, or a card opened from it. The number counts the
// words left to the word session, the tiles leave them out: they would show a meaning before its check
// (design decision 237). With no tile left there is no block.
export function HomeWords({
  view,
  track,
  since,
  held,
}: {
  readonly view: LearnView;
  readonly track: Track;
  readonly since: StrongerState;
  /** The words left to the word session, by text; null until it is known. */
  readonly held: ReadonlySet<string> | null;
}): JSX.Element | null {
  const index = useWordIndex(track);
  const settled = useRef<Track | null>(null);
  if (since.kind !== 'pending') settled.current = track;
  const words = useMemo(
    () => (index === null ? null : readableWords(index, view.stats)),
    [index, view],
  );
  if (settled.current !== track || index === null || words === null || held === null) return null;
  if (words.every((word) => held.has(word.text))) return null;
  return (
    <section
      className="nk-home__words flex min-w-0 flex-col gap-4"
      aria-labelledby="home-words-title"
      data-testid="home-words"
    >
      <h2
        id="home-words-title"
        className="text-ui-heading text-fur flex flex-wrap items-baseline gap-x-3"
      >
        {t('home.words.title')}{' '}
        <span className="text-mono-romaji text-fur-dim font-mono">{formatCount(words.length)}</span>
      </h2>
      <WordButtons
        words={words}
        track={track}
        held={held}
        every={words.length === index.words.length ? t(`home.words.every.${track}`) : null}
      />
    </section>
  );
}
