// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { LearnKanaKey, Voice } from '@nekotype/shared/types';
import type * as Prompt from '@/entities/prompt';
import { learnVoice, setLearnVoice, setSoundOn, soundOn } from '@/entities/settings';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { ProfilePage } from './profile-page';

// The sound and the voice in the profile (learning-sound.md, "The voice and the switch"; P10,
// acceptance 6). The files of a voice and the audio of the page are replaced.

await loadDictionaryPart('profile');
// The press loads this chunk by `import()`: in hand, so that a press settles in one turn.
await import('./voice-sample');

type Audio = {
  readonly opened: Mock<() => void>;
  readonly played: string[];
  /** Holds the files of a voice back until it is called; null lets them in at once. */
  readonly held: Map<string, () => void>;
  hold: boolean;
  fails: boolean;
};
const audio = vi.hoisted((): Audio => ({
  opened: vi.fn<() => void>(),
  played: [],
  held: new Map(),
  hold: false,
  fails: false,
}));
vi.mock('@/shared/lib/audio', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  openAudio: audio.opened,
}));
vi.mock('@/entities/prompt', async (original) => ({
  ...(await original<typeof Prompt>()),
  loadSounds: (voice: Voice): Promise<Pick<Prompt.Sounds, 'load' | 'play'>> => {
    if (audio.fails) return Promise.reject(new Error('offline'));
    return Promise.resolve({
      load: () =>
        audio.hold
          ? new Promise<void>((resolve) => audio.held.set(voice, resolve))
          : Promise.resolve(),
      play: (key: LearnKanaKey, late?: () => boolean) => {
        if (late?.() === true) audio.played.push(`${voice} ${key}`);
      },
    });
  },
}));

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('profile page: sound and voice', () => {
  let container: HTMLDivElement;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    audio.opened.mockClear();
    audio.played.length = 0;
    audio.held.clear();
    audio.hold = false;
    audio.fails = false;
    await act(() => {
      render(<ProfilePage />, container);
    });
  });

  afterEach(() => {
    render(null, container);
    container.remove();
    setSoundOn(true);
    setLearnVoice('calm');
  });

  const voice = (name: Voice): HTMLButtonElement => {
    const label = t(`profile.learn.voice.${name}`);
    const found = container.querySelector<HTMLButtonElement>(
      `[role="radio"][aria-label="${label}"]`,
    );
    if (found === null) throw new Error(`no voice ${label}`);
    return found;
  };
  const press = async (action: () => void): Promise<void> => {
    await act(async () => {
      action();
      await settle();
    });
  };
  const arrow = (from: HTMLButtonElement, key: string): void => {
    from.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  };

  it('plays か in the voice pressed, the chosen one too, by a click and by the arrows', async () => {
    expect(voice('calm').getAttribute('aria-checked')).toBe('true');
    await press(() => {
      voice('calm').click();
    });
    expect(audio.played).toEqual(['calm hiragana:か']);
    expect(audio.opened).toHaveBeenCalledTimes(1);

    await press(() => {
      voice('male').click();
    });
    expect(learnVoice.value).toBe('male');
    await press(() => {
      arrow(voice('male'), 'ArrowRight');
    });
    expect(learnVoice.value).toBe('calm');
    expect(audio.played).toEqual(['calm', 'male', 'calm'].map((each) => `${each} hiragana:か`));
  });

  it('plays it also with the switch off, which the row turns', async () => {
    const speaker = container.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(speaker?.getAttribute('aria-checked')).toBe('true');
    expect(container.textContent).toContain(t('profile.learn.soundHint'));
    await press(() => speaker?.click());
    expect(soundOn.value).toBe(false);
    expect(speaker?.getAttribute('aria-checked')).toBe('false');

    await press(() => {
      voice('male').click();
    });
    expect(audio.played).toEqual(['male hiragana:か']);
  });

  it('plays the last one pressed, though its files are not the last in', async () => {
    audio.hold = true;
    await press(() => {
      voice('male').click();
    });
    await press(() => {
      voice('calm').click();
    });
    await press(() => audio.held.get('calm')?.());
    await press(() => audio.held.get('male')?.());
    expect(audio.played).toEqual(['calm hiragana:か']);
  });

  it('plays nothing once the page is left', async () => {
    audio.hold = true;
    await press(() => {
      voice('male').click();
    });
    await act(() => {
      render(null, container);
    });
    await press(() => audio.held.get('male')?.());
    expect(audio.played).toEqual([]);
  });

  it('says nothing when the voice does not load', async () => {
    audio.fails = true;
    await press(() => {
      voice('male').click();
    });
    expect(learnVoice.value).toBe('male');
    expect(audio.played).toEqual([]);
  });
});
