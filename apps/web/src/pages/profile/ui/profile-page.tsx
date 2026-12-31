import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Voice } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import type { Strictness } from '@nekotype/engine';
import { Button, Dialog, Notice, ResetIcon, Segmented, Switch } from '@/shared/ui';
import { SoundIcon } from '@/shared/ui/icons';
import { resetLearning } from '@/entities/learn';
import { authAvailable, beginSignIn, userId } from '@/entities/user';
import {
  learnStrictness,
  learnVoice,
  setLearnStrictness,
  setLearnVoice,
  setSoundOn,
  soundOn,
} from '@/entities/settings';
import { Section, SettingRow, YouBlock } from './parts';
import { useVoiceSample } from './use-voice-sample';
import type * as AccountModule from './account-panel';

const VOICES: readonly Voice[] = ['calm', 'male'];

/** A voice by its name, with the speaker that says a press is heard. */
function voiceOption(voice: Voice) {
  const name = t(`profile.learn.voice.${voice}`);
  return {
    value: voice,
    label: name,
    content: (
      <span className="inline-flex items-center gap-1.5">
        <SoundIcon />
        {name}
      </span>
    ),
  };
}

function Learning(): JSX.Element {
  const playSample = useVoiceSample();
  return (
    <Section title={t('profile.learn.title')}>
      <SettingRow label={t('profile.learn.strictness')} hint={t('profile.learn.strictnessHint')}>
        <Segmented<Strictness>
          options={[
            { value: 'learner', label: t('profile.learn.relaxed') },
            { value: 'ime', label: t('profile.learn.strictIme') },
          ]}
          value={learnStrictness.value}
          onChange={setLearnStrictness}
          ariaLabel={t('profile.learn.strictness')}
        />
      </SettingRow>
      <Switch
        label={t('profile.learn.sound')}
        description={t('profile.learn.soundHint')}
        checked={soundOn.value}
        onChange={setSoundOn}
      />
      <SettingRow label={t('profile.learn.voice')} hint={t('profile.learn.voiceHint')}>
        <Segmented<Voice>
          options={VOICES.map(voiceOption)}
          value={learnVoice.value}
          onChange={setLearnVoice}
          onPress={playSample}
          ariaLabel={t('profile.learn.voice')}
        />
      </SettingRow>
    </Section>
  );
}

// A guest: the same block named "guest", where the progress lives and the two sign-in buttons, which
// a preview does not offer (design decision 191, docs/spec/navigation.md). It imports
// `entities/user` only, so the sync chunk stays unloaded.
function GuestYou(): JSX.Element {
  return (
    <YouBlock name={t('profile.guest.name')}>
      <span className="text-ui-label text-fur-dim">{t('profile.guest.where')}</span>
      {authAvailable.value && (
        <div className="mt-3 flex flex-col items-start gap-3">
          <p className="text-fur-dim text-ui-body">{t('profile.guest.why')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                void beginSignIn('google');
              }}
            >
              {t('profile.account.google')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void beginSignIn('github');
              }}
            >
              {t('profile.account.github')}
            </Button>
          </div>
        </div>
      )}
    </YouBlock>
  );
}

// A guest resets progress in this browser, an expired session included (A33); a signed-in user
// cannot reset learning in the MVP (A45).
function GuestData(): JSX.Element {
  const [open, setOpen] = useState(false);
  // What the last reset came to, said under its row until the page is left (decision 222).
  const [done, setDone] = useState<boolean | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  return (
    <Section title={t('profile.data.title')}>
      <SettingRow label={t('profile.data.reset')} hint={t('profile.reset.description')}>
        <Button
          variant="danger"
          onClick={() => {
            setDone(null);
            setOpen(true);
          }}
        >
          <ResetIcon />
          {t('profile.data.resetAction')}
        </Button>
      </SettingRow>
      <Notice reserve tone={done === false ? 'miss' : undefined}>
        {done === null ? null : t(done ? 'reset.done' : 'reset.failed')}
      </Notice>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={t('reset.title')}
        closeLabel={t('dialog.close')}
        initialFocusRef={cancelRef}
      >
        <p className="text-fur-dim text-ui-body">{t('reset.confirm')}</p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            variant="text"
            buttonRef={cancelRef}
            onClick={() => {
              setOpen(false);
            }}
          >
            {t('reset.cancel')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              void resetLearning().then(setDone);
              setOpen(false);
            }}
          >
            {t('reset.action')}
          </Button>
        </div>
      </Dialog>
    </Section>
  );
}

// A signed-in user's account is a chunk of its own, with the sync engine (D17): the "you" block
// above the learning section and the account below it. Learning does not wait for it. Until the
// chunk has loaded the block's place keeps the cat mark's height, so learning barely moves when it
// arrives; if it fails, that place shows the route's notice of a failed load, with retry. Sign-out's
// busy state lives here, so it disables delete in the other part as well.
function SignedIn(): JSX.Element {
  const [account, setAccount] = useState<typeof AccountModule | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    import('./account-panel').then(
      (m) => {
        setAccount(m);
      },
      () => {
        setFailed(true);
      },
    );
  }, [attempt]);
  return (
    <>
      <div className="min-h-12">
        {account !== null ? (
          <account.AccountYou busy={busy} setBusy={setBusy} />
        ) : (
          failed && (
            <Notice
              reserve
              tone="miss"
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFailed(false);
                    setAttempt((n) => n + 1);
                  }}
                >
                  {t('route.retry')}
                </Button>
              }
            >
              {t('route.loadError')}
            </Notice>
          )
        )}
      </div>
      <Learning />
      {account !== null && <account.AccountDanger busy={busy} />}
    </>
  );
}

/**
 * `/profile` (design decisions 189–191): the person first, then learning, the account at the
 * bottom — delete account for a signed-in user, reset progress for a guest.
 */
export function ProfilePage(): JSX.Element {
  return (
    <section className="flex w-full max-w-[640px] flex-col gap-8 sm:gap-12">
      <h1 className="text-ui-title text-fur">{t('page.profile')}</h1>
      {userId.value !== null ? (
        <SignedIn />
      ) : (
        <>
          <GuestYou />
          <Learning />
          <GuestData />
        </>
      )}
    </section>
  );
}
