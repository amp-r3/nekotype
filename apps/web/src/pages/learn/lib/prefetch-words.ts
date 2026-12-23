import { effect, type ReadonlySignal } from '@preact/signals';
import type { Track } from '@nekotype/shared/types';

/**
 * The tracks whose word chunk to fetch ahead of time: those with an introduced kana (P9 plan, D20),
 * as a word session asks for the words of all of them (P13 plan, D11). None before the learn store
 * is ready.
 */
export function wordsToPrefetch(
  introduced: Readonly<Record<Track, number>> | null,
): readonly Track[] {
  return (['hiragana', 'katakana'] as const).filter((track) => (introduced?.[track] ?? 0) > 0);
}

export type WordPrefetchDeps = {
  readonly ready: ReadonlySignal<boolean>;
  readonly view: ReadonlySignal<{ readonly introduced: Readonly<Record<Track, number>> } | null>;
  readonly prefetch: (track: Track) => Promise<void>;
};

/**
 * Fetches the word chunks of the tracks with an introduced kana when the learn store is ready.
 * Decided once: a kana introduced later, during a session, fetches nothing
 * here (the session loads its words itself). Returns the disposer of the watch.
 */
export function prefetchWordsWhenReady(deps: WordPrefetchDeps): () => void {
  let done = false;
  return effect(() => {
    // Only `ready` is watched; once decided, the effect reads no signal and stops being run.
    if (done || !deps.ready.value) return;
    done = true;
    for (const track of wordsToPrefetch(deps.view.peek()?.introduced ?? null)) {
      void deps.prefetch(track);
    }
  });
}
