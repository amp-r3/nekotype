// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { LearnKanaKey } from '@nekotype/shared/types';
import type * as Prompt from '@/entities/prompt';
import { setLearnVoice, setSoundOn, soundOn } from '@/entities/settings';
import { t } from '@/shared/i18n';
import { key } from '../lib/test-util';
import { LearnPage } from './learn-page';

// The sound of a session in the page (learning-sound.md, "Loading and playing"): opened inside the
// press that starts it, its voice, and the switch in the session line.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

type Audio = {
  readonly opened: Mock<() => void>;
  readonly stopped: Mock<() => void>;
  readonly voices: string[];
  readonly asked: string[];
  readonly played: string[];
  /** The voice of each of those. */
  readonly playedIn: string[];
};
const audio = vi.hoisted((): Audio => ({
  voices: [],
  asked: [],
  played: [],
  playedIn: [],
  opened: vi.fn<() => void>(),
  stopped: vi.fn<() => void>(),
}));
vi.mock('@/shared/lib/audio', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  openAudio: audio.opened,
}));
vi.mock('@/entities/prompt', async (original) => ({
  ...(await original<typeof Prompt>()),
  loadSounds: (voice: string): Promise<Prompt.Sounds> => {
    audio.voices.push(voice);
    return Promise.resolve({
      load: (keys: readonly LearnKanaKey[]) => {
        audio.asked.push(...keys);
        return Promise.resolve();
      },
      has: () => true,
      canPlay: () => true,
      play: (each: LearnKanaKey) => {
        audio.played.push(each);
        audio.playedIn.push(voice);
      },
      left: () => 0,
      stop: audio.stopped,
    });
  },
}));

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

describe('learn page: the sound', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    audio.opened.mockClear();
    for (const list of [audio.voices, audio.asked, audio.played, audio.playedIn]) list.length = 0;
  });

  afterEach(() => {
    render(null, container);
    container.remove();
    setSoundOn(true);
  });

  async function until(selector: string): Promise<void> {
    for (let i = 0; i < 100 && container.querySelector(selector) === null; i += 1) {
      await act(settle);
    }
    expect(container.querySelector(selector)).not.toBeNull();
  }
  /** Presses a button of the home; `press` returns before anything has loaded. */
  async function press(label: string): Promise<void> {
    render(<LearnPage />, container);
    await until('[data-testid="home-first"]');
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent.startsWith(label))
      ?.click();
  }
  const speaker = (): HTMLButtonElement | null => container.querySelector('[role="switch"]');

  it('is opened inside the press that starts a session, whose first kana is heard', async () => {
    await press(t('learn.first.zero'));
    expect(audio.opened).toHaveBeenCalledTimes(1);
    await until('.nk-task');
    await act(settle);
    expect(audio.played).toEqual([key('あ')]);
    expect(new Set(audio.voices)).toEqual(new Set(['calm']));
    expect(audio.asked).toEqual(['あ', 'い', 'う', 'え', 'お'].map(key));
  });

  it('is turned off and on by the switch in the session line', async () => {
    await press(t('learn.first.zero'));
    await until('.nk-task');
    await act(settle);
    expect(speaker()?.getAttribute('aria-label')).toBe(t('session.sound'));
    expect(speaker()?.getAttribute('aria-checked')).toBe('true');
    expect(speaker()?.textContent).toBe(t('session.sound.on'));
    audio.opened.mockClear();
    audio.stopped.mockClear();
    audio.asked.length = 0;

    await act(() => speaker()?.click());
    expect(soundOn.value).toBe(false);
    expect(speaker()?.getAttribute('aria-checked')).toBe('false');
    expect(speaker()?.textContent).toBe(t('session.sound.off'));
    expect(audio.stopped).toHaveBeenCalledTimes(1);
    expect(audio.opened).not.toHaveBeenCalled();

    speaker()?.click();
    // Inside the press, or an iPhone plays nothing.
    expect(audio.opened).toHaveBeenCalledTimes(1);
    await act(settle);
    expect(soundOn.value).toBe(true);
    expect(audio.asked).toHaveLength(5);
    expect(audio.played).toHaveLength(1);

    // As the switch of the profile turns it, which only sets it.
    audio.asked.length = 0;
    setSoundOn(false);
    setSoundOn(true);
    await act(settle);
    expect(audio.asked).toHaveLength(5);
  });

  it('is not opened, asked for or played while the switch is off', async () => {
    setSoundOn(false);
    await press(t('learn.first.zero'));
    await until('.nk-task');
    await act(settle);
    expect(speaker()?.getAttribute('aria-checked')).toBe('false');
    expect(audio.opened).not.toHaveBeenCalled();
    expect(audio.asked).toEqual([]);
    expect(audio.played).toEqual([]);
  });

  it('keeps the voice the session began with', async () => {
    await press(t('learn.first.zero'));
    await until('.nk-task');
    await act(settle);
    setLearnVoice('male');
    await act(() => container.querySelector<HTMLButtonElement>('.nk-say')?.click());
    expect(audio.playedIn).toEqual(['calm', 'calm']);
    setLearnVoice('calm');
  });

  it('is not in a placement test, nor is the switch', async () => {
    await press(t('learn.first.test'));
    await until('.nk-task--break');
    expect(speaker()).toBeNull();
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent.startsWith(t('session.start')))
      ?.click();
    await until('.nk-task--word');
    expect(speaker()).toBeNull();
    expect(audio.opened).not.toHaveBeenCalled();
    expect(audio.voices).toEqual([]);
  });
});
