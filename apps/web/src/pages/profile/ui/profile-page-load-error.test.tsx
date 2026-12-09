// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { t, loadDictionaryPart } from '@/shared/i18n';
import { initUser } from '@/entities/user';
import { createMemoryDb } from '@/shared/lib';

// The account chunk of a signed-in user fails to load.
vi.mock('./account-panel', () => {
  throw new Error('chunk failed');
});

const { ProfilePage } = await import('./profile-page');

await loadDictionaryPart('profile');

describe('profile page: the account chunk fails', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('shows the load error with retry instead of a bare title', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const db = createMemoryDb();
    await db.put('meta', 'userId', 'user-1');
    await initUser(db);
    render(<ProfilePage />, container);
    await vi.waitFor(() => {
      expect(container.textContent).toContain(t('route.loadError'));
    });
    const retry = Array.from(container.querySelectorAll('button')).some((el) =>
      el.textContent.includes(t('route.retry')),
    );
    expect(retry).toBe(true);
    // Learning does not depend on the account chunk: it stays, with its strictness switch.
    const headings = Array.from(container.querySelectorAll('h2')).map((el) => el.textContent);
    expect(headings).toEqual([t('profile.learn.title')]);
    expect(
      container.querySelector(`[aria-label="${t('profile.learn.strictness')}"]`),
    ).not.toBeNull();
  });

  it('shows learning before the account chunk has loaded', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const db = createMemoryDb();
    await db.put('meta', 'userId', 'user-1');
    await initUser(db);
    render(<ProfilePage />, container);
    expect(container.textContent).toContain(t('profile.learn.title'));
    expect(
      container.querySelector(`[aria-label="${t('profile.learn.strictness')}"]`),
    ).not.toBeNull();
  });
});
