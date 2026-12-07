// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { Signal } from '@preact/signals';
import { introduce, recordAnswer } from '@/entities/learn';
import { learnTrack, setTrack } from '@/entities/settings';
import { userId } from '@/entities/user';
import { t } from '@/shared/i18n';
import { currentPath } from '@/shared/lib';
import { key } from '../lib/test-util';
import { LearnPage } from './learn-page';

// The first visit of a track (P11 plan, D7; design decision 179).

// A guest on a host that offers sign-in.
const user = vi.hoisted((): { signedIn: Signal<string | null> | null } => ({ signedIn: null }));
vi.mock('@/entities/user', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const { signal } = await import('@preact/signals');
  user.signedIn = signal<string | null>(null);
  return { ...original, userId: user.signedIn, authAvailable: signal(true) };
});
// A stylesheet never loads in happy-dom: the session runtime would wait for its styles forever.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

async function until(root: HTMLElement, selector: string): Promise<void> {
  for (let i = 0; i < 100 && root.querySelector(selector) === null; i += 1) await act(settle);
  expect(root.querySelector(selector)).not.toBeNull();
}

describe('learn page: the first visit of a track', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
    setTrack('hiragana');
    if (user.signedIn !== null) user.signedIn.value = null;
  });

  async function mount(): Promise<void> {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<LearnPage />, container);
    await until(container, '[data-testid="home-first"]');
  }

  const find = (selector: string): Element | null => container.querySelector(selector);
  const button = (label: string): HTMLButtonElement | undefined =>
    [...container.querySelectorAll('button')].find((el) => el.textContent.startsWith(label));

  it('asks in the place of the action, with the cat and a map for a path', async () => {
    await mount();
    await until(container, '[data-testid="home-block-basic"]');
    expect(find('#home-first-question')?.textContent).toBe(t('learn.first.question.hiragana'));
    expect(find('[data-testid="home-first"] svg')).not.toBeNull();
    expect(find('#home-first-caption')?.textContent).toBe(t('learn.first.about'));
    expect(button(t('learn.continue'))).toBeUndefined();
    expect(document.activeElement).toBe(button(t('learn.first.zero')));
    expect(find('[data-testid="home-forecast"]')).toBeNull();
    expect(find('[aria-current="step"]')).toBeNull();
    expect(find('.nk-home--first')).not.toBeNull();
  });

  it('offers to sign in only while signed out, its link leading to /settings', async () => {
    expect(userId.value).toBeNull();
    await mount();
    const link = find('[data-testid="home-first-signin"] a');
    expect(link?.textContent).toBe(t('learn.first.signInLink'));
    expect(link?.getAttribute('href')).toBe('/settings');
    await act(() => {
      link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(currentPath.value).toBe('/settings');

    await act(() => {
      if (user.signedIn !== null) user.signedIn.value = 'u1';
    });
    expect(find('[data-testid="home-first-signin"]')).toBeNull();
    expect(find('[data-testid="home-first"]')).not.toBeNull();
  });

  it('starts a session with `start from zero`', async () => {
    await mount();
    await act(() => {
      button(t('learn.first.zero'))?.click();
    });
    await until(container, '.nk-task');
    expect(find('.nk-task__leave')?.textContent).toBe(t('learn.session.leave'));
  });

  it('starts the test of the selected track with `take the test`', async () => {
    await mount();
    await act(() => {
      setTrack('katakana');
    });
    await act(() => {
      button(t('learn.first.test'))?.click();
    });
    await until(container, '.nk-task--break');
    expect(find('h2')?.textContent).toBe(
      t('test.open.title', { track: t('learn.track.katakana') }),
    );
    expect(learnTrack.value).toBe('katakana');
  });

  it('asks about katakana without the cat once hiragana has an answer', async () => {
    await mount();
    await act(() => {
      introduce(key('あ'));
      recordAnswer({
        task: 'recall',
        key: key('あ'),
        ok: true,
        keystrokes: [{ t: 700, accepted: true }],
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
      });
    });
    expect(find('[data-testid="home-first"]')).toBeNull();
    await act(() => {
      setTrack('katakana');
    });
    expect(find('#home-first-question')?.textContent).toBe(t('learn.first.question.katakana'));
    expect(find('[data-testid="home-first-signin"]')).toBeNull();
    expect(find('[data-testid="home-first"] svg')).toBeNull();
    expect(find('.nk-home--first')).toBeNull();
  });
});
