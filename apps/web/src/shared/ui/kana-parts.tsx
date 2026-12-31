import type { ComponentChildren, JSX } from 'preact';
import { cx } from '../lib';
import { ListenAgain } from './listen-again';
import type { ListenAgainProps } from './listen-again';

export type KanaPartsItem =
  // `dim`: a part; `q`: a part to read (the default); `new`: the kana being introduced.
  | { readonly kana: string; readonly tone?: 'dim' | 'q' | 'new' }
  | { readonly op: '+' | '→' }
  // The origin kanji of a transfer, with its line under it.
  | { readonly node: ComponentChildren };

export type KanaPartsProps = {
  readonly items: readonly KanaPartsItem[];
  // A build being typed: the caret before the first kana, the buffer under it.
  readonly typing?: boolean;
  // An introduction: the hint typed once.
  readonly ghost?: string;
  // Beside that hint: the sound of the new kana.
  readonly listen?: ListenAgainProps | undefined;
  // A build once answered.
  readonly reading?: string;
};

/**
 * A row of kana and signs inside `KanaTask`: the stage of a build and of a transfer's introduction
 * (design decisions 169, 170). Static markup: the task's controller writes the buffer and the
 * letters of the hint.
 */
export function KanaParts({
  items,
  typing = false,
  ghost,
  listen,
  reading,
}: KanaPartsProps): JSX.Element {
  const caret = (
    <span data-task-caret className="nk-caret nk-word__caret" aria-hidden="true">
      <span data-task-flash className="nk-caret__reject" />
    </span>
  );
  const firstKana = items.findIndex((item) => 'kana' in item);

  return (
    <span className="nk-word">
      <span className="nk-parts">
        {items.map((item, i) => {
          if ('op' in item) {
            return (
              <span key={i} className="nk-parts__op text-mono-counter font-mono" aria-hidden="true">
                {item.op}
              </span>
            );
          }
          if ('node' in item) {
            return (
              <span key={i} className="nk-parts__node">
                {item.node}
              </span>
            );
          }
          const tone = item.tone ?? 'q';
          const current = typing && i === firstKana;
          return (
            <span
              key={i}
              data-task-kana={tone === 'new' ? true : undefined}
              className={cx(
                'nk-parts__k font-jp text-jp-solo max-sm:text-jp-solo-sm',
                `is-${tone}`,
                tone === 'new' && 'nk-task__kana',
              )}
              lang="ja"
            >
              {current && caret}
              {item.kana}
              {current && (
                <span
                  data-task-buffer
                  className="nk-word__buf text-mono-romaji max-sm:text-mono-small font-mono"
                  aria-hidden="true"
                >
                  <span data-task-typed />
                  <span data-task-missed className="nk-task__miss" />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {ghost !== undefined ? (
        <span className="nk-task__ghost text-mono-counter font-mono" aria-label={ghost}>
          {Array.from(ghost).map((letter, i) => (
            <span key={i} data-task-letter className="nk-task__letter" aria-hidden="true">
              {letter}
            </span>
          ))}
          {caret}
          {listen !== undefined && <ListenAgain {...listen} />}
        </span>
      ) : (
        <span className="nk-word__reading text-mono-romaji font-mono">
          {reading !== undefined && reading !== '' ? reading : ' '}
        </span>
      )}
    </span>
  );
}
