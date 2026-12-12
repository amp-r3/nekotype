import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { Track } from '@nekotype/shared/types';

const request = signal<Track | null>(null);

/**
 * The track whose words "Progress" is asked to show, or null (P12 plan, D9). "Progress" takes it
 * (`takeWordListRequest`) when it opens; a request does not survive a reload.
 */
export const wordListRequest: ReadonlySignal<Track | null> = request;

/** Asks "Progress" for the words of `track`. */
export function requestWordList(track: Track): void {
  request.value = track;
}

/** Clears the waiting request. */
export function takeWordListRequest(): void {
  request.value = null;
}
