import type { JSX } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { useSignalEffect } from '@preact/signals';
import type { RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import {
  initLearn,
  learnReady,
  learnView,
  placementRequest,
  takePlacementRequest,
} from '@/entities/learn';
import { learnTrack } from '@/entities/settings';
import type { LearnSession } from '../model/session';
import type { SummaryModel } from '../model/summary';
import { loadSessionRuntime, loadTestRuntime } from '../session-loader';
import type { SessionRuntime } from '../session-loader';
import { HomeScreen } from './home/home-screen';

type View = 'home' | 'loading' | 'session' | 'summary' | 'result';

// The learning screen: the home, the learning session and its summary, the placement test and its
// result (docs/spec/learning.md, "`/` screen"). The hidden input field belongs to the page and keeps the
// focus through a session, so "Continue" can focus it inside its click (a phone keeps its keyboard).
export function LearnPage(): JSX.Element {
  const [view, setView] = useState<View>('home');
  const [session, setSession] = useState<LearnSession | null>(null);
  const [runtime, setRuntime] = useState<SessionRuntime | null>(null);
  const [summaryModel, setSummaryModel] = useState<SummaryModel | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void initLearn();
  }, []);

  // The summary's model lives while the summary is shown: it asks for the insights at every
  // publish of the learn view. It ends synchronously where the summary is left (an effect's
  // cleanup runs after paint, too late: the `start` event of the next session publishes a view),
  // and here when the page goes.
  const summaryRef = useRef<SummaryModel | null>(null);
  summaryRef.current = summaryModel;
  const endSummary = useCallback((): void => {
    summaryRef.current?.dispose();
    summaryRef.current = null;
    setSummaryModel(null);
  }, []);
  useEffect(
    () => () => {
      summaryRef.current?.dispose();
    },
    [],
  );

  // The session code is a chunk of its own. The field is focused here, inside the click, before
  // the chunk is awaited, so a phone keeps its keyboard.
  const startSession = useCallback(async () => {
    inputRef.current?.focus();
    endSummary();
    setLoadFailed(false);
    setView('loading');
    const loaded = await loadSessionRuntime();
    if (loaded === null) {
      setLoadFailed(true);
      setView('home');
      return;
    }
    // The runtime loads the word chunk of the track (P9 plan, D20).
    const next = await loaded.openSession(learnTrack.peek());
    setRuntime(loaded);
    setSession(next);
    setView('session');
    next.start();
  }, [endSummary]);

  // A placement test runs on the session core (P11 plan, D6, D7): the same runtime, opened on the
  // request's track, with the strings of the kana table for its result.
  const startTest = useCallback(
    async (track: Track, from: RowId | null) => {
      endSummary();
      setLoadFailed(false);
      setView('loading');
      const loaded = await loadTestRuntime();
      if (loaded === null) {
        setLoadFailed(true);
        setView('home');
        return;
      }
      const next = loaded.openTest(track);
      setRuntime(loaded);
      setSession(next);
      setView('session');
      if (from === null) next.startTest(track);
      else next.startTest(track, from);
    },
    [endSummary],
  );

  // A test asked for (`requestPlacement`) starts once the store is ready; the request is taken.
  useSignalEffect(() => {
    if (placementRequest.value === null || !learnReady.value) return;
    const taken = takePlacementRequest();
    if (taken !== null) void startTest(taken.track, taken.from);
  });

  const toHome = useCallback((): void => {
    session?.leave();
    endSummary();
    setView('home');
  }, [session, endSummary]);

  const hiddenInput = (
    <input
      ref={inputRef}
      type="text"
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellcheck={false}
      lang="en"
      aria-label={t('learn.session.input')}
      tabIndex={-1}
      aria-hidden={view === 'home' ? 'true' : undefined}
      className="sr-only"
    />
  );

  // The field is the first child in every view, so it stays mounted and keeps the focus.
  if (view === 'loading') {
    return (
      <>
        {hiddenInput}
        <p role="status" className="text-fur-dim text-ui-label py-12 text-center">
          {t('route.loading')}
        </p>
      </>
    );
  }

  if (view === 'session' && session !== null && runtime !== null) {
    return (
      <>
        {hiddenInput}
        <runtime.SessionScreen
          session={session}
          inputRef={inputRef}
          onLeave={() => {
            session.leave();
            // A test with a recorded row shows its result (D6): the phase is no longer idle.
            if (session.phase.peek() === 'idle') toHome();
          }}
          onEnd={() => {
            if (session.phase.peek() === 'result') {
              setView('result');
              return;
            }
            const model = runtime.openSummaryModel(session);
            summaryRef.current = model;
            setSummaryModel(model);
            setView('summary');
          }}
        />
      </>
    );
  }

  const result = session?.result.value ?? null;
  if (view === 'result' && result !== null && runtime !== null) {
    return (
      <>
        {hiddenInput}
        <runtime.TestResultScreen
          result={result}
          view={learnView.value}
          onHome={toHome}
          inputRef={inputRef}
        />
      </>
    );
  }

  const summary = session?.summary.value ?? null;
  if (
    view === 'summary' &&
    session !== null &&
    summary !== null &&
    runtime !== null &&
    summaryModel !== null
  ) {
    return (
      <>
        {hiddenInput}
        <runtime.SummaryScreen
          summary={summary}
          model={summaryModel}
          track={session.track}
          onContinue={() => {
            // Nothing to do: the model offers no task, so a session would end empty (D2).
            if (summaryModel.canStart.peek()) void startSession();
          }}
          onHome={toHome}
          inputRef={inputRef}
        />
      </>
    );
  }

  return (
    <>
      {hiddenInput}
      <HomeScreen
        loadFailed={loadFailed}
        onStart={() => {
          void startSession();
        }}
      />
    </>
  );
}
