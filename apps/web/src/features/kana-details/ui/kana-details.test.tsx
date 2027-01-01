// @vitest-environment happy-dom
import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { navigate, setImmersive } from '@/shared/lib';
import { KEY_A, KEY_I, KEY_U } from '../test-view';
import { prefetchKanaDetails } from '../lib/loader';
import { closeKanaDetails, openKanaDetails, openKanaKey } from '../model/open';
import { KanaDetailsHost } from './kana-details-host';
import type * as Prompt from '@/entities/prompt';

// happy-dom would load the file itself.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

type Chunk = Record<string, { s: string[] }>;

const strokes = vi.hoisted((): { calls: string[]; load: () => Promise<Chunk> } => ({
  calls: [],
  load: () => Promise.resolve({}),
}));

// The real index by default; a test replaces it to fail or to wait.
const words = vi.hoisted((): { load: ((track: string) => Promise<unknown>) | null } => ({
  load: null,
}));
const openWord = vi.fn<(word: { readonly track: string; readonly id: string }) => void>();

// A voice whose files arrive when `load` settles; `fails` makes a file not come.
type Audio = {
  fails: boolean;
  held: Promise<void> | null;
  loaded: string[];
  played: string[];
  stops: number;
  opened: number;
};

const audio = vi.hoisted((): Audio => ({
  fails: false,
  held: null,
  loaded: [],
  played: [],
  stops: 0,
  opened: 0,
}));

vi.mock('@/shared/lib/audio', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  openAudio: () => {
    audio.opened += 1;
  },
}));

vi.mock('@/entities/prompt', async (original) => {
  const actual = await original<typeof Prompt>();
  return {
    ...actual,
    loadStrokes: (track: string) => {
      strokes.calls.push(track);
      return strokes.load();
    },
    loadSounds: (voice: string) =>
      Promise.resolve({
        load: async (keys: readonly string[]) => {
          audio.loaded.push(...keys.map((key) => `${voice} ${key}`));
          await audio.held;
        },
        has: () => !audio.fails,
        play: (key: string) => {
          audio.played.push(key);
        },
        stop: () => {
          audio.stops += 1;
        },
      }),
    loadWordIndex: (track: 'hiragana' | 'katakana') =>
      words.load === null ? actual.loadWordIndex(track) : words.load(track),
  };
});

// The part is optional: `text` null is a part that has not loaded.
const mnemonic = vi.hoisted((): { text: string | null } => ({ text: null }));

vi.mock('@/entities/learn', async (original) => {
  const actual: Record<string, unknown> = await original();
  // The loader imports the entity at once, before this file's own lines have run.
  const { sampleStats, sampleView } = await import('../test-view');
  const stats = sampleStats();
  return {
    ...actual,
    learnView: signal(sampleView()),
    logStats: () => stats,
    mnemonicOf: () => mnemonic.text,
    requestMnemonics: () => undefined,
  };
});

await loadDictionaryPart('details');

