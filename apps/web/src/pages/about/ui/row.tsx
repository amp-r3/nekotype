import type { ComponentChildren, JSX } from 'preact';

export type RowProps = {
  /** On the left: it wraps within its column, so what stands at its right keeps its place. */
  readonly name: JSX.Element;
  /** On the right: a licence, or a link. */
  readonly aside: JSX.Element;
  /** Under both. */
  readonly children?: ComponentChildren;
  readonly testId?: string;
};

/** A row of the page (design decisions 99, 254): the sources, the terms and the sentences alike. */
export function Row({ name, aside, children, testId }: RowProps): JSX.Element {
  return (
    <li
      data-testid={testId}
      className="border-line grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 border-t py-3"
    >
      {name}
      {aside}
      {children !== undefined && (
        <div className="text-ui-caption text-fur-dim col-span-full">{children}</div>
      )}
    </li>
  );
}
