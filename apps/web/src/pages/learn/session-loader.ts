import { loadDictionaryPart } from '@/shared/i18n';
import { requestMnemonics } from '@/entities/learn';
import type {
  openReading,
  openSession,
  openSummaryModel,
  openTest,
  prefetchWords,
  ReadingEndScreen,
  SessionScreen,
  SummaryScreen,
  TestResultScreen,
} from './ui/session-runtime';

type SessionRuntime = {
  readonly openSession: typeof openSession;
  readonly openTest: typeof openTest;
  readonly openReading: typeof openReading;
  readonly openSummaryModel: typeof openSummaryModel;
  readonly prefetchWords: typeof prefetchWords;
  readonly SessionScreen: typeof SessionScreen;
  readonly SummaryScreen: typeof SummaryScreen;
  readonly TestResultScreen: typeof TestResultScreen;
  readonly ReadingEndScreen: typeof ReadingEndScreen;
};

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
 * The session runtime for a placement test: its result draws the kana table, whose strings are the
 * `progress` part of the dictionary. Null if one of them could not be loaded; a later call retries.
 */
export async function loadTestRuntime(): Promise<SessionRuntime | null> {
  const [runtime, table] = await Promise.all([
    fetchRuntime(),
    loadDictionaryPart('progress').then(
      () => true,
      () => false,
    ),
  ]);
  return table ? runtime : null;
}

/**
 * Fetches the session code, its strings and its stylesheet ahead of time, and then the word chunk
 * of the selected track once it has an introduced kana (P9 plan, D20); a failure is ignored.
 */
export async function prefetchSessionRuntime(): Promise<void> {
  const runtime = await fetchRuntime();
  runtime?.prefetchWords();
}
