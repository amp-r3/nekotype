// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { canonicalFor, learnView, placementRequest, requestPlacement } from '@/entities/learn';
import { t } from '@/shared/i18n';
import { LearnPage } from './learn-page';

// The placement test from a request (P11 plan, D6, D7): the page opens the session runtime on the
// request's track and runs the test there, to its result.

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

describe('learn page: the placement test', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  const press = (key: string): void => {
    const input = container.querySelector('input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  };

  it('starts a requested test, takes its rows and shows the result after Leave', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<LearnPage />, container);
    await until(container, '[data-testid="home-first"]');

    requestPlacement('hiragana');
    await until(container, '.nk-task--break');
    expect(placementRequest.value).toBeNull();
    expect(container.querySelector('h2')?.textContent).toBe(
      t('test.open.title', { track: t('learn.track.hiragana') }),
    );

    await act(() => {
      press('Enter');
    });
    await until(container, '.nk-word__kana.is-place');
    const tokens = [...container.querySelectorAll('.nk-word__t')].map((token) =>
      token.textContent.trim(),
    );
    expect([...tokens].sort()).toEqual(['あ', 'い', 'う', 'え', 'お'].sort());
    await act(() => {
      for (const kana of tokens) for (const char of canonicalFor(`hiragana:${kana}`)) press(char);
    });
    await act(settle);
    expect(learnView.value?.stats.tested.hiragana).toBe(1);

    const leave = container.querySelector<HTMLButtonElement>('.nk-task__leave');
    expect(leave?.textContent).toBe(t('test.leave'));
    await act(() => {
      leave?.click();
    });
    await until(container, '[data-testid="test-result"]');
    expect(container.querySelector('[data-testid="test-result-start"]')?.textContent).toBe(
      t('test.result.fromRow', { head: 'k' }),
    );

    // The test was left after the vowels: it continues from the k row.
    const more = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === t('test.result.continue', { head: 'k' }),
    );
    await act(() => {
      more?.click();
    });
    await until(container, '.nk-task--break');
    await act(() => {
      press('Enter');
    });
    await until(container, '.nk-word__kana.is-place');
    expect(
      [...container.querySelectorAll('.nk-word__t')]
        .map((token) => token.textContent.trim())
        .sort(),
    ).toEqual(['か', 'き', 'く', 'け', 'こ'].sort());
    // Left before a recorded row: home again, which no longer asks.
    await act(() => {
      container.querySelector<HTMLButtonElement>('.nk-task__leave')?.click();
    });
    await until(container, '[data-testid="home-reason"]');
    expect(container.querySelector('[data-testid="home-first"]')).toBeNull();
  });

  it('keeps a request made during a session until the session is left', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<LearnPage />, container);
    await until(container, '[data-testid="home-reason"]');
    const start = [...container.querySelectorAll('button')].find((button) =>
      button.textContent.includes(t('learn.continue')),
    );
    await act(() => {
      start?.click();
    });
    await until(container, '.nk-task');
    expect(container.querySelector('.nk-task__leave')?.textContent).toBe(t('session.leave'));

    requestPlacement('katakana');
    await act(settle);
    expect(placementRequest.value).not.toBeNull();
    expect(container.querySelector('.nk-task__leave')?.textContent).toBe(t('session.leave'));

    await act(() => {
      container.querySelector<HTMLButtonElement>('.nk-task__leave')?.click();
    });
    await until(container, '.nk-task--break');
    expect(placementRequest.value).toBeNull();
    expect(container.querySelector('h2')?.textContent).toBe(
      t('test.open.title', { track: t('learn.track.katakana') }),
    );
  });

  it('starts a test asked for before the page opened, as "Progress" asks', async () => {
    requestPlacement('katakana');
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<LearnPage />, container);
    await until(container, '.nk-task--break');
    expect(placementRequest.value).toBeNull();
    expect(container.querySelector('h2')?.textContent).toBe(
      t('test.open.title', { track: t('learn.track.katakana') }),
    );
  });
});
