import type { JSX } from 'preact';
import { cx } from '../lib';

const CHECKS = [0, 1, 2, 3];

/**
 * The right checks of a word being learned, four ticks (design decision 240). `label` says the
 * number to a screen reader: the ticks themselves are only drawn.
 */
export function CheckTicks({
  done,
  label,
}: {
  readonly done: number;
  readonly label: string;
}): JSX.Element {
  return (
    <span
      className="inline-flex h-4 items-center gap-[3px] align-middle"
      role="img"
      aria-label={label}
    >
      {CHECKS.map((at) => (
        <span
          key={at}
          data-done={at < done}
          className={cx('h-[3px] w-3 rounded-[1px]', at < done ? 'bg-fur' : 'bg-line-strong')}
        />
      ))}
    </span>
  );
}
