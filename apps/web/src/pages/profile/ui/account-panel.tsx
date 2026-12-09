import type { ComponentChildren, JSX } from 'preact';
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

/**
 * The profile of a signed-in user, around the learning section (`children`): a lazy chunk with the
 * sync engine. On top the "you" block — the name, the provider and the sync status (with `sign in
 * again` while the session is expired), and sign-out, which needs a connection unless the session
 * has expired; at the bottom account deletion, which needs a valid session (design decisions
 * 121–123, 190).
 */
export function AccountPanel({ children }: { readonly children: ComponentChildren }): JSX.Element {
  const status = syncStatus.value;
  const user = readProfile(storedProfile.value);
  const expired = sessionExpired.value;
  const needsConnection = !expired && !syncOnline.value;
  const [busy, setBusy] = useState(false);
  const [loss, setLoss] = useState(false);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [word, setWord] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const deleteCancelRef = useRef<HTMLButtonElement | null>(null);
  const wordMatches = word.trim().toLowerCase() === t('delete.word');

  const finish = async (): Promise<void> => {
    setBusy(true);
    const done = await signOut();
    // On success the page turns to the guest's; otherwise the status says why.
    if (!done) setBusy(false);
    setLoss(false);
  };

  const start = async (): Promise<void> => {
    setBusy(true);
    if (await prepareSignOut()) {
      setBusy(false);
      setLoss(true);
      return;
    }
    await finish();
  };

  const openDelete = (): void => {
    setWord('');
    setDeleteFailed(false);
    setDeleting(true);
  };

  const confirmDelete = async (): Promise<void> => {
    setDeleteBusy(true);
    setDeleteFailed(false);
    const done = await deleteAccount();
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

      {children}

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
        open={loss}
        onClose={() => {
          setLoss(false);
        }}
        title={t('signOut.title')}
        closeLabel={t('signOut.cancel')}
        initialFocusRef={cancelRef}
      >
        <p className="text-fur-dim text-ui-body">{t('signOut.progress')}</p>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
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
            {t('signOut.action')}
          </Button>
        </div>
      </Dialog>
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
