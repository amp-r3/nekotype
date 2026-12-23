import { describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import type { Track } from '@nekotype/shared/types';
import { prefetchWordsWhenReady, wordsToPrefetch } from './prefetch-words';

type Introduced = Record<Track, number>;

describe('wordsToPrefetch: the word chunks a session may ask for', () => {
  it('are those of the tracks with an introduced kana', () => {
    expect(wordsToPrefetch({ hiragana: 1, katakana: 0 })).toEqual(['hiragana']);
    expect(wordsToPrefetch({ hiragana: 0, katakana: 3 })).toEqual(['katakana']);
    // A word session asks for the words of both (P13 plan, D11).
    expect(wordsToPrefetch({ hiragana: 46, katakana: 3 })).toEqual(['hiragana', 'katakana']);
  });

  it('are none before the learn store is ready or while no kana is introduced', () => {
    expect(wordsToPrefetch(null)).toEqual([]);
    expect(wordsToPrefetch({ hiragana: 0, katakana: 0 })).toEqual([]);
  });
});

describe('prefetchWordsWhenReady', () => {
  it('decides once, when the store is ready', () => {
    const ready = signal(false);
    const view = signal<{ introduced: Introduced } | null>(null);
    const prefetch = vi.fn<(track: Track) => Promise<void>>(() => Promise.resolve());
    const stop = prefetchWordsWhenReady({ ready, view, prefetch });
    view.value = { introduced: { hiragana: 1, katakana: 0 } };
    expect(prefetch).not.toHaveBeenCalled();

    ready.value = true;
    expect(prefetch.mock.calls).toEqual([['hiragana']]);

    // Later answers fetch nothing more.
    view.value = { introduced: { hiragana: 2, katakana: 1 } };
    expect(prefetch).toHaveBeenCalledTimes(1);
    stop();
  });

  it('fetches nothing when no kana is introduced as the store gets ready', () => {
    const ready = signal(false);
    const view = signal<{ introduced: Introduced } | null>({
      introduced: { hiragana: 0, katakana: 0 },
    });
    const prefetch = vi.fn<(track: Track) => Promise<void>>(() => Promise.resolve());
    const stop = prefetchWordsWhenReady({ ready, view, prefetch });
    ready.value = true;
    // The first kana is introduced in a session: no chunk is read while the learner types.
    view.value = { introduced: { hiragana: 1, katakana: 0 } };
    expect(prefetch).not.toHaveBeenCalled();
    stop();
  });
});
