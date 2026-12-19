import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { computed } from '@preact/signals';
import { t, tPluralParts } from '@/shared/i18n';
import { Button, Notice, Parts, Segmented } from '@/shared/ui';
import { databaseMode, defaultClock, defaultScheduler, useMediaQuery } from '@/shared/lib';
import { learnTrack, setTrack } from '@/entities/settings';
import type { LearnTrack } from '@/entities/settings';
import {
  insights,
  learnStatus,
  learnView,
  reasonAt,
  refreshOutline,
  requestInsights,
  requestPlacement,
  retryLearn,
} from '@/entities/learn';
import { authAvailable, authError, signInCheck, userId } from '@/entities/user';
import { openKanaDetails } from '@/features/kana-details';
import { createHomeModel } from '../../model/home';
import type { HomeModel } from '../../model/home';
import { HomeAction } from './home-action';
import { FirstVisit } from './first-visit';
import { loadHomePanels } from '../../home-loader';
import type { HomePanels } from '../../home-loader';

// Until a returning sign-in is settled nothing of either account is shown (design decision 118).
const ready = computed(() => signInCheck.value === 'idle' && learnStatus.value === 'ready');

function newModel(): HomeModel {
  return createHomeModel({
    track: learnTrack,
    view: learnView,
    ready,
    reasonAt,
    requestInsights,
    refreshOutline,
    clock: defaultClock,
    scheduler: defaultScheduler,
    visibility: {
      onVisible: (listener) => {
        const onChange = (): void => {
          if (document.visibilityState === 'visible') listener();
        };
        document.addEventListener('visibilitychange', onChange);
        return () => {
          document.removeEventListener('visibilitychange', onChange);
        };
      },
    },
  });
}

export type HomeScreenProps = {
  /** The session code failed to load. */
  readonly loadFailed: boolean;
  /** Continue: a learning session, or again the test that failed to load. */
  readonly onStart: () => void;
  /** `start from zero` of the first visit: always a learning session. */
  readonly onStartSession: () => void;
  /** `read words`: a reading session, with nothing to do. */
  readonly onRead: () => void;
};

