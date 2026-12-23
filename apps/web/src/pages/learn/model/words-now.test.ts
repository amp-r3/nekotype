import { describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import { DAY_MS } from '@nekotype/model';
import type { WordSet } from '@nekotype/model';
import type { Track, WordKey } from '@nekotype/shared/types';
import { localDay, wordClock } from '@/entities/learn';
import type { LearnStore } from '@/entities/learn';
import { Clock0, Timers, learnKana, loadedSetOf, readyStore } from '../lib/test-util';
import { createWordsNow } from './words-now';

const { set } = loadedSetOf([
  { text: 'いえ' },
  { text: 'あい' },
  { text: 'うえ' },
  { text: 'カキ' },
]);
const IE: WordKey = 'word:いえ';

/** The model on a real store; `load` is settled by the test. */
async function setup(kana: string, options: { ready?: boolean } = {}) {
  const clock = new Clock0();
  const timers = new Timers();
  const store = await readyStore(clock, timers);
  store.startSession();
  for (const each of kana) learnKana(store, clock, each);
  const track = signal<Track>('hiragana');
  const ready = signal(options.ready ?? true);
  const requests: { resolve: (set: WordSet) => void; reject: (error: Error) => void }[] = [];
  const load = vi.fn(
    () => new Promise<WordSet>((resolve, reject) => requests.push({ resolve, reject })),
  );
  const model = createWordsNow({
    load,
    view: store.view,
    track,
    ready,
    state: () => store.liveModelState(),
    clock: () => wordClock(clock.time),
  });
  const settle = async (outcome: 'loaded' | 'failed'): Promise<void> => {
    const request = requests.shift();
    if (outcome === 'loaded') request?.resolve(set);
    else request?.reject(new Error('offline'));
    await Promise.resolve();
    await Promise.resolve();
  };
  return { clock, timers, store, track, ready, load, model, settle };
}

function learnWord(store: LearnStore, key: WordKey): void {
  store.startWords();
  store.introduce(key);
}

describe('the words of the home (P13 plan, D14)', () => {
  it('are `loading` until the set is there, then what one word session holds', async () => {
    const { model, settle } = await setup('あいうえ');
    expect(model.now.value).toEqual({ kind: 'loading' });
    expect(model.held.value).toBeNull();
    await settle('loaded');
    // カキ has no learned kana.
    expect(model.now.value).toEqual({ kind: 'due', reviews: 0, fresh: 3 });
    expect(model.held.value?.size).toBe(0);
    model.dispose();
  });

  it('are `none` while no word can be read and none was begun', async () => {
    const { model, settle } = await setup('か');
    await settle('loaded');
    expect(model.now.value).toEqual({ kind: 'none' });
    model.dispose();
  });

  it('are `done` with the day of the next check, and due on it with time alone', async () => {
    const { model, settle, store, clock, timers } = await setup('いえ');
    await settle('loaded');
    learnWord(store, IE);
    timers.flush();
    const today = localDay(clock.time);
    expect(model.now.value).toEqual({ kind: 'done', nextDay: today + 1 });
    expect([...(model.held.value ?? [])]).toEqual(['いえ']);

    clock.time += DAY_MS;
    expect(model.now.value.kind).toBe('done');
    model.refresh();
    expect(model.now.value).toEqual({ kind: 'due', reviews: 1, fresh: 0 });
    model.dispose();
  });

  it('keep the same objects while nothing changes, so a tick renders nothing', async () => {
    const { model, settle, store, clock, timers } = await setup('いえ');
    await settle('loaded');
    learnWord(store, IE);
    timers.flush();
    const { value: now } = model.now;
    const { value: held } = model.held;
    clock.time += 60_000;
    model.refresh();
    expect(model.now.value).toBe(now);
    expect(model.held.value).toBe(held);
    model.dispose();
  });

  it('are `failed` after a failed load, which holds nothing, until `retry` loads the set', async () => {
    const { model, settle, load } = await setup('あいうえ');
    model.retry();
    expect(load).toHaveBeenCalledTimes(1);
    await settle('failed');
    expect(model.now.value).toEqual({ kind: 'failed' });
    expect(model.held.value?.size).toBe(0);

    model.retry();
    expect(load).toHaveBeenCalledTimes(2);
    expect(model.now.value).toEqual({ kind: 'loading' });
    await settle('loaded');
    expect(model.now.value.kind).toBe('due');
    model.dispose();
  });

  it('are `loading` until the state may be shown', async () => {
    const { model, settle, ready } = await setup('あいうえ', { ready: false });
    await settle('loaded');
    expect(model.now.value).toEqual({ kind: 'loading' });
    ready.value = true;
    expect(model.now.value.kind).toBe('due');
    model.dispose();
  });

  it('end with `dispose`: neither a view nor a late set changes them', async () => {
    const { model, settle, store, timers } = await setup('いえ');
    model.dispose();
    await settle('loaded');
    learnWord(store, IE);
    timers.flush();
    expect(model.now.value).toEqual({ kind: 'loading' });
  });

  it('follow the selected track', async () => {
    const { store, clock } = await setup('あいうえ');
    const track = signal<Track>('hiragana');
    const state = vi.fn(() => store.liveModelState());
    const model = createWordsNow({
      load: () => Promise.resolve(set),
      view: store.view,
      track,
      ready: signal(true),
      state,
      clock: () => wordClock(clock.time),
    });
    await Promise.resolve();
    await Promise.resolve();
    const before = state.mock.calls.length;
    track.value = 'katakana';
    expect(state.mock.calls.length).toBe(before + 1);
    expect(model.now.value.kind).toBe('due');
    model.dispose();
  });
});
