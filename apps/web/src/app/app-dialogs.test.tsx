// @vitest-environment happy-dom
import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { closeKanaDetails, openKanaDetails, openKanaKey } from '@/features/kana-details';
import { closeWordCard, openWordCard, wordCard } from '@/features/word-card';
import type { Track } from '@nekotype/shared/types';
import type * as Prompt from '@/entities/prompt';
import { App } from './App';

// The kana details and the word card open each other through `App` (P12 plan, D5).

// happy-dom would load the file itself.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

vi.mock('@/entities/learn', async (original) => {
  const actual: Record<string, unknown> = await original();
  const { describe: describeState, foldLog } = await import('@nekotype/model');
  const { intro } = await import('@nekotype/model/testing');
  const { stats, state } = foldLog(
    (['あ', 'い'] as const).map((k, n) => intro(`hiragana:${k}`, { at: n * 1000, n: n + 1 })),
    { stats: true },
  ).snapshot();
  if (stats === null) throw new Error('no statistics');
  return { ...actual, learnView: signal(describeState(state, stats)), logStats: () => stats };
});

const index = vi.hoisted((): { wait: Promise<void> | null } => ({ wait: null }));
vi.mock('@/entities/prompt', async (original) => {
  const actual = await original<typeof Prompt>();
  return {
    ...actual,
    loadWordIndex: async (track: Track) => {
      await index.wait;
      return actual.loadWordIndex(track);
    },
  };
});
await import('@/entities/prompt');

describe('the kana details and the word card', () => {
  const container = document.createElement('div');
  const opener = document.createElement('button');
  document.body.append(container, opener);

  afterEach(() => {
    closeKanaDetails();
    closeWordCard();
    render(null, container);
  });

  const openDialogs = (): HTMLDialogElement[] =>
    [...container.querySelectorAll('dialog')].filter((dialog) => dialog.open);
  const only = (): HTMLDialogElement | undefined => {
    const open = openDialogs();
    expect(open).toHaveLength(1);
    return open[0];
  };

  it('never open over each other: the later request wins over a card that is still loading', async () => {
    await act(() => {
      render(<App />, container);
    });
    let arrive: () => void = () => undefined;
    index.wait = new Promise((resolve) => {
      arrive = resolve;
    });
    await act(() => {
      openWordCard({ track: 'hiragana', id: 'w:hiragana:いい' });
    });
    expect(openDialogs()).toEqual([]);
    await act(() => {
      openKanaDetails('hiragana:い');
    });
    expect(wordCard.value).toBeNull();
    await act(async () => {
      arrive();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    index.wait = null;
    await vi.waitFor(() => {
      expect(only()?.querySelector('[data-testid="kana-details"]')).not.toBeNull();
    });

    await act(() => {
      openWordCard({ track: 'hiragana', id: 'w:hiragana:いい' });
    });
    expect(openKanaKey.value).toBeNull();
  });

  it('replace each other, one at a time, and the last gives the focus to the first opener', async () => {
    await act(() => {
      render(<App />, container);
    });
    opener.focus();
    await act(() => {
      openKanaDetails('hiragana:い');
    });
    await vi.waitFor(() => {
      expect(only()?.querySelector('[data-testid="word-tile"]')).not.toBeNull();
    });

    // From the details to a word: the details have closed, the card is open.
    const tile = only()?.querySelector<HTMLButtonElement>('[data-testid="word-tile"]');
    await act(() => {
      tile?.click();
    });
    expect(openKanaKey.value).toBeNull();
    await vi.waitFor(() => {
      expect(only()?.querySelector('[data-testid="word-card"]')).not.toBeNull();
    });
    expect(only()?.querySelector('h2')?.textContent).toBe(tile?.dataset['word']);

    // From the card to one of its kana: the card has closed, the details are open.
    const cell = only()?.querySelector<HTMLButtonElement>('[data-testid="word-card-kana"]');
    await act(() => {
      cell?.click();
    });
    expect(wordCard.value).toBeNull();
    expect(only()?.querySelector('[data-testid="kana-details"]')).not.toBeNull();

    await act(() => {
      only()?.close();
    });
    expect(openDialogs()).toEqual([]);
    expect(document.activeElement).toBe(opener);
  });
});
