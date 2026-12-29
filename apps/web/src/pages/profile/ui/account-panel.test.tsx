// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { loadDictionaryPart, setLocale, t } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { createMemoryDb } from '@/shared/lib';
import { initUser } from '@/entities/user';
import type * as UserModule from '@/entities/user';
import type * as SyncModule from '@/features/sync';
import { deleteAccount, prepareSignOut, signOut, syncOnline, syncStatus } from '@/features/sync';
import type { SyncStatus } from '@/features/sync';
import { AccountDanger, AccountYou } from './account-panel';

// The chunk of the engine is not needed to show the panel: writable signals and spies stand in.
vi.mock('@/features/sync', async (original) => {
  const { signal } = await import('@preact/signals');
  return {
    syncStatus: signal('synced'),
    syncOnline: signal(true),
    prepareSignOut: vi.fn(),
    signOut: vi.fn(),
    deleteAccount: vi.fn(),
    readProfile: (await original<typeof SyncModule>()).readProfile,
  };
});

const beginSignIn = vi.hoisted(() => vi.fn());
vi.mock('@/entities/user', async (original) => ({
  ...(await original<typeof UserModule>()),
  beginSignIn,
}));

await loadDictionaryPart('profile');

const setStatus = (status: SyncStatus): void => {
  Reflect.set(syncStatus, 'value', status);
};
const setOnline = (online: boolean): void => {
  Reflect.set(syncOnline, 'value', online);
};
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

type MetaUser = {
  expired?: boolean;
  profile?: unknown;
};

async function signIn({
  expired = false,
  profile = { displayName: 'shiro', email: 'shiro@example.com', provider: 'github' },
}: MetaUser = {}): Promise<void> {
  const db = createMemoryDb();
  await db.put('meta', 'userId', 'user-1');
  await db.put('meta', 'profile', profile);
  if (expired) await db.put('meta', 'sessionExpired', true);
  await initUser(db, 'nekotype.pages.dev');
}

function button(root: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(root.querySelectorAll('button')).find((el) => el.textContent === label);
  if (!found) throw new Error(`no button "${label}"`);
  return found;
}

// The two parts as the page puts them around the learning section, sharing sign-out's busy state.
function Panel(): JSX.Element {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <AccountYou busy={busy} setBusy={setBusy} />
      <p data-testid="learning">learning</p>
      <AccountDanger busy={busy} />
    </>
  );
}

