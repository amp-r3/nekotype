import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';
import { cx } from '../lib';
import { focusThen } from './opener';

export type WordTile = {
  readonly id: string;
  readonly text: string;
  /** The short meaning. */
  readonly short: string;
  /** The language of `short`. */
  readonly lang: string;
  /** A meaning that is never cut: up to four lines instead of two. */
  readonly whole?: boolean;
  /** A line under the meaning: what is known of the word. */
  readonly note?: ComponentChildren;
};

const COLUMNS = {
  narrow: 'grid-cols-[repeat(auto-fill,minmax(120px,1fr))]',
  page: 'grid-cols-[repeat(auto-fill,minmax(128px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(136px,1fr))]',
  wide: 'grid-cols-[repeat(auto-fill,minmax(152px,1fr))]',
} as const;

export type WordTilesProps<W extends WordTile> = {
  readonly words: readonly W[];
  /** Opens the card of a word. */
  readonly onOpen: (word: W) => void;
  /** The narrowest column: `narrow` 120px, `page` 136px (128px below 640px), `wide` 152px. */
  readonly column?: keyof typeof COLUMNS;
  /**
   * The ids of the words to mark with a `miss` bar, and what the bar means, as a tooltip (design
   * decision 201). The styles of both (`nk-tile-miss`) are the session's, whose end marks words.
   */
  readonly missed?: { readonly ids: ReadonlySet<string>; readonly label: string };
};

/** A word of more characters takes two tiles: a word is never broken, and a small kana is as wide as a full one. */
const WIDE_FROM = 6;

export const isWideWord = (text: string): boolean => Array.from(text).length >= WIDE_FROM;

/**
 * Words in a list (design decision 192): tiles of the word over its short meaning, each a button to
 * its card, in equal columns (`column`). The list is as much wider than its place as the tiles'
 * padding, so the words stand on the edge of the text.
 */
export function WordTiles<W extends WordTile>({
  words,
  onOpen,
  column = 'narrow',
  missed,
}: WordTilesProps<W>): JSX.Element {
  const tip = useId();
  return (
    <ul className={cx('-mx-3 grid grid-flow-row-dense gap-x-2 gap-y-1', COLUMNS[column])}>
      {words.map((word, i) => {
        const miss = missed?.ids.has(word.id) === true ? missed.label : null;
        return (
          <li
            key={word.id}
            className={cx(
              'flex min-w-0',
              miss !== null && 'nk-tile-miss',
              isWideWord(word.text) && 'col-span-2',
            )}
          >
            <button
              type="button"
              className="hover:bg-bg-hover flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 rounded-xs px-3 py-2 text-left transition-colors"
              aria-haspopup="dialog"
              data-testid="word-tile"
              data-word={word.text}
              aria-describedby={miss === null ? undefined : `${tip}-${String(i)}`}
              onClick={focusThen(() => {
                onOpen(word);
              })}
            >
              <span lang="ja" className="font-jp text-jp-cell text-fur whitespace-nowrap">
                {word.text}
              </span>{' '}
              <span
                lang={word.lang}
                className={cx(
                  'text-ui-caption text-fur-dim min-w-0 wrap-anywhere',
                  word.whole === true ? 'line-clamp-4' : 'line-clamp-2',
                )}
              >
                {word.short}
              </span>
              {word.note !== undefined && (
                <>
                  {' '}
                  <span className="text-ui-caption text-fur">{word.note}</span>
                </>
              )}
            </button>
            {miss !== null && (
              <span
                role="tooltip"
                id={`${tip}-${String(i)}`}
                className="nk-tile-miss__tip text-ui-caption"
              >
                {miss}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
