import { Fragment } from 'preact';
import type { ComponentChildren, JSX } from 'preact';

/** Words the learner cannot read yet: a caption and a line of dim words, not buttons. */
export function DimWords({
  caption,
  words,
}: {
  readonly caption: ComponentChildren;
  readonly words: readonly { readonly id: string; readonly text: string }[];
}): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-ui-caption text-fur-dim">{caption}</p>
      <p className="text-fur-faint flex flex-wrap items-baseline gap-x-6 gap-y-2">
        {/* The space parts the words in a copy of the line; the gap draws it. */}
        {words.map((word) => (
          <Fragment key={word.id}>
            <span lang="ja" className="font-jp text-jp-body">
              {word.text}
            </span>{' '}
          </Fragment>
        ))}
      </p>
    </div>
  );
}
