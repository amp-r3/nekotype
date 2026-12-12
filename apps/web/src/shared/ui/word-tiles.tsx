import type { JSX } from 'preact';
import { cx } from '../lib';
import { focusThen } from './opener';

export type WordTile = {
  readonly id: string;
  readonly text: string;
  /** The short meaning, English in every language of the interface. */
  readonly short: string;
};

export type WordTilesProps<W extends WordTile> = {
  readonly words: readonly W[];
  /** Opens the card of a word. */
  readonly onOpen: (word: W) => void;
};

/** A word of more characters takes two tiles: a word is never broken, and a small kana is as wide as a full one. */
const WIDE_FROM = 6;

/**
 * Words in a list (design decision 192): tiles of the word over its short meaning, each a button to
 * its card, in equal columns from 120px. The list is as much wider than its place as the tiles'
 * padding, so the words stand on the edge of the text.
 */
export function WordTiles<W extends WordTile>({ words, onOpen }: WordTilesProps<W>): JSX.Element {
  return (
    <ul className="-mx-3 grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-2 gap-y-1">
      {words.map((word) => (
        <li
          key={word.id}
          className={cx('flex min-w-0', Array.from(word.text).length >= WIDE_FROM && 'col-span-2')}
        >
          <button
            type="button"
            className="hover:bg-bg-hover flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 rounded-xs px-3 py-2 text-left transition-colors"
            aria-haspopup="dialog"
            data-testid="word-tile"
            data-word={word.text}
            onClick={focusThen(() => {
              onOpen(word);
            })}
          >
            <span lang="ja" className="font-jp text-jp-cell text-fur whitespace-nowrap">
              {word.text}
            </span>{' '}
            <span
              lang="en"
              className="text-ui-caption text-fur-dim line-clamp-2 min-w-0 wrap-anywhere"
            >
              {word.short}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
