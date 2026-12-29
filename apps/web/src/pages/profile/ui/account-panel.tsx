import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { Button, Dialog, Notice } from '@/shared/ui';
import { beginSignIn, sessionExpired, storedProfile } from '@/entities/user';
import {
  deleteAccount,
  prepareSignOut,
  readProfile,
  signOut,
  syncOnline,
  syncStatus,
} from '@/features/sync';
import type { Profile, SyncStatus } from '@/features/sync';
import { Section, SettingRow, YouBlock } from './parts';

const STATUS_KEYS = {
  synced: 'profile.sync.synced',
  pending: 'profile.sync.pending',
  offline: 'profile.sync.offline',
  expired: 'profile.sync.expired',
  blocked: 'profile.sync.blocked',
} as const satisfies Record<SyncStatus, string>;

// The name line: the display name, else the email, else "account" (design decision 123).
function nameOf(user: Profile | null): string {
  return user?.displayName ?? user?.email ?? t('profile.account.noName');
}

// Whether sign-out may run now: an expired session signs out offline, a valid one needs a connection.
function accountState(): {
  readonly expired: boolean;
  readonly needsConnection: boolean;
} {
  const expired = sessionExpired.value;
  return { expired, needsConnection: !expired && !syncOnline.value };
}

/** Sign-out in progress: owned by the page, so it disables delete in the other part as well. */
export interface SignOutBusy {
  readonly busy: boolean;
  readonly setBusy: (busy: boolean) => void;
}

/**
 * The top of a signed-in user's profile, in the lazy chunk with the sync engine: the "you" block —
 * the name, the provider and the sync status (with `sign in again` while the session is expired),
 * and sign-out, which needs a connection unless the session has expired (design decisions 121–123,
 * 190). The learning section follows it outside the chunk, then `AccountDanger`.
 */
export function AccountYou({ busy, setBusy }: SignOutBusy): JSX.Element {
  const status = syncStatus.value;
  const user = readProfile(storedProfile.value);
  const { needsConnection } = accountState();
  const [loss, setLoss] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  // A storage that fails is a failure as well: the dialog cannot be closed while `busy`, so `busy`
  // must always end.
  const finish = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    const done = await signOut().catch(() => false);
    // On success the page turns to the guest's; a failure is said in the dialog, when it is open.
    if (!done) {
      setBusy(false);
      setFailed(true);
      return;
    }
    setLoss(false);
  };

  const start = async (): Promise<void> => {
    setBusy(true);
    // What is unsent is not known: signing out could lose it without a word.
    const unsent = await prepareSignOut().catch(() => null);
    if (unsent === false) {
      await finish();
      return;
    }
    setBusy(false);
    setFailed(false);
    setLoss(unsent === true);
  };

  return (
    <>
      <YouBlock
        name={nameOf(user)}
        aside={
          <Button
            variant="secondary"
            className="flex-none"
            disabled={busy || needsConnection}
            onClick={() => {
              void start();
            }}
          >
            {t('profile.account.signOut')}
          </Button>
        }
      >
        {/* The provider and the sync status: one line that wraps by words; the button of an
            expired session follows it, under it on a phone. */}
        <div className="text-ui-label text-fur-dim" data-testid="sync-line">
          {user !== null && (
            <span>
              {t(
                user.provider === 'google'
                  ? 'profile.account.viaGoogle'
                  : 'profile.account.viaGithub',
              )}
              {' · '}
            </span>
          )}
          <Notice inline tone={status === 'blocked' ? 'miss' : undefined}>
            {t(STATUS_KEYS[status])}
          </Notice>
          {/* Sign out is disabled offline; when another status hides "offline", say why. */}
          {needsConnection && status !== 'offline' && (
            <span data-testid="sign-out-reason">
              {' · '}
              {t('profile.account.needsConnection')}
            </span>
          )}
          {status === 'expired' && user !== null && (
            <Button
              variant="secondary"
              size="sm"
              className="ml-2 align-middle max-sm:mt-2 max-sm:ml-0 max-sm:flex"
              onClick={() => {
                void beginSignIn(user.provider);
              }}
            >
              {t('profile.account.signInAgain')}
            </Button>
          )}
        </div>
      </YouBlock>

      <Dialog
        open={loss}
        onClose={
          busy
            ? undefined
            : () => {
                setLoss(false);
              }
        }
        title={t('signOut.title')}
        closeLabel={t('signOut.cancel')}
        initialFocusRef={cancelRef}
        // The line is always there, so a failure never changes the dialog's height (decision 127).
        note={
          <Notice reserve tone={failed ? 'miss' : undefined}>
            {failed ? t('signOut.failed') : null}
          </Notice>
        }
        actions={
          <>
            <Button
              variant="text"
              buttonRef={cancelRef}
              disabled={busy}
              onClick={() => {
                setLoss(false);
              }}
            >
              {t('signOut.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                void finish();
              }}
            >
              {busy ? t('signOut.busy') : t('signOut.action')}
            </Button>
          </>
        }
      >
        <p className="text-fur-dim text-ui-body">{t('signOut.progress')}</p>
      </Dialog>
    </>
  );
}

