// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { canonicalFor, requestPlacement } from '@/entities/learn';
import { navigate, startRouter } from '@/shared/lib';
import { t } from '@/shared/i18n';
import { LearnPage } from './learn-page';

// "Back" on the learning page (P16 plan, D12): it closes what is on top, as the screen's own
// button does. The history of a real browser is in the e2e `back.spec.ts`.

// A stylesheet never loads in happy-dom: the session runtime would wait for its styles forever.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

async function until(root: HTMLElement, selector: string): Promise<Element> {
  for (let i = 0; i < 100; i += 1) {
    const found = root.querySelector(selector);
    if (found !== null) return found;
    await act(settle);
  }
  throw new Error(`no ${selector}`);
}

/** "Back" from the layer's entry, then the router's return to it (`history.go` does nothing here). */
function back(): void {
  const state: unknown = window.history.state;
  window.history.replaceState({ at: 0, layer: false }, '', '/');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.history.replaceState(state, '', '/');
  window.dispatchEvent(new PopStateEvent('popstate'));
}

describe('learn page: "Back"', () => {
  let container: HTMLDivElement;
  let stop: () => void;

  beforeAll(() => {
    window.history.replaceState(null, '', '/');
    stop = startRouter();
    vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
  });

  afterAll(() => {
    stop();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  function mount(): void {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<LearnPage />, container);
  }

  const press = (key: string): void => {
    const input = container.querySelector('input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  };

  async function typeRow(): Promise<void> {
    await act(() => {
      press('Enter');
    });
    await until(container, '.nk-word__kana.is-place');
    const tokens = [...container.querySelectorAll('.nk-word__t')].map((token) =>
      token.textContent.trim(),
    );
    await act(() => {
      for (const kana of tokens) for (const char of canonicalFor(`hiragana:${kana}`)) press(char);
    });
    await act(settle);
  }

  it('leaves a test as its button does: the home before a recorded row, its result after one', async () => {
    mount();
    await until(container, '[data-testid="home-first"]');
    requestPlacement('hiragana');
    await until(container, '.nk-task--break');
    expect(window.history.state).toEqual({ at: 1, layer: true });

    // Nothing recorded: home again.
    await act(() => {
      back();
    });
    await until(container, '[data-testid="home-first"]');
    expect(container.querySelector('.nk-task')).toBeNull();

    requestPlacement('hiragana');
    await until(container, '.nk-task--break');
    await typeRow();
    await act(() => {
      back();
    });
    await until(container, '[data-testid="test-result"]');

    // The result is an end screen: "Back" gives the home.
    await act(() => {
      back();
    });
    await until(container, '[data-testid="home-reason"]');
    expect(container.querySelector('[data-testid="test-result"]')).toBeNull();
  });

  it('the link `learn` leads from an end screen to the home', async () => {
    mount();
    await until(container, '[data-testid="home-reason"]');
    // The test continues from the k row.
    requestPlacement('hiragana');
    await until(container, '.nk-task--break');
    await typeRow();
    await act(() => {
      container.querySelector<HTMLButtonElement>('.nk-task__leave')?.click();
    });
    await until(container, '[data-testid="test-result"]');
    const length = window.history.length;
    await act(() => {
      navigate('/');
    });
    await until(container, '[data-testid="home-reason"]');
    expect(window.history.length).toBe(length);
  });

  it('leaves a session as its button does', async () => {
    mount();
    await until(container, '[data-testid="home-reason"]');
    const start = [...container.querySelectorAll('button')].find((button) =>
      button.textContent.includes(t('learn.continue')),
    );
    await act(() => {
      start?.click();
    });
    await until(container, '.nk-task');
    await act(() => {
      back();
    });
    await until(container, '[data-testid="home-reason"]');
    expect(container.querySelector('.nk-task')).toBeNull();
  });
});
