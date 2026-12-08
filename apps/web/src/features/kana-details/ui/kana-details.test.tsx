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

// happy-dom would load the file itself.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

type Chunk = Record<string, { s: string[] }>;

const strokes = vi.hoisted((): { calls: string[]; load: () => Promise<Chunk> } => ({
  calls: [],
  load: () => Promise.resolve({}),
}));

vi.mock('@/entities/prompt', () => ({
  loadStrokes: (track: string) => {
    strokes.calls.push(track);
    return strokes.load();
  },
}));

// The part is optional: `text` null is a part that has not loaded.
const mnemonic = vi.hoisted((): { text: string | null } => ({ text: null }));

vi.mock('@/entities/learn', async (original) => {
  const actual: Record<string, unknown> = await original();
  // The loader imports the entity at once, before this file's own lines have run.
  const { sampleView } = await import('../test-view');
  return {
    ...actual,
    learnView: signal(sampleView()),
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
      render(<KanaDetailsHost />, container);
      openKanaDetails(key);
    });
    // The first open fetches the dialog's chunk.
    await vi.waitFor(() => {
      expect(dialog()?.open).toBe(true);
    });
  }

  it('draws nothing until a kana is opened', async () => {
    await act(() => {
      render(<KanaDetailsHost />, container);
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
    expect(captions).toEqual(['state', 'memory', 'recall', 'mixed up with', 'recognition']);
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
      navigate('/settings');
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
    await act(() => {
      closeKanaDetails();
    });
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

    const replayButton = (): HTMLButtonElement | undefined =>
      [...(dialog()?.querySelectorAll('button') ?? [])].find(
        (button) => button.textContent === t('details.strokes.replay'),
      );

    it('stands right of the strokes under its caption, with `replay` under it', async () => {
      mnemonic.text = 'あ looks like an antenna: a';
      await open(KEY_A);
      const aside = dialog()?.querySelector('.nk-stroke-order__aside');
      expect(aside?.textContent).toContain(t('details.mnemonic'));
      expect(aside?.querySelector('[data-testid="mnemonic"]')?.textContent).toBe(mnemonic.text);
      expect(aside?.querySelector('[data-testid="mnemonic"] [lang="ja"]')?.textContent).toBe('あ');
      expect(aside?.contains(replayButton() ?? null)).toBe(true);
    });

    it('has no column while the part is not loaded', async () => {
      await open(KEY_A);
      expect(dialog()?.querySelector('.nk-stroke-order__aside')).toBeNull();
      expect(replayButton()).toBeDefined();
    });
  });

  describe('the stroke order', () => {
    const glyph = (d: string): { s: string[] } => ({ s: [d] });
    const replay = (): HTMLButtonElement | undefined =>
      [...(dialog()?.querySelectorAll('button') ?? [])].find(
        (button) => button.textContent === t('details.strokes.replay'),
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
        render(<KanaDetailsHost />, container);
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
      expect(replay()?.disabled).toBe(false);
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
      expect(replay()?.disabled).toBe(true);
    });

    it('keeps the place after a failure, and the next opening asks again', async () => {
      const good = strokes.load;
      strokes.load = () => Promise.reject(new Error('offline'));
      await open(KEY_A);
      expect(dialog()?.querySelector('.nk-strokes.is-empty')).not.toBeNull();
      expect(replay()?.disabled).toBe(true);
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
