import { loadDictionaryPart } from '@/shared/i18n';
import { requestMnemonics } from '@/entities/learn';
import type {
  askForSounds,
  loadTestResult,
  loadWords,
  openReading,
  openSession,
  openSummaryModel,
  openTest,
  openWords,
  prefetchReading,
  prefetchWords,
  ReadingEndScreen,
  SessionScreen,
  SummaryScreen,
  wordsEndScreen,
} from './ui/session-runtime';
import type { TestResultScreen } from './ui/session-test-result';

type SessionRuntime = {
  readonly askForSounds: typeof askForSounds;
  readonly openSession: typeof openSession;
  readonly openTest: typeof openTest;
  readonly openReading: typeof openReading;
  readonly openWords: typeof openWords;
  readonly openSummaryModel: typeof openSummaryModel;
  readonly prefetchReading: typeof prefetchReading;
  readonly prefetchWords: typeof prefetchWords;
  readonly loadTestResult: typeof loadTestResult;
  readonly loadWords: typeof loadWords;
  readonly wordsEndScreen: typeof wordsEndScreen;
  readonly SessionScreen: typeof SessionScreen;
  readonly SummaryScreen: typeof SummaryScreen;
  readonly ReadingEndScreen: typeof ReadingEndScreen;
};

/** The session runtime with the screen a test ends on. */
export type TestRuntime = SessionRuntime & { readonly TestResultScreen: typeof TestResultScreen };

let loaded: SessionRuntime | undefined;
let inflight: Promise<SessionRuntime | null> | undefined;

function fetchRuntime(): Promise<SessionRuntime | null> {
  // Beside the runtime, never part of it: no task waits for a mnemonic. Before the early returns,
  // so a part that failed is asked for again.
  requestMnemonics();
  if (loaded !== undefined) return Promise.resolve(loaded);
  if (inflight !== undefined) return inflight;
  const runtime = import('./ui/session-runtime').then(async (module) => {
    await module.loadSessionStyles();
    return module;
  });
  const request = Promise.all([runtime, loadDictionaryPart('session')])
    .then(([module]) => {
      loaded = module;
      return module;
    })
    .catch(() => null)
    .finally(() => {
      inflight = undefined;
    });
  inflight = request;
  return request;
}

export type { SessionRuntime };

/**
 * The session code (a chunk of its own), its strings and its stylesheet, or null if one of them
 * could not be loaded; a later call retries.
 */
export function loadSessionRuntime(): Promise<SessionRuntime | null> {
  return fetchRuntime();
}

/**
 * The session runtime for a placement test with the screen of its result: that draws the kana table,
 * whose strings are the `progress` part of the dictionary. All of it is in before the first row, so
 * a test ends without the network. Null if one could not be loaded; a later call retries.
 */
export async function loadTestRuntime(): Promise<TestRuntime | null> {
  const [runtime, table] = await Promise.all([
    fetchRuntime(),
    loadDictionaryPart('progress').then(
      () => true,
      () => false,
    ),
  ]);
  if (runtime === null || !table) return null;
  const result = await runtime.loadTestResult().catch(() => null);
  return result === null ? null : { ...runtime, TestResultScreen: result.TestResultScreen };
}

/**
 * Fetches the session code, its strings and its stylesheet ahead of time, and then the result of a
 * test and the code of a word session, so that both can be taken without the network, and the word
 * chunks of the tracks with an introduced kana (P9 plan, D20) and the sounds; a failure is ignored.
 */
export async function prefetchSessionRuntime(): Promise<void> {
  const runtime = await fetchRuntime();
  runtime?.prefetchWords();
  runtime?.askForSounds();
  await Promise.allSettled([runtime?.loadTestResult(), runtime?.loadWords()]);
}
