import type { JSX } from 'preact';
import type { Track } from '@nekotype/shared/types';
import { locale, t } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { WordTiles } from '@/shared/ui/word-tiles';
import { navigate } from '@/shared/lib';
import { requestWordList } from '@/entities/learn';
import { MeaningsNote, wordTile } from '@/entities/prompt';
import type { IndexedWord } from '@/entities/prompt';
import { openWordCard } from '@/features/word-card';
import { formatCount } from '../lib/format-count';

/** The most words a list of the home or the summary shows; the rest are on "Progress". */
export const WORDS_LISTED = 12;

export type WordButtonsProps = {
  /** The words in the order they are listed: the first `WORDS_LISTED` show. */
  readonly words: readonly IndexedWord[];
  /** The track whose list "Progress" is asked for. */
  readonly track: Track;
  /** A line in the place of `and N more`: every word of the track can be read. */
  readonly every?: string | null;
  /** False when the caller says over several lists which meanings are in English. */
  readonly note?: boolean;
  /** Words counted and not listed: their meaning would answer a check to come (P13 plan, D14). */
  readonly held?: ReadonlySet<string>;
};

function openWord(word: IndexedWord): void {
  openWordCard(word);
}

/** Words as tiles that open their cards, then `and N more` to the list of "Progress" (P12 plan, D6). */
export function WordButtons({
  words,
  track,
  every = null,
  note = true,
  held,
}: WordButtonsProps): JSX.Element {
  const listed = words.filter((word) => held?.has(word.text) !== true).slice(0, WORDS_LISTED);
  const more = words.length - listed.length;
  const language = locale.value;
  return (
    <div className="flex flex-col items-start gap-3">
      {/* 4px under the section's heading, 16px over the tiles, whatever the gaps around it. */}
      {note && <MeaningsNote words={listed} className="-mt-3 mb-1" />}
      {/* The tiles reach past the column by their own padding: the list takes the whole width. */}
      <div className="self-stretch">
        <WordTiles
          words={listed.map((word) => wordTile(word, language))}
          onOpen={openWord}
          column="page"
        />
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
