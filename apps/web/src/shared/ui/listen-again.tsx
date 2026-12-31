import type { JSX } from 'preact';
import type { ReadonlySignal } from '@preact/signals';
import { SoundIcon } from './icons';
import { Kbd } from './kbd';

export type ListenAgainProps = {
  // The key that does the same; a touch screen does not show it.
  readonly hint: string;
  // The name of the button: it has no word on it.
  readonly label: string;
  readonly onClick: () => void;
  // Bound to the DOM, so the switch of the sound renders nothing.
  readonly hidden: ReadonlySignal<boolean>;
};

/** `listen again` of an introduction: a speaker beside the romaji (P10 plan, D11). */
export function ListenAgain({ hint, label, onClick, hidden }: ListenAgainProps): JSX.Element {
  return (
    <button type="button" className="nk-say" aria-label={label} hidden={hidden} onClick={onClick}>
      <SoundIcon size={24} />
      <Kbd className="nk-say__key">{hint}</Kbd>
    </button>
  );
}
