// @vitest-environment happy-dom
import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { loadDictionaryPart, setLocale, t } from '@/shared/i18n';
import { navigate, setImmersive } from '@/shared/lib';
import type * as Prompt from '@/entities/prompt';
import { setLearnStrictness } from '@/entities/settings';
import { closeWordCard, openWordCard, wordCard } from '../model/open';
import { WordCardHost } from './word-card-host';

// happy-dom would load the file itself.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

/** A test replaces these to fail or to wait. */
const prompt = vi.hoisted(
  (): {
    index: ((track: string) => Promise<unknown>) | null;
    report: (() => Promise<unknown>) | null;
  } => ({ index: null, report: null }),
);
vi.mock('@/entities/prompt', async (original) => {
  const actual = await original<typeof Prompt>();
  return {
    ...actual,
    loadWordIndex: (track: 'hiragana' | 'katakana') =>
      prompt.index === null ? actual.loadWordIndex(track) : prompt.index(track),
    loadReportDialog: () => (prompt.report === null ? actual.loadReportDialog() : prompt.report()),
  };
});

const store = vi.hoisted((): { writes: string[] } => ({ writes: [] }));
vi.mock('@/entities/learn', async (original) => {
  const actual: Record<string, unknown> = await original();
  const { describe: describeState, foldLog } = await import('@nekotype/model');
  const { intro } = await import('@nekotype/model/testing');
  const kana = ['い', 'え', 'う', 'が', 'か', 'こ'] as const;
  const fold = foldLog(
    [
      ...kana.map((k, n) => intro(`hiragana:${k}`, { at: n * 1000, n: n + 1 })),
      intro('word:ありがとう', { at: 10_000, n: 10 }),
      intro('word:バカ', { at: 11_000, n: 11 }),
    ],
    { stats: true },
  );
  const snapshot = fold.snapshot();
  if (snapshot.stats === null) throw new Error('no statistics');
  const write = (name: string) => () => {
    store.writes.push(name);
  };
  return {
    ...actual,
    learnView: signal(describeState(snapshot.state, snapshot.stats)),
    recordAnswer: write('answer'),
    recordTokens: write('tokens'),
    introduce: write('introduce'),
    startSession: write('start'),
    liveModelState: () => fold.state,
    endSession: write('end'),
  };
});

await loadDictionaryPart('details');
// The card imports the mock from two places at once: without this one of them may get the real module.
await import('@/entities/prompt');

const word = (text: string) => ({ track: 'hiragana', id: `w:hiragana:${text}` }) as const;

