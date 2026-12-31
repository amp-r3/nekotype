import type { JSX } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import { useLayer } from '@/shared/lib';
import { openAudio } from '@/shared/lib/audio';
import {
  initLearn,
  learnReady,
  learnView,
  placementRequest,
  takePlacementRequest,
} from '@/entities/learn';
import type { PlacementRequest } from '@/entities/learn';
import { learnTrack, soundOn } from '@/entities/settings';
import type { LearnSession } from '../model/session';
import type { SummaryModel } from '../model/summary';
import { loadSessionRuntime, loadTestRuntime } from '../session-loader';
import type { SessionRuntime, TestRuntime } from '../session-loader';
import { HomeScreen } from './home/home-screen';

/** Inside the press that starts a session, or an iPhone plays nothing in it (learning-sound.md). */
function openSound(): void {
  if (soundOn.peek()) openAudio();
}

type View = 'home' | 'loading' | 'session' | 'summary' | 'result' | 'read' | 'words';

// The learning screen: the home, the learning session and its summary, the placement test and its
// result, the reading session and its end, the word session and its end (docs/spec/learning-home.md,
// "`/` screen"). The hidden input
// field belongs to the page and keeps the focus through a session, so "Continue" can focus it inside
// its click (a phone keeps its keyboard).
export function LearnPage(): JSX.Element {
  const [view, setView] = useState<View>('home');
  const [session, setSession] = useState<LearnSession | null>(null);
  const [runtime, setRuntime] = useState<SessionRuntime | TestRuntime | null>(null);
  const [summaryModel, setSummaryModel] = useState<SummaryModel | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [failedTest, setFailedTest] = useState<PlacementRequest | null>(null);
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
    openSound();
    endSummary();
    setLoadFailed(false);
    setFailedTest(null);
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
      inputRef.current?.focus();
      endSummary();
      setLoadFailed(false);
      setFailedTest(null);
      setView('loading');
      const loaded = await loadTestRuntime();
      if (loaded === null) {
        // The home's next start tries the test again, not a session (D7).
        setFailedTest({ track, from });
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

  // A reading session runs on the session core too (P12 plan, D10), on the words of both tracks.
  const startReading = useCallback(async () => {
    inputRef.current?.focus();
    openSound();
    setLoadFailed(false);
    setFailedTest(null);
    setView('loading');
    const loaded = await loadSessionRuntime();
    const opened = loaded === null ? null : await loaded.openReading();
    if (opened === null) {
      setLoadFailed(true);
      setView('home');
      return;
    }
    setRuntime(loaded);
    setSession(opened.session);
    setView('session');
    opened.session.startReading(opened.words, opened.sentences);
  }, []);

  // A word session (P13 plan, D11, D14). One that finds nothing to ask, because a pull has brought the
  // answers of another device since the home counted them, stays idle: the home stays too.
  const startWords = useCallback(async () => {
    inputRef.current?.focus();
    openSound();
    endSummary();
    setLoadFailed(false);
    setFailedTest(null);
    setView('loading');
    const loaded = await loadSessionRuntime();
    const opened = loaded === null ? null : await loaded.openWords();
    if (opened === null) {
      setLoadFailed(true);
      setView('home');
      return;
    }
    opened.session.startWords(opened.kit);
    if (opened.session.phase.peek() === 'idle') {
      setView('home');
      return;
    }
    setRuntime(loaded);
    setSession(opened.session);
    setView('session');
  }, [endSummary]);

  // A test asked for (`requestPlacement`) starts once the store is ready, never over a session or
  // a load: it waits for the session's end. The request is taken.
  const request = placementRequest.value;
  const ready = learnReady.value;
  useEffect(() => {
    if (request === null || !ready || view === 'session' || view === 'loading') return;
    const taken = takePlacementRequest();
    if (taken !== null) void startTest(taken.track, taken.from);
  }, [request, ready, view, startTest]);

  const toHome = useCallback((): void => {
    session?.leave();
    endSummary();
    setView('home');
  }, [session, endSummary]);

  // Leave goes home through `onEnd` once the phase is idle; a test with a recorded row shows its
  // result instead (D6), a reading session with a word read its end.
  const leave = (): void => {
    if (session === null) return;
    if (session.phase.peek() === 'idle') toHome();
    else session.leave();
  };

  // "Back", the link `learn` and the logo close what is on top (P16 plan, D12): a session is left as
  // its button leaves it, an end screen gives way to the home.
  useLayer(view !== 'home' && view !== 'loading', () => {
    if (view === 'session') leave();
    else toHome();
  });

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
          onLeave={leave}
          onEnd={() => {
            const phase = session.phase.peek();
            if (phase === 'idle') {
              toHome();
              return;
            }
            if (phase === 'result' || phase === 'read' || phase === 'words') {
              setView(phase);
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
  if (view === 'result' && result !== null && runtime !== null && 'TestResultScreen' in runtime) {
    return (
      <>
        {hiddenInput}
        <runtime.TestResultScreen
          result={result}
          view={learnView.value}
          onHome={toHome}
          onContinue={(from) => {
            void startTest(result.track, from);
          }}
          inputRef={inputRef}
        />
      </>
    );
  }

  const read = session?.read.value ?? null;
  if (view === 'read' && read !== null && runtime !== null) {
    return (
      <>
        {hiddenInput}
        <runtime.ReadingEndScreen read={read} onHome={toHome} inputRef={inputRef} />
      </>
    );
  }

  const words = session?.words.value ?? null;
  const WordsEndScreen = view === 'words' ? (runtime?.wordsEndScreen() ?? null) : null;
  if (words !== null && WordsEndScreen !== null) {
    return (
      <>
        {hiddenInput}
        <WordsEndScreen end={words} onHome={toHome} inputRef={inputRef} />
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
          onWords={() => {
            void startWords();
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
          // After a test that failed to load, the next try is that test.
          if (failedTest === null) void startSession();
          else void startTest(failedTest.track, failedTest.from);
        }}
        onStartSession={() => {
          void startSession();
        }}
        onRead={() => {
          void startReading();
        }}
        onWords={() => {
          void startWords();
        }}
      />
    </>
  );
}
