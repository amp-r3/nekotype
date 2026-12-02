import { learnStrictness, learnTrack } from '@/entities/settings';
import {
  endSession,
  insights,
  introduce,
  learnReady,
  learnVersion,
  learnView,
  liveModelState,
  logStats,
  reasonAt,
  recordAnswer,
  recordTokens,
  requestInsights,
  startSession,
} from '@/entities/learn';
import type { WordItem } from '@/entities/prompt';
import { wordEntry } from '@nekotype/model/session';
import type { WordEntry } from '@nekotype/model/session';
import type { Track } from '@nekotype/shared/types';
import { defaultClock, defaultRng, defaultScheduler } from '@/shared/lib';
import { SESSION_FEATURES } from '../lib/constants';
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

/**
 * The items of the word chunk of `track`; a chunk that fails to load gives a session without words,
 * never a blocked start (P9 plan, D20). The content slice is a chunk of its own.
 */
function loadWordItems(track: Track): Promise<readonly WordItem[]> {
  return import('@/entities/prompt')
    .then((prompt) => prompt.loadWordItems(track))
    .catch((): readonly WordItem[] => []);
}

/**
 * Opens a learning session of `track` on the session plan of the model (P9 plan, D21), once the
 * track's word chunk is in: each item is read with `wordEntry` here, once, and one that is no word
 * of the track is dropped (D20).
 */
export async function openSession(track: Track): Promise<LearnSession> {
  return sessionOf(track, await loadWordItems(track));
}

/** A learning session of `track` with the items of its word chunk. */
export function sessionOf(track: Track, items: readonly WordItem[]): LearnSession {
  const words: WordEntry[] = [];
  const byText = new Map<string, WordItem>();
  for (const item of items) {
    const entry = wordEntry(item.text);
    if (entry === null || entry.track !== track) continue;
    words.push(entry);
    byText.set(item.text, item);
  }
  return createLearnSession({
    track,
    words,
    items: byText,
    features: SESSION_FEATURES,
    forecastBefore: () => forecastBeforeOf(insights.value, learnVersion.value, track),
    store: {
      view: learnView,
      liveModelState,
      stats: logStats,
      startSession,
      endSession,
      introduce,
      recordAnswer,
      recordTokens,
    },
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