describe('the kana details dialog', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const opener = document.createElement('button');
  opener.textContent = 'opener';
  document.body.appendChild(opener);

  afterEach(async () => {
    setImmersive(false);
    await act(() => {
      closeKanaDetails();
    });
    render(null, container);
  });

  const dialog = (): HTMLDialogElement | null => container.querySelector('dialog');

  async function open(key: typeof KEY_A): Promise<void> {
    opener.focus();
    await act(() => {
      render(<KanaDetailsHost onOpenWord={openWord} />, container);
      openKanaDetails(key);
    });
    // The first open fetches the dialog's chunk.
    await vi.waitFor(() => {
      expect(dialog()?.open).toBe(true);
    });
  }

  it('draws nothing until a kana is opened', async () => {
    await act(() => {
      render(<KanaDetailsHost onOpenWord={openWord} />, container);
    });
    expect(container.innerHTML).toBe('');
  });

  it('opens with the kana and its romaji as the title, and the rows', async () => {
    await open(KEY_A);
    expect(dialog()?.open).toBe(true);
    const title = dialog()?.querySelector('h2');
    expect(title?.textContent).toBe('あ a');
    expect(title?.querySelector('[lang="ja"]')?.textContent).toBe('あ');
    expect(dialog()?.getAttribute('aria-labelledby')).toBe(title?.id);
    const captions = Array.from(dialog()?.querySelectorAll('dt') ?? []).map((dt) => dt.textContent);
    expect(captions).toEqual([
      'state',
      'memory',
      'recall',
      'mixed up with',
      'recognition',
      'by ear',
    ]);
    expect(dialog()?.querySelector('[data-testid="kana-details-memory"]')).not.toBeNull();
  });

  it('closes by ✕ and gives the focus back to the opener', async () => {
    await open(KEY_A);
    const close = dialog()?.querySelector<HTMLButtonElement>(
      `[aria-label="${t('details.close')}"]`,
    );
    await act(() => {
      close?.click();
    });
    expect(openKanaKey.value).toBeNull();
    expect(dialog()?.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('closes as Esc does (the dialog fires close) and gives the focus back', async () => {
    await open(KEY_I);
    await act(() => {
      dialog()?.close();
    });
    expect(openKanaKey.value).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('closes when the screen changes', async () => {
    await open(KEY_A);
    await act(() => {
      navigate('/profile');
    });
    expect(openKanaKey.value).toBeNull();
    expect(dialog()?.open).toBe(false);
    await act(() => {
      navigate('/');
    });
  });

  it('opens a second time after it was closed', async () => {
    await open(KEY_A);
    await act(() => {
      closeKanaDetails();
    });
    await act(() => {
      openKanaDetails(KEY_I);
    });
    expect(dialog()?.open).toBe(true);
    expect(dialog()?.querySelector('h2')?.textContent).toBe('い i');
  });

  it('has no details for a locked kana, and none during a session', async () => {
    await open(KEY_A);
    await act(() => {
      closeKanaDetails();
    });
    await act(() => {
      openKanaDetails(KEY_U);
    });
    expect(dialog()?.open).toBe(false);
    // The request is gone too: it must not wait for a session to introduce the kana.
    expect(openKanaKey.value).toBeNull();
    setImmersive(true);
    await act(() => {
      openKanaDetails(KEY_A);
    });
    expect(dialog()?.open).toBe(false);
  });

  describe('the mnemonic', () => {
    afterEach(() => {
      mnemonic.text = null;
    });

    const drawButton = (): HTMLButtonElement | undefined =>
      [...(dialog()?.querySelectorAll('button') ?? [])].find(
        (button) => button.textContent === t('details.strokes.draw'),
      );

    it('stands right of the strokes under its caption, with `draw` under it', async () => {
      mnemonic.text = 'あ looks like an antenna: a';
      await open(KEY_A);
      const aside = dialog()?.querySelector('.nk-stroke-order__text');
      expect(aside?.textContent).toContain(t('details.mnemonic'));
      expect(aside?.querySelector('[data-testid="mnemonic"]')?.textContent).toBe(mnemonic.text);
      expect(aside?.querySelector('[data-testid="mnemonic"] [lang="ja"]')?.textContent).toBe('あ');
      expect(aside?.nextElementSibling?.contains(drawButton() ?? null)).toBe(true);
    });

    it('has no column while the part is not loaded', async () => {
      await open(KEY_A);
      expect(dialog()?.querySelector('.nk-stroke-order__text')).toBeNull();
      expect(drawButton()).toBeDefined();
    });
  });

  describe('the words with the kana', () => {
    afterEach(() => {
      words.load = null;
      openWord.mockClear();
    });

    const section = (): Element | null | undefined =>
      dialog()?.querySelector('[data-testid="kana-details-words"]');
    const tiles = (): HTMLButtonElement[] => [
      ...(section()?.querySelectorAll<HTMLButtonElement>('button') ?? []),
    ];

    it('lists the words the learner can read, each a button to its card', async () => {
      // あ and い are introduced: the chunk has あい and いい of them alone.
      await open(KEY_I);
      await vi.waitFor(() => {
        expect(tiles().length).toBeGreaterThan(0);
      });
      const title = section()?.querySelector('h3');
      expect(title?.textContent).toBe(t('details.words'));
      expect(section()?.getAttribute('aria-labelledby')).toBe(title?.id);
      for (const tile of tiles()) {
        expect(tile.getAttribute('aria-haspopup')).toBe('dialog');
        expect(tile.querySelector('[lang="ja"]')?.textContent).toMatch(/^[あい]+$/);
        expect(tile.querySelector('[lang="en"]')?.textContent).not.toBe('');
      }
      const [first] = tiles();
      await act(() => {
        first?.click();
      });
      const text = first?.querySelector('[lang="ja"]')?.textContent ?? '';
      expect(openWord).toHaveBeenCalledTimes(1);
      expect(openWord.mock.calls[0]?.[0]).toMatchObject({
        track: 'hiragana',
        id: `w:hiragana:${text}`,
      });
    });

    it('has no section when the index does not load, and the next opening asks again', async () => {
      const load = vi.fn(() => Promise.reject(new Error('offline')));
      words.load = load;
      await open(KEY_I);
      expect(load).toHaveBeenCalledTimes(1);
      expect(section()).toBeNull();
      words.load = null;
      await act(() => {
        closeKanaDetails();
      });
      await act(() => {
        openKanaDetails(KEY_I);
      });
      await vi.waitFor(() => {
        expect(tiles().length).toBeGreaterThan(0);
      });
    });
  });

  describe('listen', () => {
    beforeEach(() => {
      Object.assign(audio, { fails: false, held: null, stops: 0, opened: 0 });
      audio.loaded.length = 0;
      audio.played.length = 0;
    });

    const listen = (): HTMLButtonElement | undefined =>
      [...(dialog()?.querySelectorAll('button') ?? [])].find(
        (button) => button.textContent === t('details.listen'),
      );
    const reopen = async (key: typeof KEY_A): Promise<void> => {
      await act(() => {
        closeKanaDetails();
      });
      await act(() => {
        openKanaDetails(key);
      });
    };

    it('is disabled until the sound is in, and plays nothing by itself', async () => {
      let arrive = (): void => undefined;
      audio.held = new Promise((resolve) => {
        arrive = resolve;
      });
      await open(KEY_A);
      expect(listen()?.disabled).toBe(true);
      await vi.waitFor(() => {
        expect(audio.loaded).toEqual([`calm ${KEY_A}`]);
      });
      await act(() => {
        arrive();
      });
      await vi.waitFor(() => {
        expect(listen()?.disabled).toBe(false);
      });
      expect(audio.played).toEqual([]);
    });

    it('plays the kana at each press, and closing the dialog stops it', async () => {
      await open(KEY_A);
      await vi.waitFor(() => {
        expect(listen()?.disabled).toBe(false);
      });
      await act(() => {
        listen()?.click();
        listen()?.click();
      });
      expect(audio.played).toEqual([KEY_A, KEY_A]);
      expect(audio.opened).toBe(2);
      expect(audio.stops).toBe(0);
      await act(() => {
        closeKanaDetails();
      });
      expect(audio.stops).toBe(1);
    });

    it('is disabled after a failure, and the next opening asks again', async () => {
      audio.fails = true;
      await open(KEY_A);
      await vi.waitFor(() => {
        expect(audio.loaded).toHaveLength(1);
      });
      expect(listen()?.disabled).toBe(true);
      audio.fails = false;
      await reopen(KEY_A);
      await vi.waitFor(() => {
        expect(listen()?.disabled).toBe(false);
      });
      expect(audio.loaded).toHaveLength(2);
    });

    it('is there before `draw` also when the strokes do not load', async () => {
      const good = strokes.load;
      strokes.load = () => Promise.reject(new Error('offline'));
      await open(KEY_A);
      const names = [...(dialog()?.querySelectorAll('.nk-stroke-order__buttons button') ?? [])].map(
        (button) => button.textContent,
      );
      expect(names).toEqual([t('details.listen'), t('details.strokes.draw')]);
      strokes.load = good;
    });
  });

  describe('the stroke order', () => {
    const glyph = (d: string): { s: string[] } => ({ s: [d] });
    const draw = (): HTMLButtonElement | undefined =>
      [...(dialog()?.querySelectorAll('button') ?? [])].find(
        (button) => button.textContent === t('details.strokes.draw'),
      );
    const drawn = (): (string | null)[] =>
      [...(dialog()?.querySelectorAll('.nk-strokes__s') ?? [])].map((path) =>
        path.getAttribute('d'),
      );

    beforeEach(() => {
      strokes.calls.length = 0;
      strokes.load = () => Promise.resolve({ あ: glyph('M1,1h1'), い: glyph('M2,2h2') });
    });

    it('asks for no chunk before a dialog opens, then for that of the kana’s track', async () => {
      await act(() => {
        render(<KanaDetailsHost onOpenWord={openWord} />, container);
      });
      await prefetchKanaDetails();
      expect(strokes.calls).toEqual([]);
      await open(KEY_A);
      await vi.waitFor(() => {
        expect(drawn()).toEqual(['M1,1h1']);
      });
      expect(strokes.calls).toEqual(['hiragana']);
      expect(dialog()?.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
        t('details.strokes.label', { kana: 'あ' }),
      );
      expect(draw()?.disabled).toBe(false);
    });

    it('shows each kana its own strokes', async () => {
      await open(KEY_A);
      await vi.waitFor(() => {
        expect(drawn()).toEqual(['M1,1h1']);
      });
      await act(() => {
        closeKanaDetails();
      });
      await act(() => {
        openKanaDetails(KEY_I);
      });
      await vi.waitFor(() => {
        expect(drawn()).toEqual(['M2,2h2']);
      });
    });

    it('keeps the place while the chunk loads', async () => {
      strokes.load = () => new Promise(() => undefined);
      await open(KEY_A);
      expect(dialog()?.querySelector('.nk-strokes.is-empty')).not.toBeNull();
      expect(draw()?.disabled).toBe(true);
    });

    it('keeps the place after a failure, and the next opening asks again', async () => {
      const good = strokes.load;
      strokes.load = () => Promise.reject(new Error('offline'));
      await open(KEY_A);
      expect(dialog()?.querySelector('.nk-strokes.is-empty')).not.toBeNull();
      expect(draw()?.disabled).toBe(true);
      expect(dialog()?.querySelector('[data-testid="kana-details"]')).not.toBeNull();

      strokes.load = good;
      await act(() => {
        closeKanaDetails();
      });
      await act(() => {
        openKanaDetails(KEY_A);
      });
      await vi.waitFor(() => {
        expect(drawn()).toEqual(['M1,1h1']);
      });
      expect(strokes.calls).toEqual(['hiragana', 'hiragana']);
    });
  });
});
