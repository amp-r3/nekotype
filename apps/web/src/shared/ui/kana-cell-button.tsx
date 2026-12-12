import type { JSX } from 'preact';
import { cx } from '../lib';
import type { ChartCellState } from './kana-chart';
import { cellStateClass } from './kana-cell';
import { focusThen } from './opener';

export type KanaCellButtonProps = {
  readonly kana: string;
  readonly state: ChartCellState;
  /** The accessible name: the kana, its state and that it opens the details. */
  readonly label: string;
  readonly testId: string;
  readonly onOpen: () => void;
};

/**
 * A kana outside the table as a table cell with the fill of its state, opening its details (design
 * decisions 144, 148, 194). A locked kana opens nothing, as in the table.
 */
export function KanaCellButton({
  kana,
  state,
  label,
  testId,
  onOpen,
}: KanaCellButtonProps): JSX.Element {
  const locked = state === 'locked';
  return (
    <button
      type="button"
      lang="ja"
      className={cx(
        'nk-cell font-jp',
        cellStateClass(state),
        Array.from(kana).length > 1 ? 'text-jp-cell-sm' : 'text-jp-cell',
      )}
      aria-haspopup={locked ? undefined : 'dialog'}
      aria-disabled={locked ? true : undefined}
      aria-label={label}
      data-testid={testId}
      data-kana={kana}
      data-state={state}
      onClick={locked ? undefined : focusThen(onOpen)}
    >
      {kana}
    </button>
  );
}
