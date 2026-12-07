import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';

/** A placement test asked for (P11 plan, D7): its track, and the row it starts from. */
export type PlacementRequest = { readonly track: Track; readonly from: RowId | null };

const request = signal<PlacementRequest | null>(null);

/**
 * The test waiting to start, or null. The learn page starts it once the store is ready and takes it
 * (`takePlacementRequest`); a request does not survive a reload.
 */
export const placementRequest: ReadonlySignal<PlacementRequest | null> = request;

/** Asks for a placement test of `track`, from the row `from` when it is given. */
export function requestPlacement(track: Track, from?: RowId): void {
  request.value = { track, from: from ?? null };
}

/** The waiting request, which is cleared; null when none waits. */
export function takePlacementRequest(): PlacementRequest | null {
  const taken = request.peek();
  request.value = null;
  return taken;
}
