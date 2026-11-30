import type { ComponentChildren, JSX } from 'preact';
import { cx } from '../lib';

// A token's mark: `wrong` (the whole token in miss), `rule` (its first character, the っ or ー of a
// rule error, in miss), `eye` (a rule's mark in an example).
export type KanaWordMark = 'wrong' | 'rule' | 'eye';

export type KanaWordProps = {
  // The kana by reading token; a merged っX is one token.
  readonly tokens: readonly string[];
  readonly marks?: Readonly<Record<number, KanaWordMark>>;
  // Answered: the caret leaves, and the reading and the meaning are shown.
  readonly done?: boolean;
  readonly reading?: string;
  // English, after the answer only.
  readonly meaning?: string | null;
  // A fluency run: one wrapping line.
  readonly run?: boolean;
  // A rule's example: the hint under the word, with the letters the mark gives.
  readonly ghost?: { readonly text: string; readonly marks?: readonly number[] };
  // A rule's line under the example.
  readonly note?: ComponentChildren;
  // The accessible name of the word; by default its kana.
  readonly label?: string;
};

// The size follows the number of characters, and the width through CSS: a resize renders nothing.
function sizeOf(characters: number, run: boolean): string {
  // `jp-cell` sets no tracking: that of `jp-test-sm` goes too.
  if (run) return 'text-jp-test-sm max-sm:text-jp-cell max-sm:tracking-normal';
  if (characters <= 4) return 'text-jp-solo max-sm:text-jp-solo-sm';
  if (characters === 5) return 'text-jp-solo-sm';
  if (characters <= 7) return 'text-jp-solo-sm max-sm:text-jp-test-sm';
  return 'text-jp-test-sm';
}

/**
 * The stage of a word, a fluency run and a rule's example inside `KanaTask` (design decisions 163,
 * 166, 173). Static markup: it renders once per task and once per answer. While a word is typed its
 * caret and buffer stand in token 0, and the task's controller moves them (`setToken`,
 * `setBuffer`). A rule's example has no token caret: the caret stands in its ghost hint.
 */
export function KanaWord({
  tokens,
  marks,
  done = false,
  reading,
  meaning,
  run = false,
  ghost,
  note,
  label,
}: KanaWordProps): JSX.Element {
  const text = tokens.join('');
  const characters = Array.from(text).length;
  const caret = (
    <span data-task-caret className="nk-caret nk-word__caret" aria-hidden="true">
      <span data-task-flash className="nk-caret__reject" />
    </span>
  );
  const typing = !done && ghost === undefined;

  return (
    <span className="nk-word">
      {/* New elements once answered: the classes the controller wrote do not carry over. */}
      <span
        key={done ? 'done' : 'open'}
        className={cx('nk-word__kana font-jp', sizeOf(characters, run), run && 'is-run')}
        lang="ja"
        aria-label={label ?? text}
      >
        {tokens.map((token, i) => {
          const mark = marks?.[i];
          const [first = '', ...rest] = Array.from(token);
          return (
            <span
              key={i}
              data-task-token
              className={cx('nk-word__t', mark === 'wrong' && 'is-wrong')}
              aria-hidden="true"
            >
              {typing && i === 0 && caret}
              {mark === 'rule' || mark === 'eye' ? (
                <>
                  <span className={mark === 'rule' ? 'nk-word__rule' : 'nk-word__mark'}>
                    {first}
                  </span>
                  {rest.join('')}
                </>
              ) : (
                token
              )}
              {typing && i === 0 && (
                <span
                  data-task-buffer
                  className="nk-word__buf text-mono-romaji max-sm:text-mono-small font-mono"
                />
              )}
            </span>
          );
        })}
      </span>
      {ghost !== undefined ? (
        <span className="nk-task__ghost text-mono-counter font-mono" aria-label={ghost.text}>
          {Array.from(ghost.text).map((letter, i) => (
            <span
              key={i}
              data-task-letter
              className={cx(
                'nk-task__letter',
                ghost.marks?.includes(i) === true && 'nk-word__ghost-mark',
              )}
              aria-hidden="true"
            >
              {letter}
            </span>
          ))}
          {caret}
        </span>
      ) : (
        // The line is reserved: nothing moves when the reading comes.
        <span
          className="nk-word__reading text-mono-romaji font-mono"
          aria-hidden={done ? undefined : 'true'}
        >
          {done && reading !== undefined && reading !== '' ? reading : ' '}
        </span>
      )}
      {Boolean(note) && <span className="nk-word__note text-ui-body">{note}</span>}
      {done && typeof meaning === 'string' && meaning !== '' && (
        <span className="nk-word__meaning text-ui-body" lang="en">
          {meaning}
        </span>
      )}
    </span>
  );
}
