import type { JSX } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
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
import type { WordsNow, WordsNowModel } from '../../model/words-now';
import { HomeAction } from './home-action';
import { FirstVisit } from './first-visit';
import { loadHomePanels } from '../../home-loader';
import type { HomePanels } from '../../home-loader';

// Until a returning sign-in is settled nothing of either account is shown (design decision 118).
const ready = computed(() => signInCheck.value === 'idle' && learnStatus.value === 'ready');

const WORDS_LOADING: WordsNow = { kind: 'loading' };
const WORDS_FAILED: WordsNow = { kind: 'failed' };

function newModel(refreshWords: () => void): HomeModel {
  return createHomeModel({
    track: learnTrack,
    view: learnView,
    ready,
    reasonAt,
    requestInsights,
    refreshOutline,
    refreshWords,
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
  /** `learn words`: a word session (P13 plan, D14). */
  readonly onWords: () => void;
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
  onWords,
}: HomeScreenProps): JSX.Element {
  const [model, setModel] = useState<HomeModel | null>(null);
  const [panels, setPanels] = useState<HomePanels | null>(null);
  const [panelsFailed, setPanelsFailed] = useState(false);
  // The words of the set, whose model comes with the panels (P13 plan, D14).
  const [wordsModel, setWordsModel] = useState<WordsNowModel | null>(null);
  const wordsModelRef = useRef<WordsNowModel | null>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const suggestRef = useRef<HTMLButtonElement>(null);
  const wordsRef = useRef<HTMLButtonElement>(null);
  const pageRef = useRef<HTMLElement>(null);
  const actRef = useRef<HTMLDivElement>(null);
  // The DOM follows the screen at its width, so Tab goes the way the eye does (design decision 153).
  const desktop = useMediaQuery('(min-width: 640px)');

  useEffect(() => {
    const created = newModel(() => {
      wordsModelRef.current?.refresh();
    });
    setModel(created);
    return () => {
      created.dispose();
    };
  }, []);

  // The path, the forecast and "since the last session" are a chunk of their own: they come while
  // the model loads, and a failed load leaves their places empty: the words then say so, and their
  // retry, or the next visit, asks again.
  const loadPanels = useCallback((): void => {
    setPanelsFailed(false);
    void loadHomePanels().then(setPanels, () => {
      setPanelsFailed(true);
    });
  }, []);
  useEffect(loadPanels, [loadPanels]);
  useEffect(() => {
    if (panels === null) return undefined;
    const created = panels.homeWordsNow(ready);
    wordsModelRef.current = created;
    setWordsModel(created);
    return () => {
      wordsModelRef.current = null;
      created.dispose();
    };
  }, [panels]);

  const status = signInCheck.value === 'idle' ? learnStatus.value : 'loading';
  const track = learnTrack.value;
  const view = learnView.value;
  const reason = model?.reason.value ?? null;
  const canStart = model?.canStart.value ?? false;
  const mine = insights.value?.track === track ? insights.value : null;

  const words = panelsFailed ? WORDS_FAILED : (wordsModel?.now.value ?? WORDS_LOADING);
  const suggest = model?.suggestKatakana.value ?? false;
  const asks = model?.asks.value ?? false;

  // The main action takes the focus when the screen is ready, so Enter starts what the screen shows
  // (design 32): `continue`; with nothing left for the kana the words, once they are known, then the
  // katakana suggestion. When it changes later the focus follows, unless the learner has taken it to
  // another part of the page.
  const main =
    reason === null
      ? 'wait'
      : asks || reason.kind !== 'none'
        ? 'continue'
        : words.kind === 'loading'
          ? 'wait'
          : words.kind === 'due'
            ? 'words'
            : suggest
              ? 'suggest'
              : 'nothing';
  useEffect(() => {
    const target = main === 'continue' ? continueRef : main === 'words' ? wordsRef : suggestRef;
    if (main === 'wait' || main === 'nothing') return;
    const active = document.activeElement;
    if (pageRef.current?.contains(active) === true && actRef.current?.contains(active) !== true) {
      return;
    }
    target.current?.focus({ preventScroll: true });
  }, [main]);

  const streak = model?.streak.value ?? null;
  const veryFirst = model?.first.value === true;

  const startWords = (): void => {
    if (words.kind === 'due') onWords();
  };
  let wordsRow: JSX.Element | null = null;
  if (words.kind === 'loading') {
    // The row keeps its place only for a learner who has begun the words.
    if (reason !== null && view !== null && view.words.size > 0) {
      wordsRow = (
        <div
          aria-hidden="true"
          className="h-control pointer-coarse:min-h-touch-min mt-2"
          data-testid="home-learn-place"
        />
      );
    }
  } else if (reason !== null && panels !== null) {
    wordsRow = <panels.LearnWords words={words} now={defaultClock.now()} onWords={startWords} />;
  }

  const startIfCan = (begin: () => void): void => {
    if (model?.canStart.peek() === true) begin();
  };

  // No word can be learned before the first answer, so the first visit has nothing to say of them.
  const wordsFailed = words.kind === 'failed' && !veryFirst;

  // One reserved line: what holds the screen back, most serious first.
  const notice =
    status === 'error'
      ? { text: t('learn.loadError'), miss: true, retry: retryLearn }
      : loadFailed
        ? { text: t('route.loadError'), miss: true }
        : status === 'loading'
          ? { text: t('learn.loading') }
          : databaseMode.value === 'memory'
            ? { text: t('learn.storage') }
            : wordsFailed
              ? {
                  text: t('learn.wordsError'),
                  miss: true,
                  retry: panelsFailed ? loadPanels : wordsModel?.retry,
                }
              : authError.value === 'denied'
                ? { text: t('learn.authDenied') }
                : authError.value === 'failed'
                  ? { text: t('learn.authFailed'), miss: true }
                  : null;
  const retry = notice?.retry;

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
        held={wordsModel?.held.value ?? null}
      />
    ) : null;

  return (
    <section ref={pageRef} className="nk-home-page max-w-layout-max mx-auto w-full">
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
          <div ref={actRef} className="nk-home__act flex flex-col gap-4">
            {asks && reason !== null ? (
              <FirstVisit
                track={track}
                reason={reason}
                canStart={canStart}
                cat={veryFirst ? (desktop ? 72 : 56) : null}
                signIn={veryFirst && authAvailable.value && userId.value === null}
                words={wordsRow}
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
                words={words}
                wordsRow={wordsRow}
                wordsFirst={
                  words.kind === 'due' && reason?.kind === 'none' && panels !== null ? (
                    <panels.WordsFirst
                      words={words}
                      nextAt={reason.nextAt}
                      now={defaultClock.now()}
                      suggest={suggest}
                      suggestNote={<panels.HomeSuggestWords />}
                      onWords={startWords}
                      onSuggest={() => {
                        setTrack('katakana');
                      }}
                      wordsRef={wordsRef}
                    />
                  ) : null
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
                retry !== undefined ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      retry();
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
