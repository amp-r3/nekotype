import type { ReadonlySignal } from '@preact/signals';
import { signal } from '@preact/signals';
import type { Track } from '@nekotype/shared/types';
import { immersive } from '@/shared/lib';

/** A word of a track's index: `id` is `w:<script>:<reading>`. */
export type WordRef = { readonly track: Track; readonly id: string };

const _open = signal<WordRef | null>(null);

/** The word whose card is open, if any: a new object for each opening. */
export const wordCard: ReadonlySignal<WordRef | null> = _open;

/** Opens the card of a word. Nothing happens during a session: it never shows one. */
export function openWordCard({ track, id }: WordRef): void {
  if (immersive.value) return;
  _open.value = { track, id };
}

export function closeWordCard(): void {
  _open.value = null;
}
