import { learnStrictness, learnTrack } from '@/entities/settings';
import {
  endSession,
  insights,
  introduce,
  learnReady,
  learnVersion,
  learnView,
  liveModelState,
  reasonAt,
  recordAnswer,
  requestInsights,
  startSession,
} from '@/entities/learn';
import { defaultClock, defaultRng, defaultScheduler } from '@/shared/lib';
import { createLearnSession } from '../model/session';
import { createSummaryModel } from '../model/summary';
import type { SummaryModel } from '../model/summary';
import type { LearnSession } from '../model/session';
import { forecastBeforeOf } from '../lib/summary';
import { silentAudio } from '../lib/audio';
import { prefetchWordsWhenReady } from '../lib/prefetch-words';
import { loadStylesheet } from '@/shared/ui/stylesheet';
import sessionStyles from './session.css?url';

export { SessionScreen } from './session-screen';
// The end of a session is reached only through a session, so its screen travels with this chunk.
export { SummaryScreen } from './summary-screen';

/** The styles of the session's tasks; the loader waits for them before the session is shown. */
export function loadSessionStyles(): Promise<void> {
  return loadStylesheet(sessionStyles);
}

let watchingWords = false;

/**
 * Fetches the word chunk of the selected track ahead of time when the learn store is ready, if the
 * track has an introduced kana then (P9 plan, D20). It comes with the session runtime, so none of
 * it is in the first load; a second call does nothing.
 */
export function prefetchWords(): void {
  if (watchingWords) return;
  watchingWords = true;
  prefetchWordsWhenReady({
    ready: learnReady,
    track: learnTrack,
    view: learnView,
    // The content slice is a chunk of its own, which the kana details share.
    prefetch: (track) => import('@/entities/prompt').then((prompt) => prompt.prefetchWords(track)),
  });
}

/** Opens a learning session on the planner of the model (P7 plan, D18). */
export function openSession(): LearnSession {
  const track = learnTrack.value;
  return createLearnSession({
    track,
    forecastBefore: () => forecastBeforeOf(insights.value, learnVersion.value, track),
    store: { view: learnView, liveModelState, startSession, endSession, introduce, recordAnswer },
    clock: defaultClock,
    scheduler: defaultScheduler,
    rng: defaultRng,
    audio: silentAudio,
    strictness: () => learnStrictness.value,
  });
}

/** The page model of the summary of `session`: the forecast change and whether to continue. */
export function openSummaryModel(session: LearnSession): SummaryModel {
  return createSummaryModel({
    track: session.track,
    before: session.forecastBefore,
    version: learnVersion,
    insights,
    requestInsights,
    reasonAt,
    clock: defaultClock,
  });
}
