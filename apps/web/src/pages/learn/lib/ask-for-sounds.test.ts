// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import { DAY_MS } from '@nekotype/model';
import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey, SoundKey, Track, Voice } from '@nekotype/shared/types';
import { askForSoundsWhenReady, askWhenTurnedOn, saveData } from './ask-for-sounds';
import type { SoundsAheadDeps } from './ask-for-sounds';
import { soundGroups } from './sound-groups';
import { LEARN_GAPS, intro, key, learnedEvents, viewOfEvents } from './test-util';

const NOW = 1_700_000_000_000;

/** Learned a moment before `NOW`. */
const JUST_LEARNED = NOW - 1000 - LEARN_GAPS.reduce((sum, gap) => sum + gap, 0);

/** あ is due, い was learned just now, う and カ are being learned. */
const view = viewOfEvents([
  ...learnedEvents('あ', NOW - 60 * DAY_MS),
  ...learnedEvents('い', JUST_LEARNED),
  intro(key('う'), { at: NOW - 1000 }),
  intro(key('カ'), { at: NOW - 500 }),
]);

const keys = (...kana: string[]): readonly LearnKanaKey[] => kana.map(key);

describe('soundGroups', () => {
  it('puts what the next session can ask for first: due, learning, five new ones', () => {
    expect(view.kana.get(key('い'))?.dueFrom).toBeGreaterThan(NOW);
    expect(soundGroups(view, 'hiragana', NOW)).toEqual({
      next: keys('あ', 'う', 'カ', 'え', 'お', 'か', 'き', 'く'),
      rest: keys('い'),
    });
  });

  it('takes the new ones of the track alone, and the others of both', () => {
    expect(soundGroups(view, 'katakana', NOW)).toEqual({
      next: keys('あ', 'う', 'カ', 'ア', 'イ', 'ウ', 'エ', 'オ'),
      rest: keys('い'),
    });
  });
});

describe('askForSoundsWhenReady', () => {
  const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  function setup({ ready = true, on = true, saves = false } = {}) {
    const load = vi.fn<(asked: readonly SoundKey[]) => Promise<void>>(() => Promise.resolve());
    const deps = {
      ready: signal(ready),
      view: signal<LearnView | null>(view),
      track: signal<Track>('hiragana'),
      voice: signal<Voice>('male'),
      soundOn: signal(on),
      now: () => NOW,
      saveData: () => saves,
      loadSounds: vi.fn<SoundsAheadDeps['loadSounds']>(() => Promise.resolve({ load })),
    };
    return { deps, load };
  }
  const { next, rest } = soundGroups(view, 'hiragana', NOW);

  it('asks for the next session, then for the rest, in the voice of the settings', async () => {
    const { deps, load } = setup();
    let arrive = (): void => undefined;
    load.mockReturnValueOnce(
      new Promise((resolve) => {
        arrive = resolve;
      }),
    );
    askForSoundsWhenReady(deps);
    await settled();
    expect(deps.loadSounds.mock.calls).toEqual([['male']]);
    expect(load.mock.calls).toEqual([[next]]);
    arrive();
    await settled();
    expect(load.mock.calls).toEqual([[next], [rest]]);
  });

  it('waits for the learn store, and decides once', async () => {
    const { deps, load } = setup({ ready: false });
    askForSoundsWhenReady(deps);
    await settled();
    expect(deps.loadSounds).not.toHaveBeenCalled();
    deps.ready.value = true;
    await settled();
    expect(load).toHaveBeenCalledTimes(2);
    deps.ready.value = false;
    deps.ready.value = true;
    deps.view.value = null;
    await settled();
    expect(deps.loadSounds).toHaveBeenCalledTimes(1);
  });

  it('leaves the rest out when the browser saves data', async () => {
    const { deps, load } = setup({ saves: true });
    askForSoundsWhenReady(deps);
    await settled();
    expect(load.mock.calls).toEqual([[next]]);
  });

  it('asks for nothing while the switch is off, and for all once it is turned on', async () => {
    const { deps, load } = setup({ on: false });
    askForSoundsWhenReady(deps);
    await settled();
    expect(deps.loadSounds).not.toHaveBeenCalled();
    deps.soundOn.value = true;
    askForSoundsWhenReady(deps);
    await settled();
    expect(load.mock.calls).toEqual([[next], [rest]]);
  });

  it('leaves the rest out when the switch is turned off meanwhile, and ignores a failure', async () => {
    const { deps, load } = setup();
    askForSoundsWhenReady(deps);
    deps.soundOn.value = false;
    await settled();
    expect(load.mock.calls).toEqual([[next]]);
    deps.soundOn.value = true;
    deps.loadSounds.mockRejectedValueOnce(new Error('offline'));
    askForSoundsWhenReady(deps);
    await settled();
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe('askWhenTurnedOn', () => {
  it('asks each time the switch goes on, not for how it stood', () => {
    const soundOn = signal(true);
    const ask = vi.fn<() => void>();
    askWhenTurnedOn(soundOn, ask);
    expect(ask).not.toHaveBeenCalled();
    soundOn.value = false;
    expect(ask).not.toHaveBeenCalled();
    soundOn.value = true;
    soundOn.value = false;
    soundOn.value = true;
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe('saveData', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'connection');
  });

  it('is what the browser says, and false where it says nothing', () => {
    Reflect.deleteProperty(navigator, 'connection');
    expect(saveData()).toBe(false);
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
      configurable: true,
    });
    expect(saveData()).toBe(true);
  });
});
