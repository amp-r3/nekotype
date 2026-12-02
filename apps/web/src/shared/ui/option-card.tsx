import type { ComponentChildren, JSX } from 'preact';
import { cx } from '../lib';
import { Kbd } from './kbd';

export type OptionState = 'idle' | 'correct' | 'wrong' | 'reveal';

export type OptionCardProps = {
  // 1–9: the key that picks it.
  readonly n: number;
  readonly children: ComponentChildren;
  // The content is kana rather than romaji.
  readonly kana?: boolean;
  // Hiragana or katakana?: a word in the heading face in place of a kana (decision 172).
  readonly text?: boolean;
  // Find the error: the romaji the kana wears, under it (decision 171).
  readonly sub?: ComponentChildren;
  readonly state?: OptionState;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  readonly ariaLabel?: string;
};

/** An option of a recognition task. Colour is never the only sign: the right one carries a mark. */
export function OptionCard({
  n,
  children,
  kana = false,
  text = false,
  sub,
  state = 'idle',
  disabled = false,
  onClick,
  ariaLabel,
}: OptionCardProps): JSX.Element {
  return (
    <button
      type="button"
      className={cx('nk-opt', `is-${state}`, text && 'nk-opt--text')}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      <Kbd className="nk-opt__key">{String(n)}</Kbd>
      <span
        className={cx(
          'nk-opt__label',
          kana ? 'font-jp text-jp-test-sm' : text ? 'text-ui-heading' : 'text-mono-stat font-mono',
        )}
        lang={kana ? 'ja' : undefined}
      >
        {children}
      </span>
      {sub !== undefined && <span className="nk-opt__sub text-mono-romaji font-mono">{sub}</span>}
    </button>
  );
}
