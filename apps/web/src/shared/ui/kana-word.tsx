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
  // After the answer only.
  readonly meaning?: string | null;
  // The language the meaning is in: English unless the word has its own in the interface's.
  readonly meaningLang?: string;
  // `англ.`, after a meaning that is not in the interface's language.
  readonly meaningMark?: string | null;
  // The line stands in for the meaning: `the meaning comes later` (decision 227).
  readonly meaningDim?: boolean;
  // After the answer: lines under the meaning, such as how a particle is read (decision 252).
  readonly lines?: readonly ComponentChildren[];
  // A fluency run: one wrapping line.
  readonly run?: boolean;
  // A row of the placement test (decision 183): a run whose kana are large from 640px and keep
  // their colour once typed.
  readonly place?: boolean;
  // A rule's example: the hint under the word, with the letters the mark gives.
  readonly ghost?: { readonly text: string; readonly marks?: readonly number[] };
  // A rule's line under the example.
  readonly note?: ComponentChildren;
  // The accessible name of the word; by default its kana.
  readonly label?: string;
};

// The size follows the number of characters, and the width through CSS: a resize renders nothing.
function sizeOf(characters: number, run: boolean, place: boolean): string {
  // `jp-cell` sets no tracking: that of the larger sizes goes too.
  const cell = 'max-sm:text-jp-cell max-sm:tracking-normal';
  // A test row: smaller from 7 characters and from 9, so the longest row (ext_ti) stays one line.
  if (place) {
    if (characters <= 6) return `text-jp-solo ${cell}`;
    if (characters <= 8) return `text-jp-solo-sm ${cell}`;
    return `text-jp-test-sm ${cell}`;
  }
  if (run) return `text-jp-test-sm ${cell}`;
  if (characters <= 4) return 'text-jp-solo max-sm:text-jp-solo-sm';
  if (characters === 5) return 'text-jp-solo-sm';
  if (characters <= 7) return 'text-jp-solo-sm max-sm:text-jp-test-sm';
  return 'text-jp-test-sm';
}

const CARET = (
  <span data-task-caret className="nk-caret nk-word__caret" aria-hidden="true">
    <span data-task-flash className="nk-caret__reject" />
  </span>
);

/**
 * One token of a word or of a sentence, with its mark. `typing` is token 0 of a line being typed: the
 * caret and the buffer stand in it, and the task's controller moves them.
 */
export function WordToken({
  text,
  mark,
  typing = false,
}: {
  readonly text: string;
  readonly mark?: KanaWordMark | undefined;
  readonly typing?: boolean;
}): JSX.Element {
  const [first = '', ...rest] = Array.from(text);
  return (
    <span
      data-task-token
      className={cx('nk-word__t', mark === 'wrong' && 'is-wrong')}
      aria-hidden="true"
    >
      {typing && CARET}
      {mark === 'rule' || mark === 'eye' ? (
        <>
          <span className={mark === 'rule' ? 'nk-word__rule' : 'nk-word__mark'}>{first}</span>
          {rest.join('')}
        </>
      ) : (
        text
      )}
      {typing && (
        <span
          data-task-buffer
          className="nk-word__buf text-mono-romaji max-sm:text-mono-small font-mono"
        >
          <span data-task-typed />
          <span data-task-missed className="nk-task__miss" />
        </span>
      )}
    </span>
  );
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
  meaningLang = 'en',
  meaningMark = null,
  meaningDim = false,
  lines = [],
  run = false,
  place = false,
  ghost,
  note,
  label,
}: KanaWordProps): JSX.Element {
  const text = tokens.join('');
  const characters = Array.from(text).length;
  const marked = Object.values(marks ?? {}).some((mark) => mark !== 'eye');
  const typing = !done && ghost === undefined;

  return (
    <span className="nk-word">
      {/* New elements once answered: the classes the controller wrote do not carry over. */}
      <span
        key={done ? 'done' : 'open'}
        className={cx(
          'nk-word__kana font-jp',
          sizeOf(characters, run, place),
          (run || place) && 'is-run',
          place && 'is-place',
          // `jp-solo-sm` below 640px: a word session gives it a line of its own there.
          characters <= 5 && 'is-short',
          marked && 'is-marked',
        )}
        lang="ja"
        aria-label={label ?? (place ? tokens.join(' ') : text)}
      >
        {tokens.map((token, i) => (
          <WordToken key={i} text={token} mark={marks?.[i]} typing={typing && i === 0} />
        ))}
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
          {CARET}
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
        <span
          className={cx('nk-word__meaning text-ui-body', meaningDim && 'is-dim')}
          lang={meaningLang}
        >
          {meaning}
          {meaningMark !== null && (
            <>
              {' '}
              <span lang="ru" className="nk-word__eng text-ui-caption">
                {meaningMark}
              </span>
            </>
          )}
        </span>
      )}
      {done &&
        lines.map((line, i) => (
          <span key={`line ${String(i)}`} className="nk-word__line text-ui-body">
            {line}
          </span>
        ))}
    </span>
  );
}
