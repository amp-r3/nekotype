import { effect, type ReadonlySignal } from '@preact/signals';
import type { Track } from '@nekotype/shared/types';

/**
 * The track whose word chunk to fetch ahead of time: the selected one, once it has an introduced
 * kana (P9 plan, D20). Null before the learn store is ready or while no kana of it is introduced.
 */
export function wordsToPrefetch(
  track: Track,
  introduced: Readonly<Record<Track, number>> | null,
): Track | null {
  return introduced !== null && introduced[track] > 0 ? track : null;
}

export type WordPrefetchDeps = {
  readonly ready: ReadonlySignal<boolean>;
  readonly track: ReadonlySignal<Track>;
  readonly view: ReadonlySignal<{ readonly introduced: Readonly<Record<Track, number>> } | null>;
  readonly prefetch: (track: Track) => Promise<void>;
};

/**
 * Fetches the word chunk of the selected track when the learn store is ready, if the track has an
 * introduced kana then. Decided once: a kana introduced later, during a session, fetches nothing
 * here (the session loads its words itself). Returns the disposer of the watch.
 */
export function prefetchWordsWhenReady(deps: WordPrefetchDeps): () => void {
  let done = false;
  return effect(() => {
    // Only `ready` is watched; once decided, the effect reads no signal and stops being run.
    if (done || !deps.ready.value) return;
    done = true;
    const track = wordsToPrefetch(deps.track.peek(), deps.view.peek()?.introduced ?? null);
    if (track !== null) void deps.prefetch(track);
  });
}
