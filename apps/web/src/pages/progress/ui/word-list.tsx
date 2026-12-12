import './word-list.css';
import type { LogStats } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { Fragment } from 'preact';
import type { JSX } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { t, tPlural } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import { WordTiles } from '@/shared/ui/word-tiles';
import { loadWordIndex } from '@/entities/prompt';
import type { IndexedWord, WordIndex } from '@/entities/prompt';
import { openWordCard } from '@/features/word-card';
import { wordRows } from '../lib/word-rows';
import type { WordRow } from '../lib/word-rows';

export type WordListProps = {
  readonly stats: LogStats;
  readonly track: Track;
  /** The list was asked for: its heading takes the focus once the words are shown. */
  readonly focus: boolean;
  readonly onFocused: () => void;
};

/** The row's name with the numbers it shows, in full. */
function rowName(row: WordRow): string {
  const name =
    row.head === '' ? t('stats.words.rowVowels') : t('stats.words.row', { head: row.head });
  const numbers = [
    row.total === null ? null : tPlural('stats.words.count', row.total),
    row.intro ? t('stats.words.readable', { count: row.readable.length }) : null,
  ].filter((part) => part !== null);
  return numbers.length === 0 ? name : `${name}: ${numbers.join(', ')}`;
}

function Row({
  row,
  open,
  onToggle,
}: {
  readonly row: WordRow;
  readonly open: boolean;
  readonly onToggle: () => void;
}): JSX.Element {
  const bodyId = useId();
  return (
    <div className="border-line border-b" data-testid="word-row" data-row={row.id}>
      <h3>
        <button
          type="button"
          className="nk-wl__btn"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          aria-label={rowName(row)}
          onClick={onToggle}
        >
          <span className="nk-wl__chev" aria-hidden="true" />
          <span
            className={cx(
              'text-fur-dim',
              row.head === '' ? 'text-ui-label' : 'text-mono-small font-mono',
            )}
          >
            {row.head === '' ? t('stats.words.vowels') : row.head}
          </span>
          <span
            lang="ja"
            className={cx(
              'nk-wl__kana font-jp text-jp-body',
              row.intro ? 'text-fur' : 'text-fur-faint',
            )}
          >
            {row.kana.join(' ')}
          </span>
          {/* An empty column is a number not shown. */}
          <span className="nk-wl__nums text-mono-romaji font-mono">
            <span className="text-fur">{row.intro ? row.readable.length : ''}</span>
            <span className="text-fur-dim text-center">
              {row.intro && row.total !== null ? '/' : ''}
            </span>
            <span className="text-fur-dim">{row.total}</span>
          </span>
        </button>
      </h3>
      {/* A folded row renders none of its words. */}
      {open && (
        <div id={bodyId} className="flex flex-col gap-4 pt-2 pb-6">
          {row.readable.length > 0 && <WordTiles words={row.readable} onOpen={openWord} wide />}
          {row.others.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-ui-caption text-fur-dim">{t('stats.words.need')}</p>
              <p className="text-fur-faint flex flex-wrap items-baseline gap-x-6 gap-y-2">
                {/* The space parts the words in a copy of the line; the gap draws it. */}
                {row.others.map((word) => (
                  <Fragment key={word.id}>
                    <span lang="ja" className="font-jp text-jp-body">
                      {word.text}
                    </span>{' '}
                  </Fragment>
                ))}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function openWord(word: IndexedWord): void {
  openWordCard(word);
}

/**
 * The words of the shown track, a row of the table each (design decision 202). The index loads with
 * the list; until then and after a failed load there is no section, and the next visit asks again.
 * The learner's folding lasts as long as the page.
 */
export function WordList({ stats, track, focus, onFocused }: WordListProps): JSX.Element | null {
  const [index, setIndex] = useState<WordIndex | null>(null);
  const [folds, setFolds] = useState<ReadonlyMap<string, boolean>>(new Map());
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    let current = true;
    void loadWordIndex(track).then(
      (found) => {
        if (current) setIndex(found);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [track]);

  const loaded = index?.track === track ? index : null;
  const words = useMemo(() => (loaded === null ? null : wordRows(loaded, stats)), [loaded, stats]);
  const shown = words !== null;
  // The rows that start unfolded are those of the first showing of the track: a row does not fold by
  // itself when a sync brings a kana, under an open card too.
  const starts = useRef(new Map<Track, ReadonlySet<string>>());
  if (words !== null && !starts.current.has(track)) starts.current.set(track, words.open);

  useEffect(() => {
    if (!focus || !shown) return;
    // The words may arrive late: a learner who has moved on keeps the focus.
    if (document.activeElement === document.body) heading.current?.focus();
    onFocused();
  }, [focus, shown, onFocused]);

  if (words === null) return null;
  return (
    <section
      className="flex min-w-0 flex-col gap-4"
      aria-labelledby={titleId}
      data-testid="word-list"
    >
      <h2
        id={titleId}
        ref={heading}
        tabIndex={-1}
        className="text-ui-heading text-fur self-start rounded-xs"
      >
        {t('stats.words.title')}
      </h2>
      {words.every && (
        <p className="text-ui-body text-fur-dim">{t(`stats.words.every.${track}`)}</p>
      )}
      {/* The columns are measured in the digits of the numbers below, the captions set in their own size. */}
      <div className="nk-wl__cols text-mono-romaji text-fur-dim -mb-2 font-mono" aria-hidden="true">
        <span className="text-ui-caption font-ui">{t('stats.words.canRead')}</span>
        <span className="text-ui-caption font-ui text-center">/</span>
        <span className="text-ui-caption font-ui">{t('stats.words.total')}</span>
      </div>
      <div className="border-line border-t">
        {words.rows.map((row) => {
          const open = folds.get(row.id) ?? starts.current.get(track)?.has(row.id) === true;
          return (
            <Row
              key={row.id}
              row={row}
              open={open}
              onToggle={() => {
                setFolds((before) => new Map(before).set(row.id, !open));
              }}
            />
          );
        })}
      </div>
    </section>
  );
}
