import type { ComponentChildren, JSX } from 'preact';
import { cx } from '../lib';
import { Kbd } from './kbd';

export type OptionState = 'idle' | 'correct' | 'wrong' | 'reveal';

export type OptionCardProps = {
  // 1–9: the key that picks it; without it the card shows no key.
  readonly n?: number;
  readonly children: ComponentChildren;
  // The content is kana rather than romaji.
  readonly kana?: boolean;
  // Hiragana or katakana?: a word in the heading face in place of a kana (decision 172).
  readonly text?: boolean;
  // The meaning of a word: a line of text beside its key (decision 226).
  readonly meaning?: boolean;
  // A name over the card: `you chose`, `the right meaning` (decision 229).
  readonly caption?: string;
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
  meaning = false,
  caption,
  sub,
  state = 'idle',
  disabled = false,
  onClick,
  ariaLabel,
}: OptionCardProps): JSX.Element {
  const face = kana
    ? 'font-jp text-jp-test-sm'
    : meaning
      ? 'text-ui-body'
      : text
        ? 'text-ui-heading'
        : 'text-mono-stat font-mono';
  const card = (
    <button
      type="button"
      className={cx('nk-opt', `is-${state}`, text && 'nk-opt--text', meaning && 'nk-opt--meaning')}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {n !== undefined && <Kbd className="nk-opt__key">{String(n)}</Kbd>}
      <span className={cx('nk-opt__label', face)} lang={kana ? 'ja' : undefined}>
        {children}
      </span>
      {sub !== undefined && <span className="nk-opt__sub text-mono-romaji font-mono">{sub}</span>}
    </button>
  );
  if (caption === undefined) return card;
  return (
    <span className="nk-optn">
      <span className="nk-optn__c text-ui-caption">{caption}</span>
      {card}
    </span>
  );
}
