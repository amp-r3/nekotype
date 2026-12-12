import type { JSX } from 'preact';
import type { Track } from '@nekotype/shared/types';
import { locale, t } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { WordTiles } from '@/shared/ui/word-tiles';
import { navigate } from '@/shared/lib';
import { requestWordList } from '@/entities/learn';
import type { IndexedWord } from '@/entities/prompt';
import { openWordCard } from '@/features/word-card';

/** The most words a list of the home or the summary shows; the rest are on "Progress". */
export const WORDS_LISTED = 12;

/** A number of words, grouped as the language writes it: `1,067`, `1 067`. */
export const formatCount = (count: number): string =>
  new Intl.NumberFormat(locale.value).format(count);

export type WordButtonsProps = {
  /** The words in the order they are listed: the first `WORDS_LISTED` show. */
  readonly words: readonly IndexedWord[];
  /** The track whose list "Progress" is asked for. */
  readonly track: Track;
  /** A line in the place of `and N more`: every word of the track can be read. */
  readonly every?: string | null;
};

function openWord(word: IndexedWord): void {
  openWordCard(word);
}

/** Words as tiles that open their cards, then `and N more` to the list of "Progress" (P12 plan, D6). */
export function WordButtons({ words, track, every = null }: WordButtonsProps): JSX.Element {
  const more = words.length - WORDS_LISTED;
  return (
    <div className="flex flex-col items-start gap-3">
      {/* The tiles reach past the column by their own padding: the list takes the whole width. */}
      <div className="self-stretch">
        <WordTiles words={words.slice(0, WORDS_LISTED)} onOpen={openWord} wide />
      </div>
      {every !== null ? (
        <p className="text-ui-body text-fur-dim">{every}</p>
      ) : (
        more > 0 && (
          <Button
            variant="text"
            size="sm"
            onClick={() => {
              requestWordList(track);
              navigate('/progress');
            }}
          >
            {t('home.words.more', { count: formatCount(more) })}
          </Button>
        )
      )}
    </div>
  );
}