/**
 * The bottom of a signed-in user's profile: `Account` with account deletion, which needs a valid
 * session and a connection, and is disabled while sign-out runs (design decisions 121, 190).
 */
export function AccountDanger({ busy }: { readonly busy: boolean }): JSX.Element {
  const { expired, needsConnection } = accountState();
  const [deleting, setDeleting] = useState(false);
  const [word, setWord] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const deleteCancelRef = useRef<HTMLButtonElement | null>(null);
  const wordMatches = word.trim().toLowerCase() === t('delete.word');

  const openDelete = (): void => {
    setWord('');
    setDeleteFailed(false);
    setDeleting(true);
  };

  const confirmDelete = async (): Promise<void> => {
    setDeleteBusy(true);
    setDeleteFailed(false);
    const done = await deleteAccount().catch(() => false);
    // On success the page turns to the guest's; a failure keeps the typed word.
    if (!done) {
      setDeleteBusy(false);
      setDeleteFailed(true);
      return;
    }
    setDeleting(false);
  };

  // The reason delete is disabled, in its reserved line; sign out's is the status beside it:
  // "offline", or the needs-connection line when another status shows (design decisions 121, 190).
  const caption = expired
    ? t('profile.account.signInToDelete')
    : needsConnection
      ? t('profile.account.needsConnection')
      : '';

  return (
    <>
      <Section title={t('profile.account.title')}>
        <SettingRow label={t('profile.account.delete')} hint={t('delete.text')} note={caption}>
          <Button
            variant="danger"
            disabled={busy || needsConnection || expired}
            onClick={openDelete}
          >
            {t('profile.account.deleteAction')}
          </Button>
        </SettingRow>
      </Section>

      <Dialog
        open={deleting}
        onClose={
          deleteBusy
            ? undefined
            : () => {
                setDeleting(false);
              }
        }
        title={t('delete.title')}
        closeLabel={t('signOut.cancel')}
        initialFocusRef={deleteCancelRef}
        // The line is always there, so a failure never changes the dialog's height (decision 127).
        note={
          <Notice reserve tone={deleteFailed ? 'miss' : undefined}>
            {deleteFailed ? t('delete.failed') : null}
          </Notice>
        }
        actions={
          <>
            <Button
              variant="text"
              buttonRef={deleteCancelRef}
              disabled={deleteBusy}
              onClick={() => {
                setDeleting(false);
              }}
            >
              {t('delete.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={deleteBusy || !wordMatches}
              onClick={() => {
                void confirmDelete();
              }}
            >
              {deleteBusy ? t('delete.busy') : t('delete.action')}
            </Button>
          </>
        }
      >
        <p className="text-fur-dim text-ui-body">{t('delete.text')}</p>
        <label className="flex flex-col gap-2">
          <span className="text-ui-label text-fur-dim">{t('delete.label')}</span>
          <input
            type="text"
            value={word}
            disabled={deleteBusy}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellcheck={false}
            placeholder={t('delete.word')}
            data-testid="delete-word"
            onInput={(event) => {
              setWord(event.currentTarget.value);
            }}
            className="bg-bg text-ui-body text-fur caret-eye placeholder:text-fur-dim disabled:text-fur-faint h-control pointer-coarse:min-h-touch-min disabled:border-line w-full rounded-sm border border-transparent px-3 disabled:bg-transparent"
          />
        </label>
      </Dialog>
    </>
  );
}
