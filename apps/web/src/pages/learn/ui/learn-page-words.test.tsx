// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { WORDS_NEW } from '@nekotype/model';
import type { WordKey } from '@nekotype/shared/types';
import { getDatabase } from '@/shared/lib';
import { introduce, learnView, startWords } from '@/entities/learn';
import { loadWordSet } from '@/entities/prompt';
import { LearnPage } from './learn-page';
import { learnKana, seedLog } from '../lib/test-util';

// The word session through the page (P13 plan, D14), on the real store and the real chunks. The store
// is read once per page load, so the log is seeded before the page first renders: a file of its own,
// and the last test uses up the new words of the day.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const chunk = vi.hoisted(() => ({ broken: false }));
vi.mock('@/entities/prompt/content/words-hiragana.json', async (original) => {
  const actual = await original<{ readonly default: unknown }>();
  return {
    get default() {
      return chunk.broken ? null : actual.default;
    },
  };
});

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

describe('learn page: the word session', () => {
  let container: HTMLDivElement;

  beforeAll(async () => {
    await seedLog(await getDatabase(), Date.now() - 30 * 86_400_000, (store, clock) => {
      for (const kana of 'あいうえおかきくけこさしすせそたちつてと') learnKana(store, clock, kana);
    });
  });

  afterEach(() => {
    chunk.broken = false;
    render(null, container);
    container.remove();
  });

  async function until<T>(find: () => T | null | undefined, what: string): Promise<T> {
    for (let i = 0; i < 100; i += 1) {
      const found = find();
      if (found !== null && found !== undefined) return found;
      await act(settle);
    }
    throw new Error(`no ${what}: ${container.textContent.slice(0, 400)}`);
  }
  const find = (id: string): HTMLElement | null => container.querySelector(`[data-testid="${id}"]`);
  const button = (name: string): HTMLButtonElement | undefined =>
    [...container.querySelectorAll('button')].find((each) => each.textContent.startsWith(name));

  async function mount(): Promise<HTMLButtonElement> {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<LearnPage />, container);
    return until(() => button('learn words'), 'words');
  }

  it('says so when its words do not load, and the next try starts it', async () => {
    chunk.broken = true;
    const learnWords = await mount();
    expect(find('home-learn-numbers')?.textContent).toBe('3 new');
    await act(() => {
      learnWords.click();
    });
    await until(() => button('learn words'), 'home');
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'failed to load. check the connection and try again.',
    );

    chunk.broken = false;
    await act(() => {
      button('learn words')?.click();
    });
    const line = await until(() => find('task-session'), 'session');
    expect(line.textContent).toBe('words · 1 of 3');
    expect(container.querySelector('.nk-task__caption')?.textContent).toBe('new word');
  });

  it('takes the focus to the field inside the click, and Leave goes home', async () => {
    const learnWords = await mount();
    learnWords.focus();
    await act(() => {
      learnWords.click();
      expect(document.activeElement?.tagName).toBe('INPUT');
    });
    await until(() => find('task-session'), 'session');
    await act(() => button('leave session')?.click());
    await until(() => button('learn words'), 'home');
    expect(find('home-learn-numbers')?.textContent).toBe('3 new');
  });

  it('with nothing left to ask, as after a pull, goes home', async () => {
    const learnWords = await mount();
    const { words } = (await loadWordSet()).set;
    const readable = (key: WordKey): boolean =>
      Array.from(key.slice('word:'.length)).every(
        (kana) => learnView.value?.kana.get(`hiragana:${kana}`)?.state === 'learned',
      );
    const keys = words.map(({ key }) => key).filter(readable);
    await act(() => {
      learnWords.click();
      // Another device has introduced the words of the day while the session loads.
      startWords();
      for (const key of keys.slice(0, WORDS_NEW[0])) introduce(key);
    });
    await until(() => find('home-learn-done'), 'home');
    expect(find('home-learn-done')?.textContent).toBe('words: next check tomorrow');
    expect(find('task-session')).toBeNull();
    expect(document.activeElement).toBe(button('continue'));
  });
});