describe('the word card', () => {
  const container = document.createElement('div');
  const opener = document.createElement('button');
  document.body.append(container, opener);
  const onOpenKana = vi.fn<(key: LearnKanaKey) => void>();

  beforeEach(() => {
    opener.focus();
    void act(() => {
      render(<WordCardHost onOpenKana={onOpenKana} />, container);
    });
  });

  afterEach(async () => {
    setImmersive(false);
    prompt.index = null;
    prompt.report = null;
    onOpenKana.mockClear();
    await act(() => {
      closeWordCard();
    });
    render(null, container);
    await setLocale('en');
  });

  const card = (): HTMLDialogElement | null =>
    container.querySelector<HTMLElement>('[data-testid="word-card"]')?.closest('dialog') ?? null;
  const answer = (): HTMLElement | null =>
    container.querySelector<HTMLElement>('[data-testid="word-card-answer"]');
  const button = (name: string): HTMLButtonElement | undefined =>
    [...container.querySelectorAll('button')].find((item) => item.textContent.startsWith(name));
  const meaning = (): string | null | undefined =>
    container.querySelector('[data-testid="word-card"] [lang="en"]')?.textContent;
  const russian = (): string | null | undefined =>
    container.querySelector('[data-testid="word-card"] p [lang="ru"]')?.textContent;
  const cells = (): HTMLButtonElement[] => [
    ...container.querySelectorAll<HTMLButtonElement>('[data-testid="word-card-kana"]'),
  ];

  async function open(text: string): Promise<void> {
    await act(() => {
      openWordCard(word(text));
    });
    await vi.waitFor(() => {
      expect(card()?.open).toBe(true);
    });
  }
  async function press(target: Element | null | undefined, key: string): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    await act(() => {
      target?.dispatchEvent(event);
    });
    return event;
  }

  it('draws nothing until a word is opened', () => {
    expect(container.innerHTML).toBe('');
  });

  it('opens with the word and its meaning, the reading hidden and its button focused', async () => {
    await open('うがい');
    const title = card()?.querySelector('h2');
    expect(title?.textContent).toBe('うがい');
    expect(title?.querySelector('[lang="ja"]')?.textContent).toBe('うがい');
    expect(card()?.getAttribute('aria-labelledby')).toBe(title?.id);
    expect(answer()).toBeNull();
    expect(card()?.textContent).not.toContain('ugai');
    expect(meaning()).toContain('gargling');
    expect(document.activeElement).toBe(button(t('word.show')));
  });

  it('shows the reading on a click, gives it the focus and leaves the meaning', async () => {
    await open('うがい');
    await act(() => {
      button(t('word.show'))?.click();
    });
    expect(answer()?.textContent).toContain('ugai');
    expect(meaning()).toContain('gargling');
    expect(button(t('word.show'))).toBeUndefined();
    expect(document.activeElement).toBe(answer());
  });

  it('reads the particle at the end of こんにちは as it is said', async () => {
    await open('こんにちは');
    await act(() => {
      button(t('word.show'))?.click();
    });
    expect(answer()?.textContent).toBe('konnichiwa');
  });

  it('reads it the same in strict mode, and has no line about the keys', async () => {
    setLearnStrictness('ime');
    onTestFinished(() => {
      setLearnStrictness('learner');
    });
    await open('こんにちは');
    await act(() => {
      button(t('word.show'))?.click();
    });
    expect(answer()?.textContent).toBe('konnnichiwa');
    expect(card()?.textContent).not.toContain('particle');
  });

  it('shows it on Space anywhere in the card, and Space is then the page’s again', async () => {
    await open('うがい');
    const event = await press(cells()[0], ' ');
    expect(event.defaultPrevented).toBe(true);
    expect(answer()).not.toBeNull();
    expect(onOpenKana).not.toHaveBeenCalled();
    expect((await press(answer(), ' ')).defaultPrevented).toBe(false);
  });

  it('shows it on Space after a click beside the controls, and from ✕', async () => {
    await open('うがい');
    expect((await press(document.body, ' ')).defaultPrevented).toBe(true);
    expect(answer()?.textContent).toContain('ugai');

    await open('いいえ');
    await press(card()?.querySelector('h2 + button'), ' ');
    expect(answer()).not.toBeNull();
    expect(card()?.open).toBe(true);

    // A closed card, still mounted, takes no key of the page.
    await open('うがい');
    await act(() => {
      closeWordCard();
    });
    expect((await press(document.body, ' ')).defaultPrevented).toBe(false);
  });

  it('hides the reading again at every opening, also of the same word', async () => {
    await open('うがい');
    await press(button(t('word.show')), ' ');
    expect(answer()).not.toBeNull();
    await act(() => {
      closeWordCard();
    });
    expect(card()?.open).toBe(false);
    await open('うがい');
    expect(answer()).toBeNull();
  });

  it('lists its kana once each, in reading order, the romaji in their names only once shown', async () => {
    await open('いいえ');
    expect(cells().map((cell) => cell.textContent)).toEqual(['い', 'え']);
    expect(cells()[0]?.getAttribute('aria-label')).toBe('い, learning: details');
    await press(button(t('word.show')), ' ');
    expect(cells()[0]?.getAttribute('aria-label')).toBe('い, i, learning: details');
    await act(() => {
      cells()[1]?.click();
    });
    expect(onOpenKana.mock.calls).toEqual([['hiragana:え']]);
  });

  it('opens nothing from a kana that is locked, as after a reset in another tab', async () => {
    await open('ああ');
    const [cell] = cells();
    expect(cell?.dataset['state']).toBe('locked');
    expect(cell?.getAttribute('aria-disabled')).toBe('true');
    await act(() => {
      cell?.click();
    });
    expect(onOpenKana).not.toHaveBeenCalled();
    expect(card()?.open).toBe(true);
  });

  it('names the rules of a word that needs one, and has no such row for another', async () => {
    await open('かっこ');
    expect(card()?.textContent).toContain(t('word.rules'));
    expect(card()?.textContent).toContain(`っ${t('word.rule.sokuon')}`);
    expect(cells().map((cell) => cell.textContent)).toEqual(['か', 'こ']);
    await act(() => {
      closeWordCard();
    });
    await open('うがい');
    expect(card()?.textContent).not.toContain(t('word.rules'));
  });

  it('gives a word outside the set its translation in Russian, without a mark', async () => {
    await setLocale('ru');
    await open('うがい');
    expect(button('показать чтение')).toBeDefined();
    expect(russian()).toBe('полоскание горла');
    expect(card()?.textContent).not.toContain('англ.');
  });

  it('shows the translation when the language changes on an open card', async () => {
    await open('うがい');
    expect(meaning()).toBe('gargling');
    await act(async () => {
      await setLocale('ru');
    });
    await vi.waitFor(() => {
      expect(russian()).toBe('полоскание горла');
    });
  });

  it('gives a word of the set its own meaning in the language of the interface', async () => {
    await open('ありがとう');
    expect(meaning()).toBe('thank you');
    await act(async () => {
      await setLocale('ru');
    });
    expect(russian()).toBe('спасибо');
    expect(card()?.textContent).not.toContain('англ.');
  });

  const stateRow = (): string | null | undefined =>
    container.querySelector('[data-testid="word-card-state"]')?.textContent;

  it('gives a word of the set its state, and says when it is due', async () => {
    await open('ありがとう');
    expect(stateRow()).toBe(`${t('word.state.learning')} · ${t('word.due')}`);
    expect(card()?.querySelector('[aria-label="0 of 4"]')).not.toBeNull();
  });

  it('says of a word of the set not started only that, and nothing of one outside it', async () => {
    await open('いいえ');
    expect(stateRow()).toBe(t('word.state.todo'));
    await act(() => {
      closeWordCard();
    });
    await open('うがい');
    expect(stateRow()).toBeUndefined();
  });

  it('gives a word of the set its hint in the language of the interface', async () => {
    await open('これ');
    expect(card()?.textContent).toContain('こ is near me, そ near you, あ far from us both');
    await act(async () => {
      await setLocale('ru');
    });
    expect(card()?.textContent).toContain('こ — рядом со мной');
  });

  it('names the other spelling, and on its card the main one with the same state', async () => {
    await open('ばか');
    expect(card()?.textContent).toContain(t('word.same', { word: 'バカ' }));
    const state = stateRow();
    await act(() => {
      closeWordCard();
    });
    await act(() => {
      openWordCard({ track: 'katakana', id: 'w:katakana:バカ' });
    });
    await vi.waitFor(() => {
      expect(card()?.querySelector('h2')?.textContent).toBe('バカ');
    });
    expect(card()?.textContent).toContain(t('word.also', { word: 'ばか' }));
    expect(stateRow()).toBe(state);
  });

  it('closes by ✕ and as Esc does, and gives the focus back to the opener', async () => {
    await open('うがい');
    await act(() => {
      card()
        ?.querySelector<HTMLButtonElement>(`[aria-label="${t('details.close')}"]`)
        ?.click();
    });
    expect(wordCard.value).toBeNull();
    expect(document.activeElement).toBe(opener);

    await open('うがい');
    await act(() => {
      card()?.close();
    });
    expect(wordCard.value).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('closes when the screen changes', async () => {
    await open('うがい');
    await act(() => {
      navigate('/profile');
    });
    expect(card()?.open).toBe(false);
    await act(() => {
      navigate('/');
    });
  });

  it('does not open over a session that started while it loaded', async () => {
    prompt.index = async (track) => {
      const actual = await vi.importActual<typeof Prompt>('@/entities/prompt');
      setImmersive(true);
      return actual.loadWordIndex(track === 'katakana' ? 'katakana' : 'hiragana');
    };
    await act(() => {
      openWordCard(word('うがい'));
    });
    await vi.waitFor(() => {
      expect(wordCard.value).toBeNull();
    });
    expect(card()).toBeNull();
  });

  it('closes the request when the index fails or has no such word, and the next one tries again', async () => {
    prompt.index = () => Promise.reject(new Error('offline'));
    await act(() => {
      openWordCard(word('うがい'));
    });
    await vi.waitFor(() => {
      expect(wordCard.value).toBeNull();
    });
    prompt.index = null;
    await act(() => {
      openWordCard(word('んんん'));
    });
    await vi.waitFor(() => {
      expect(wordCard.value).toBeNull();
    });
    expect(card()).toBeNull();
    await open('うがい');
  });

  it('writes nothing to the log', async () => {
    await open('うがい');
    await press(button(t('word.show')), ' ');
    await act(() => {
      cells()[0]?.click();
    });
    await act(() => {
      closeWordCard();
    });
    expect(store.writes).toEqual([]);
  });

  describe('report a problem', () => {
    const report = (): HTMLDialogElement | null =>
      [...container.querySelectorAll('dialog')].find((dialog) => dialog !== card()) ?? null;

    it('opens the report of this word over the card, and a Space in it is no key of the card', async () => {
      await open('うがい');
      await act(() => {
        button(t('word.report'))?.click();
      });
      await vi.waitFor(() => {
        expect(report()?.open).toBe(true);
      });
      expect(card()?.open).toBe(true);
      expect(report()?.textContent).toContain('うがい');
      expect((await press(report()?.querySelector('textarea'), ' ')).defaultPrevented).toBe(false);
      expect(answer()).toBeNull();
      await act(() => {
        report()?.close();
      });
      expect(card()?.open).toBe(true);
      expect(document.activeElement).toBe(button(t('word.report')));
    });

    it('says so when the dialog does not load, and the next press tries again', async () => {
      prompt.report = () => Promise.reject(new Error('offline'));
      await open('うがい');
      await act(() => {
        button(t('word.report'))?.click();
      });
      await vi.waitFor(() => {
        expect(card()?.querySelector('[role="status"]')?.textContent).toBe(
          t('word.reportNotLoaded'),
        );
      });
      prompt.report = null;
      await act(() => {
        button(t('word.report'))?.click();
      });
      await vi.waitFor(() => {
        expect(report()?.open).toBe(true);
      });
      expect(card()?.querySelector('[role="status"]')).toBeNull();
    });

    it('closes with the card', async () => {
      await open('うがい');
      await act(() => {
        button(t('word.report'))?.click();
      });
      await vi.waitFor(() => {
        expect(report()?.open).toBe(true);
      });
      await act(() => {
        closeWordCard();
      });
      expect(report()?.open).toBe(false);
      expect(document.activeElement).toBe(opener);
    });
  });
});
