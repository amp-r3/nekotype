import { effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { heldTexts, wordOutline } from '@nekotype/model';
import type { LearnView, ModelState, WordClock, WordSet } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';

/** What the home and the summary know of the words of the set (P13 plan, D14). */
export type WordsNow =
  | { readonly kind: 'loading' | 'failed' }
  /** No word of the set in the state, and none available. */
  | { readonly kind: 'none' }
  /** What one word session holds now. */
  | { readonly kind: 'due'; readonly reviews: number; readonly fresh: number }
  /** Nothing to do before the local day `nextDay`. */
  | { readonly kind: 'done'; readonly nextDay: number };

export type WordsNowDeps = {
  /** Asks for the set; after a failure the next call asks again. */
  readonly load: () => Promise<WordSet>;
  readonly view: ReadonlySignal<LearnView | null>;
  readonly track: ReadonlySignal<Track>;
  /** The state may be shown: until then the words are `loading`. */
  readonly ready: ReadonlySignal<boolean>;
  /** The live state, read at each computation and never kept. */
  readonly state: () => ModelState | null;
  readonly clock: () => WordClock;
};

export type WordsNowModel = {
  /** The same object while nothing in it changes. */
  readonly now: ReadonlySignal<WordsNow>;
  /**
   * The words, by both spellings, whose meaning would answer a check to come (`heldTexts`); none after
   * a failure, and null until the set has loaded or failed.
   */
  readonly held: ReadonlySignal<ReadonlySet<string> | null>;
  /** Computes again: a check comes due with time alone. */
  readonly refresh: () => void;
  /** Loads the set again after a failure. */
  readonly retry: () => void;
  readonly dispose: () => void;
};

const LOADING: WordsNow = { kind: 'loading' };
const FAILED: WordsNow = { kind: 'failed' };
const NOTHING: ReadonlySet<string> = /* @__PURE__ */ new Set<string>();

function sameNow(a: WordsNow, b: WordsNow): boolean {
  if (a.kind === 'due') return b.kind === 'due' && a.reviews === b.reviews && a.fresh === b.fresh;
  if (a.kind === 'done') return b.kind === 'done' && a.nextDay === b.nextDay;
  return a.kind === b.kind;
}

function sameTexts(a: ReadonlySet<string> | null, b: ReadonlySet<string>): boolean {
  return a !== null && a.size === b.size && [...b].every((text) => a.has(text));
}

export function createWordsNow(deps: WordsNowDeps): WordsNowModel {
  const now = signal<WordsNow>(LOADING);
  const held = signal<ReadonlySet<string> | null>(null);
  const set = signal<WordSet | 'loading' | 'failed'>('loading');
  let disposed = false;

  const show = (next: WordsNow): void => {
    if (!sameNow(now.peek(), next)) now.value = next;
  };
  const hold = (next: ReadonlySet<string>): void => {
    if (!sameTexts(held.peek(), next)) held.value = next;
  };

  const compute = (): void => {
    const words = set.value;
    if (words === 'failed') {
      show(FAILED);
      hold(NOTHING);
      return;
    }
    const state = deps.ready.value && deps.view.value !== null ? deps.state() : null;
    if (words === 'loading' || state === null) {
      show(LOADING);
      return;
    }
    const clock = deps.clock();
    const { reviews, fresh, nextDay } = wordOutline(state, words, {
      clock,
      track: deps.track.value,
    });
    hold(heldTexts(state, words, clock));
    if (reviews + fresh > 0) show({ kind: 'due', reviews, fresh });
    else show(nextDay === null ? { kind: 'none' } : { kind: 'done', nextDay });
  };

  // Every publish of the view computes again, as the reason is planned.
  const stop = effect(compute);

  const load = (): void => {
    set.value = 'loading';
    deps.load().then(
      (loaded) => {
        if (!disposed) set.value = loaded;
      },
      () => {
        if (!disposed) set.value = 'failed';
      },
    );
  };
  load();

  return {
    now,
    held,
    refresh: compute,
    retry() {
      if (set.peek() === 'failed') load();
    },
    dispose() {
      disposed = true;
      stop();
    },
  };
}