// The learning home, `/` (docs/spec/learning-home.md, "`/` screen"; design decisions 140–145, 179): what
// the next session does and why, the path and its forecast, and what got stronger since the last one.
// On the first visit of a track the question of the placement test stands in the action's place.
// It exists only while the home is shown: its page model plans and asks for the insights, and
// nothing of that runs during a session.
export function HomeScreen({
  loadFailed,
  onStart,
  onStartSession,
  onRead,
}: HomeScreenProps): JSX.Element {
  const [model, setModel] = useState<HomeModel | null>(null);
  const [panels, setPanels] = useState<HomePanels | null>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const suggestRef = useRef<HTMLButtonElement>(null);
  // The DOM follows the screen at its width, so Tab goes the way the eye does (design decision 153).
  const desktop = useMediaQuery('(min-width: 640px)');

  useEffect(() => {
    const created = newModel();
    setModel(created);
    return () => {
      created.dispose();
    };
  }, []);

  // The path, the forecast and "since the last session" are a chunk of their own: they come while
  // the model loads, and a failed load leaves their places empty (the next visit tries again).
  useEffect(() => {
    void loadHomePanels().then(setPanels, () => undefined);
  }, []);

  const status = signInCheck.value === 'idle' ? learnStatus.value : 'loading';
  const track = learnTrack.value;
  const view = learnView.value;
  const reason = model?.reason.value ?? null;
  const canStart = model?.canStart.value ?? false;
  const mine = insights.value?.track === track ? insights.value : null;

  // `continue` takes the focus when the screen is ready, so Enter starts the session (design 32);
  // with nothing to do the katakana suggestion, now the primary action, takes it.
  const suggest = model?.suggestKatakana.value ?? false;
  const focusTarget =
    reason === null ? 'wait' : reason.kind === 'none' && suggest ? 'suggest' : 'continue';
  useEffect(() => {
    if (focusTarget === 'wait') return;
    (continueRef.current ?? suggestRef.current)?.focus({ preventScroll: true });
  }, [focusTarget]);

  const streak = model?.streak.value ?? null;
  const asks = model?.asks.value ?? false;
  const veryFirst = model?.first.value === true;

  const startIfCan = (begin: () => void): void => {
    if (model?.canStart.peek() === true) begin();
  };

  // One reserved line: what holds the screen back, most serious first.
  const notice =
    status === 'error'
      ? { text: t('learn.loadError'), miss: true, retry: true }
      : loadFailed
        ? { text: t('route.loadError'), miss: true, retry: false }
        : status === 'loading'
          ? { text: t('learn.loading'), miss: false, retry: false }
          : databaseMode.value === 'memory'
            ? { text: t('learn.storage'), miss: false, retry: false }
            : authError.value === 'denied'
              ? { text: t('learn.authDenied'), miss: false, retry: false }
              : authError.value === 'failed'
                ? { text: t('learn.authFailed'), miss: true, retry: false }
                : null;

  const pathBlock = (
    <section
      key="path"
      className="nk-home__path flex flex-col gap-4"
      aria-labelledby="home-path-title"
    >
      <h2 id="home-path-title" className="text-ui-heading text-fur">
        {t('learn.path.title', { track: t(`learn.track.${track}`) })}
      </h2>
      {view !== null && panels !== null && (
        <>
          {/* The first visit of a track has no forecast, and its path is a map (design 179). */}
          {!asks && (
            <panels.HomeForecast
              state={mine?.forecast ?? { kind: 'pending' }}
              track={track}
              stats={view.stats}
            />
          )}
          <panels.HomePath view={view} track={track} map={asks} />
        </>
      )}
    </section>
  );

  const sinceBlock =
    view !== null && panels !== null && model?.first.value === false ? (
      <div key="since" className="nk-home__since">
        <panels.HomeSince state={mine?.stronger ?? { kind: 'pending' }} onOpen={openKanaDetails} />
      </div>
    ) : null;

  // The words the learner can read (P12 plan, D6): not on a first visit.
  const wordsBlock =
    view !== null && panels !== null && model?.first.value === false ? (
      <panels.HomeWords
        key="words"
        view={view}
        track={track}
        since={mine?.stronger ?? { kind: 'pending' }}
      />
    ) : null;

  return (
    <section className="nk-home-page max-w-layout-max mx-auto w-full">
      <h1 className="sr-only">{t('page.learn')}</h1>
      <div className="flex w-full flex-col gap-8">
        <div className="flex w-full flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
          <Segmented<LearnTrack>
            options={[
              { value: 'hiragana', label: t('learn.track.hiragana') },
              { value: 'katakana', label: t('learn.track.katakana') },
            ]}
            value={track}
            onChange={setTrack}
            ariaLabel={t('learn.track.label')}
          />
          {streak !== null && (
            <p className="text-fur-dim text-ui-body" data-testid="learn-streak">
              <Parts
                parts={tPluralParts('learn.streak', streak)}
                valueClass="text-mono-romaji text-fur font-mono"
              />
            </p>
          )}
        </div>

        {/* On the very first visit nothing stands right of the question: it takes the width. */}
        <div className={asks && veryFirst ? 'nk-home nk-home--first' : 'nk-home'}>
          <div className="nk-home__act flex flex-col gap-4">
            {asks && reason !== null ? (
              <FirstVisit
                track={track}
                reason={reason}
                canStart={canStart}
                cat={veryFirst ? (desktop ? 72 : 56) : null}
                signIn={veryFirst && authAvailable.value && userId.value === null}
                onStart={() => {
                  startIfCan(onStartSession);
                }}
                onTest={() => {
                  requestPlacement(track);
                }}
                startRef={continueRef}
              />
            ) : (
              <HomeAction
                reason={reason}
                outline={mine?.outline ?? null}
                track={track}
                canStart={canStart}
                suggest={suggest}
                suggestNote={panels === null ? null : <panels.HomeSuggestWords />}
                readOffer={
                  panels === null || view === null ? null : (
                    <panels.ReadOffer view={view} onRead={onRead} />
                  )
                }
                now={defaultClock.now()}
                onStart={() => {
                  startIfCan(onStart);
                }}
                onSuggest={() => {
                  setTrack('katakana');
                }}
                continueRef={continueRef}
                suggestRef={suggestRef}
              />
            )}
            <Notice
              reserve
              loading={status === 'loading'}
              tone={notice?.miss === true ? 'miss' : undefined}
              action={
                notice?.retry === true ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void retryLearn();
                    }}
                  >
                    {t('learn.retry')}
                  </Button>
                ) : undefined
              }
            >
              {notice?.text}
            </Notice>
          </div>

          {desktop ? (
            <>
              {sinceBlock}
              {wordsBlock}
              {pathBlock}
            </>
          ) : (
            <>
              {pathBlock}
              {sinceBlock}
              {wordsBlock}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
