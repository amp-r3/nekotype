// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { ProfilePage } from './profile-page';
import * as learn from '@/entities/learn';
import { initLearn, introduce, keyOf, learnView } from '@/entities/learn';
import { t, loadDictionaryPart } from '@/shared/i18n';
import { initUser } from '@/entities/user';
import { createMemoryDb } from '@/shared/lib';

// The route brings the strings of the screen; here the test does.
await loadDictionaryPart('profile');

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

function button(container: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find((el) =>
    el.textContent.includes(label),
  );
  if (!found) throw new Error(`no button "${label}"`);
  return found;
}

describe('profile page: reset progress', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('also clears the learning state', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const key = keyOf('hiragana', 'あ');
    await initLearn();
    introduce(key);
    expect(learnView.value?.kana.get(key)?.state).toBe('learning');

    render(<ProfilePage />, container);
    await act(() => {
      button(container, t('profile.data.resetAction')).click();
    });
    await act(() => {
      const dialog = container.querySelector('dialog');
      if (dialog === null) throw new Error('no dialog');
      button(dialog, t('reset.action')).click();
    });
    await act(settle);

    expect(container.querySelector('dialog')?.open).toBe(false);
    expect(learnView.value?.kana.get(key)?.state).toBe('locked');
    expect(container.textContent).toContain(t('reset.done'));
  });

  it('asks first, and `cancel` closes the question and clears nothing', async () => {
    const reset = vi.spyOn(learn, 'resetLearning').mockResolvedValue(true);
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<ProfilePage />, container);
    await act(() => {
      button(container, t('profile.data.resetAction')).click();
    });
    const dialog = container.querySelector('dialog');
    if (dialog === null) throw new Error('no dialog');
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain(t('reset.confirm'));
    await act(() => {
      button(dialog, t('reset.cancel')).click();
    });
    expect(dialog.open).toBe(false);
    expect(reset).not.toHaveBeenCalled();
    reset.mockRestore();
  });

  it('says so when the stored log could not be cleared (decision 222)', async () => {
    const reset = vi.spyOn(learn, 'resetLearning').mockResolvedValue(false);
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<ProfilePage />, container);
    await act(() => {
      button(container, t('profile.data.resetAction')).click();
    });
    await act(() => {
      const dialog = container.querySelector('dialog');
      if (dialog === null) throw new Error('no dialog');
      button(dialog, t('reset.action')).click();
    });
    await act(settle);
    expect(container.querySelector('[role="status"].text-miss')?.textContent).toBe(
      t('reset.failed'),
    );
    reset.mockRestore();
  });

  it('is the person first, then sections, with what each setting does, and no range input', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<ProfilePage />, container);
    expect(container.querySelector('h1')?.textContent).toBe(t('page.profile'));
    const order = Array.from(container.querySelectorAll('[data-testid="account-name"], h2'))
      .filter((el) => el.closest('dialog') === null)
      .map((el) => el.textContent);
    expect(order).toEqual([
      t('profile.guest.name'),
      t('profile.learn.title'),
      t('profile.data.title'),
    ]);
    expect(container.textContent).toContain(t('profile.learn.strictnessHint'));
    // The target answer time left the settings (ADR 115): the line is the learner's pace.
    expect(container.querySelector('select')).toBeNull();
    expect(container.querySelector('input[type="range"]')).toBeNull();
    // The labels are lower case.
    expect(t('profile.learn.strictness')).toBe('learning strictness');
    expect(t('profile.data.reset')).toBe('reset progress');
  });
});

describe('profile page: the guest and the signed-in user', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('shows a guest where the progress lives, what signing in gives and the two buttons (decision 191)', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    await initUser(createMemoryDb(), 'nekotype.pages.dev');
    render(<ProfilePage />, container);
    await act(settle);
    expect(container.querySelector('[data-testid="cat-mark"]')).not.toBeNull();
    expect(container.textContent).toContain(t('profile.guest.where'));
    expect(container.textContent).toContain(t('profile.guest.why'));
    button(container, t('profile.account.google'));
    button(container, t('profile.account.github'));
    expect(container.textContent).toContain(t('profile.data.reset'));
  });

  it('offers nothing to press on a preview (D20)', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    await initUser(createMemoryDb(), 'abc123.nekotype.pages.dev');
    render(<ProfilePage />, container);
    await act(settle);
    expect(container.textContent).toContain(t('profile.guest.where'));
    expect(container.textContent).not.toContain(t('profile.guest.why'));
    expect(container.textContent).not.toContain(t('profile.account.google'));
    expect(container.textContent).not.toContain(t('profile.account.github'));
  });

  it.each([false, true])(
    'hides reset progress from a signed-in user (expired session: %s, A33)',
    async (expired) => {
      container = document.createElement('div');
      document.body.appendChild(container);
      const db = createMemoryDb();
      await db.put('meta', 'userId', 'user-1');
      if (expired) await db.put('meta', 'sessionExpired', true);
      await initUser(db, 'nekotype.pages.dev');
      render(<ProfilePage />, container);
      await act(settle);
      expect(container.textContent).not.toContain(t('profile.data.reset'));
      expect(container.textContent).not.toContain(t('profile.guest.where'));
    },
  );

  it('loads the account around the learning section for a signed-in user', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const db = createMemoryDb();
    await db.put('meta', 'userId', 'user-1');
    await initUser(db);
    render(<ProfilePage />, container);
    await vi.waitFor(() => {
      expect(container.textContent).toContain(t('profile.account.title'));
    });
    const headings = Array.from(container.querySelectorAll('h2')).filter(
      (heading) => heading.closest('dialog') === null,
    );
    expect(headings.map((heading) => heading.textContent)).toEqual([
      t('profile.learn.title'),
      t('profile.account.title'),
    ]);
  });
});