describe('AccountYou and AccountDanger', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const show = async (): Promise<void> => {
    await act(() => {
      render(<Panel />, container);
    });
  };
  beforeEach(async () => {
    setStatus('synced');
    setOnline(true);
    vi.mocked(prepareSignOut).mockReset();
    vi.mocked(signOut).mockReset();
    vi.mocked(deleteAccount).mockReset();
    beginSignIn.mockReset();
    await signIn();
  });
  afterEach(async () => {
    render(null, container);
    await setLocale('en');
  });

  it.each<[SyncStatus, TranslationKey]>([
    ['synced', 'profile.sync.synced'],
    ['pending', 'profile.sync.pending'],
    ['offline', 'profile.sync.offline'],
    ['expired', 'profile.sync.expired'],
    ['blocked', 'profile.sync.blocked'],
  ])('shows the %s status', async (status, key) => {
    setStatus(status);
    await show();
    expect(container.textContent).toContain(t(key));
    expect(container.textContent).toContain(t('profile.account.title'));
  });

  it('follows the status while it is shown', async () => {
    setStatus('pending');
    await show();
    await act(() => {
      setStatus('synced');
    });
    expect(container.textContent).toContain(t('profile.sync.synced'));
  });

  it('frames the learning section: the "you" block above it, the account below (decision 190)', async () => {
    await show();
    const order = Array.from(
      container.querySelectorAll('[data-testid="account-name"], [data-testid="learning"], h2'),
    )
      .filter((el) => el.closest('dialog') === null)
      .map((el) => el.textContent);
    expect(order).toEqual(['shiro', 'learning', t('profile.account.title')]);
  });

  it('shows the profile: the name, then the provider and the status on one line', async () => {
    await show();
    expect(container.querySelector('[data-testid="account-name"]')?.textContent).toBe('shiro');
    expect(container.querySelector('[data-testid="sync-line"]')?.textContent).toBe(
      `${t('profile.account.viaGithub')} · ${t('profile.sync.synced')}`,
    );
    expect(container.querySelector('[data-testid="cat-mark"]')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('names the account by its email without a display name, and "account" without both', async () => {
    await signIn({ profile: { displayName: null, email: 'a@example.com', provider: 'google' } });
    await show();
    expect(container.querySelector('[data-testid="account-name"]')?.textContent).toBe(
      'a@example.com',
    );
    expect(container.textContent).toContain(t('profile.account.viaGoogle'));

    await signIn({ profile: { displayName: null, email: null, provider: 'google' } });
    await show();
    expect(container.querySelector('[data-testid="account-name"]')?.textContent).toBe(
      t('profile.account.noName'),
    );
  });

  it('offers sign in again with the same provider while the session is expired', async () => {
    await signIn({ expired: true });
    setStatus('expired');
    await show();
    await act(() => {
      button(container, t('profile.account.signInAgain')).click();
    });
    expect(beginSignIn).toHaveBeenCalledWith('github');
  });

  it('disables sign-out offline: the status beside it says why', async () => {
    setOnline(false);
    setStatus('offline');
    await show();
    expect(button(container, t('profile.account.signOut')).disabled).toBe(true);
    expect(container.querySelector('[data-testid="sync-line"]')?.textContent).toContain(
      t('profile.sync.offline'),
    );
  });

  it('says sign-out needs a connection when another status hides "offline"', async () => {
    setOnline(false);
    setStatus('blocked');
    await show();
    expect(button(container, t('profile.account.signOut')).disabled).toBe(true);
    const line = container.querySelector('[data-testid="sync-line"]')?.textContent;
    expect(line).toContain(t('profile.sync.blocked'));
    expect(line).toContain(t('profile.account.needsConnection'));
  });

  it('adds no needs-connection line beside the "offline" status', async () => {
    setOnline(false);
    setStatus('offline');
    await show();
    expect(container.querySelector('[data-testid="sign-out-reason"]')).toBeNull();
  });

  it('lets an expired session sign out offline: the server has no session left', async () => {
    await signIn({ expired: true });
    setOnline(false);
    setStatus('expired');
    await show();
    expect(button(container, t('profile.account.signOut')).disabled).toBe(false);
    expect(container.textContent).not.toContain(t('profile.account.needsConnection'));
  });

  it('signs out without a dialog when nothing is unsent', async () => {
    vi.mocked(prepareSignOut).mockResolvedValue(false);
    vi.mocked(signOut).mockResolvedValue(true);
    await show();
    await act(async () => {
      button(container, t('profile.account.signOut')).click();
      await settle();
    });
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(container.querySelector('dialog[open]')).toBeNull();
  });

  it.each<[string, string]>([['Some progress has not been sent yet.', 'Часть прогресса']])(
    'asks first when progress is unsent: %s',
    async (en, ru) => {
      vi.mocked(prepareSignOut).mockResolvedValue(true);
      vi.mocked(signOut).mockResolvedValue(true);
      await show();
      await act(async () => {
        button(container, t('profile.account.signOut')).click();
        await settle();
      });
      const dialog = container.querySelector('dialog');
      if (dialog === null) throw new Error('no dialog');
      expect(dialog.open).toBe(true);
      expect(dialog.textContent).toContain(en);
      expect(signOut).not.toHaveBeenCalled();

      await act(async () => {
        await setLocale('ru');
        await loadDictionaryPart('profile');
      });
      expect(dialog.textContent).toContain(ru);
    },
  );

  it('keeps everything when the dialog is cancelled, and signs out when confirmed', async () => {
    vi.mocked(prepareSignOut).mockResolvedValue(true);
    vi.mocked(signOut).mockResolvedValue(true);
    await show();
    const open = async (): Promise<HTMLDialogElement> => {
      await act(async () => {
        button(container, t('profile.account.signOut')).click();
        await settle();
      });
      const dialog = container.querySelector('dialog');
      if (dialog === null) throw new Error('no dialog');
      return dialog;
    };

    let dialog = await open();
    await act(() => {
      button(dialog, t('signOut.cancel')).click();
    });
    expect(dialog.open).toBe(false);
    expect(signOut).not.toHaveBeenCalled();

    dialog = await open();
    await act(async () => {
      button(dialog, t('signOut.action')).click();
      await settle();
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  describe('while the sign-out of the dialog runs', () => {
    let finish: (done: boolean) => void = () => undefined;
    let fail: (reason: Error) => void = () => undefined;

    /** The dialog about unsent progress, its `sign out` pressed and the request still running. */
    const confirmed = async (): Promise<HTMLDialogElement> => {
      vi.mocked(prepareSignOut).mockResolvedValue(true);
      vi.mocked(signOut).mockImplementation(
        () =>
          new Promise<boolean>((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      await show();
      await act(async () => {
        button(container, t('profile.account.signOut')).click();
        await settle();
      });
      const dialog = container.querySelector('dialog');
      if (dialog === null) throw new Error('no dialog');
      await act(() => {
        button(dialog, t('signOut.action')).click();
      });
      return dialog;
    };

    it('cannot be closed and says what goes on', async () => {
      const dialog = await confirmed();
      expect(button(dialog, t('signOut.busy')).disabled).toBe(true);
      expect(button(dialog, t('signOut.cancel')).disabled).toBe(true);
      expect(dialog.querySelector(`[aria-label="${t('signOut.cancel')}"]`)).toBeNull();
      const escape = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(escape);
      expect(escape.defaultPrevented).toBe(true);
      // The backdrop: a click on the dialog's own element.
      await act(() => {
        dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(dialog.open).toBe(true);

      await act(async () => {
        finish(true);
        await settle();
      });
      expect(dialog.open).toBe(false);
    });

    it.each<[string, () => void]>([
      [
        'the server did not answer',
        () => {
          finish(false);
        },
      ],
      [
        'the device could not be cleared',
        () => {
          fail(new Error('storage'));
        },
      ],
    ])('stays open with the failure and lets the user try again: %s', async (_, end) => {
      const dialog = await confirmed();
      // The line of the failure is there before it, so the height does not change.
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe('');
      await act(async () => {
        end();
        await settle();
      });
      expect(dialog.open).toBe(true);
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe(t('signOut.failed'));
      expect(button(dialog, t('signOut.cancel')).disabled).toBe(false);

      await act(() => {
        button(dialog, t('signOut.action')).click();
      });
      expect(signOut).toHaveBeenCalledTimes(2);
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe('');
      await act(async () => {
        finish(false);
        await settle();
      });

      // Closed and opened again, the dialog asks anew.
      await act(() => {
        button(dialog, t('signOut.cancel')).click();
      });
      expect(dialog.open).toBe(false);
      await act(async () => {
        button(container, t('profile.account.signOut')).click();
        await settle();
      });
      expect(dialog.open).toBe(true);
      expect(dialog.querySelector('[role="status"]')?.textContent).toBe('');
    });
  });

  it('enables sign-out again when what is unsent could not be read', async () => {
    vi.mocked(prepareSignOut).mockRejectedValue(new Error('storage'));
    await show();
    await act(async () => {
      button(container, t('profile.account.signOut')).click();
      await settle();
    });
    expect(signOut).not.toHaveBeenCalled();
    expect(container.querySelector('dialog[open]')).toBeNull();
    expect(button(container, t('profile.account.signOut')).disabled).toBe(false);
  });

  it('enables sign-out again when the server could not be reached', async () => {
    vi.mocked(prepareSignOut).mockResolvedValue(false);
    vi.mocked(signOut).mockResolvedValue(false);
    await show();
    await act(async () => {
      button(container, t('profile.account.signOut')).click();
      await settle();
    });
    expect(button(container, t('profile.account.signOut')).disabled).toBe(false);
  });

  it('disables delete in the other part while sign-out runs', async () => {
    vi.mocked(prepareSignOut).mockResolvedValue(false);
    let finish: (done: boolean) => void = () => undefined;
    vi.mocked(signOut).mockReturnValue(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
    );
    await show();
    expect(button(container, t('profile.account.deleteAction')).disabled).toBe(false);
    await act(async () => {
      button(container, t('profile.account.signOut')).click();
      await settle();
    });
    expect(button(container, t('profile.account.deleteAction')).disabled).toBe(true);
    await act(async () => {
      finish(false);
      await settle();
    });
    expect(button(container, t('profile.account.deleteAction')).disabled).toBe(false);
  });

  describe('delete account', () => {
    const deleteDialog = (): HTMLDialogElement => {
      const found = Array.from(container.querySelectorAll('dialog')).find((el) =>
        el.textContent.includes(t('delete.title')),
      );
      if (found === undefined) throw new Error('no delete dialog');
      return found;
    };
    const type = async (dialog: HTMLElement, value: string): Promise<void> => {
      const field = dialog.querySelector('input');
      if (field === null) throw new Error('no field');
      await act(() => {
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    const openDialog = async (): Promise<HTMLDialogElement> => {
      await show();
      await act(() => {
        button(container, t('profile.account.deleteAction')).click();
      });
      return deleteDialog();
    };

    const note = (): string | undefined =>
      container.querySelector('[data-testid="row-note"]')?.textContent;

    it('is a row of its own, its reason line reserved while there is nothing to say', async () => {
      await show();
      expect(container.textContent).toContain(t('profile.account.delete'));
      expect(container.textContent).toContain(t('delete.text'));
      expect(button(container, t('profile.account.deleteAction')).disabled).toBe(false);
      expect(note()).toBe('');
    });

    it('disables the button offline and with an expired session, and says why', async () => {
      setOnline(false);
      setStatus('offline');
      await show();
      expect(button(container, t('profile.account.deleteAction')).disabled).toBe(true);
      expect(note()).toBe(t('profile.account.needsConnection'));

      await signIn({ expired: true });
      setOnline(false);
      setStatus('expired');
      await show();
      expect(button(container, t('profile.account.deleteAction')).disabled).toBe(true);
      expect(note()).toBe(t('profile.account.signInToDelete'));
    });

    it('keeps the action disabled until the word is typed', async () => {
      const dialog = await openDialog();
      const action = button(dialog, t('delete.action'));
      expect(dialog.open).toBe(true);
      expect(action.disabled).toBe(true);

      await type(dialog, 'delet');
      expect(action.disabled).toBe(true);
      await type(dialog, ' Delete ');
      expect(action.disabled).toBe(false);
      expect(deleteAccount).not.toHaveBeenCalled();
    });

    it('says what is deleted, shows the word in the field and reserves the notice line', async () => {
      const dialog = await openDialog();
      expect(dialog.textContent).toContain(t('delete.text'));
      expect(dialog.querySelector('input')?.placeholder).toBe(t('delete.word'));
      // The line is there before any failure, so a message never changes the height (decision 127).
      const line = dialog.querySelector('[role="status"]');
      expect(line).not.toBeNull();
      expect(line?.textContent).toBe('');
    });

    it('asks for the word of the current language', async () => {
      await setLocale('ru');
      await loadDictionaryPart('profile');
      const dialog = await openDialog();
      await type(dialog, 'delete');
      expect(button(dialog, t('delete.action')).disabled).toBe(true);
      await type(dialog, 'удалить');
      expect(button(dialog, t('delete.action')).disabled).toBe(false);
    });

    it('cancels without a request', async () => {
      const dialog = await openDialog();
      await type(dialog, 'delete');
      await act(() => {
        button(dialog, t('delete.cancel')).click();
      });
      expect(dialog.open).toBe(false);
      expect(deleteAccount).not.toHaveBeenCalled();
    });

    it('cannot be closed while the request runs and shows the progress', async () => {
      let finish: (done: boolean) => void = () => {};
      vi.mocked(deleteAccount).mockReturnValue(
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
      );
      const dialog = await openDialog();
      await type(dialog, 'delete');
      await act(() => {
        button(dialog, t('delete.action')).click();
      });

      expect(button(dialog, t('delete.busy')).disabled).toBe(true);
      expect(button(dialog, t('delete.cancel')).disabled).toBe(true);
      expect(dialog.querySelector('input')?.disabled).toBe(true);
      expect(dialog.querySelector(`[aria-label="${t('signOut.cancel')}"]`)).toBeNull();
      const escape = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(escape);
      expect(escape.defaultPrevented).toBe(true);

      await act(async () => {
        finish(true);
        await settle();
      });
    });

    it.each<[string, () => Promise<boolean>]>([
      ['the server did not confirm', () => Promise.resolve(false)],
      ['the device could not be cleared', () => Promise.reject(new Error('storage'))],
    ])('shows the failure, keeps the word and lets the user try again: %s', async (_, first) => {
      vi.mocked(deleteAccount).mockImplementationOnce(first).mockResolvedValueOnce(true);
      const dialog = await openDialog();
      await type(dialog, 'delete');
      await act(async () => {
        button(dialog, t('delete.action')).click();
        await settle();
      });

      expect(dialog.open).toBe(true);
      expect(dialog.textContent).toContain(t('delete.failed'));
      expect(dialog.querySelector('input')?.value).toBe('delete');
      const again = button(dialog, t('delete.action'));
      expect(again.disabled).toBe(false);

      await act(async () => {
        again.click();
        await settle();
      });
      expect(deleteAccount).toHaveBeenCalledTimes(2);
      expect(dialog.open).toBe(false);
    });
  });
});
