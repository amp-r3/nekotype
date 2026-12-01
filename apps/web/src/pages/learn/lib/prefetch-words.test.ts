import { describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import type { Track } from '@nekotype/shared/types';
import { prefetchWordsWhenReady, wordsToPrefetch } from './prefetch-words';

type Introduced = Record<Track, number>;

describe('wordsToPrefetch: the word chunk of the selected track', () => {
  it('is the selected track once it has an introduced kana', () => {
    expect(wordsToPrefetch('hiragana', { hiragana: 1, katakana: 0 })).toBe('hiragana');
    expect(wordsToPrefetch('katakana', { hiragana: 0, katakana: 3 })).toBe('katakana');
  });

  it('is none before the learn store is ready or while the track has no introduced kana', () => {
    expect(wordsToPrefetch('hiragana', null)).toBeNull();
    expect(wordsToPrefetch('hiragana', { hiragana: 0, katakana: 0 })).toBeNull();
    // The other track's kana do not count.
    expect(wordsToPrefetch('katakana', { hiragana: 46, katakana: 0 })).toBeNull();
  });
});

describe('prefetchWordsWhenReady', () => {
  it('decides once, when the store is ready, and fetches the selected track', () => {
    const ready = signal(false);
    const track = signal<Track>('hiragana');
    const view = signal<{ introduced: Introduced } | null>(null);
    const prefetch = vi.fn<(track: Track) => Promise<void>>(() => Promise.resolve());
    const stop = prefetchWordsWhenReady({ ready, track, view, prefetch });
    view.value = { introduced: { hiragana: 1, katakana: 0 } };
    expect(prefetch).not.toHaveBeenCalled();

    ready.value = true;
    expect(prefetch.mock.calls).toEqual([['hiragana']]);

    // Later answers and a change of track fetch nothing more.
    view.value = { introduced: { hiragana: 2, katakana: 1 } };
    track.value = 'katakana';
    expect(prefetch).toHaveBeenCalledTimes(1);
    stop();
  });

  it('fetches nothing when the track has no introduced kana as the store gets ready', () => {
    const ready = signal(false);
    const view = signal<{ introduced: Introduced } | null>({
      introduced: { hiragana: 0, katakana: 0 },
    });
    const prefetch = vi.fn<(track: Track) => Promise<void>>(() => Promise.resolve());
    const stop = prefetchWordsWhenReady({
      ready,
      track: signal<Track>('hiragana'),
      view,
      prefetch,
    });
    ready.value = true;
    // The first kana is introduced in a session: no chunk is read while the learner types.
    view.value = { introduced: { hiragana: 1, katakana: 0 } };
    expect(prefetch).not.toHaveBeenCalled();
    stop();
  });

  it('fetches the selected track at once when the store is ready with its kana', () => {
    const prefetch = vi.fn<(track: Track) => Promise<void>>(() => Promise.resolve());
    const stop = prefetchWordsWhenReady({
      ready: signal(true),
      track: signal<Track>('katakana'),
      view: signal<{ introduced: Introduced } | null>({ introduced: { hiragana: 0, katakana: 5 } }),
      prefetch,
    });
    expect(prefetch.mock.calls).toEqual([['katakana']]);
    stop();
  });
});
