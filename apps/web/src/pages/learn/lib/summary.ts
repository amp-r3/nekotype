import type { KanaView, LearnView, LogStats } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import type { ForecastState, Insights, ShownForecast } from '@/entities/learn';
import type { Track } from '@nekotype/shared/types';

/** Changes in the median answer time smaller than this are not listed. */
export const CHANGE_MIN_MS = 100;
/** At most this many faster and this many slower kana are listed. */
export const CHANGE_LIMIT = 5;
/**
 * The window of recent recalls behind `LearnView.recall` (`RECENT_RECALLS` of `@nekotype/model`,
 * not imported: the model is a lazy chunk and this module is not).
 */
export const RECALL_WINDOW = 10;

export type MedianChange = {
  readonly key: LearnKanaKey;
  readonly from: number;
  readonly to: number;
};

export type Mixup = {
  /** The right answer. */
  readonly key: LearnKanaKey;
  /** The kana picked instead of it. */
  readonly chosen: LearnKanaKey;
};

/**
 * How the forecast of the session's track moved with the session (P8 plan, D9). `before` is the
 * forecast shown when the session started, null when none was ready for the track.
 */
export type ForecastChange = {
  readonly before: ShownForecast | null;
  readonly after: ForecastState;
};

export type SessionSummary = {
  /** Kana introduced in the session. */
  readonly introduced: readonly LearnKanaKey[];
  /** Kana that were locked or learning at the start and are learned or mastered now. */
  readonly learned: readonly LearnKanaKey[];
  readonly faster: readonly MedianChange[];
  readonly slower: readonly MedianChange[];
  /** A choice: a kana picked instead of the right one. */
  readonly mixups: readonly Mixup[];
  /**
   * Kana typed with the verdict `wrong`, in the order of their first such error (D21): neither a
   * slip nor a wrong choice is one.
   */
  readonly errors: readonly LearnKanaKey[];
  /** The state of each kana of `introduced` and `learned` at the end: the colour of its cell. */
  readonly states: ReadonlyMap<LearnKanaKey, KanaView['state']>;
  /**
   * The statistics at the start and at the end: what the words made readable are read from (P12
   * plan, D7); null without a view.
   */
  readonly stats: { readonly before: LogStats; readonly after: LogStats } | null;
};

export type SummaryInput = {
  /** The view when the session started and when it ended. */
  readonly before: LearnView;
  readonly after: LearnView;
  readonly mixups: readonly Mixup[];
  readonly errors: readonly LearnKanaKey[];
};

/** Whether the summary has nothing to list. */
export function isEmptySummary(summary: SessionSummary): boolean {
  return (
    summary.introduced.length === 0 &&
    summary.learned.length === 0 &&
    summary.faster.length === 0 &&
    summary.slower.length === 0 &&
    summary.mixups.length === 0 &&
    summary.errors.length === 0
  );
}

/** What the session changed (learning-home.md, "Session summary"), kana of both tracks. */
export function summarize(input: SummaryInput): SessionSummary {
  const { before, after } = input;
  const introduced: LearnKanaKey[] = [];
  const learned: LearnKanaKey[] = [];
  const changes: MedianChange[] = [];
  const states = new Map<LearnKanaKey, KanaView['state']>();
  for (const [key, now] of after.kana) {
    const was = before.kana.get(key);
    if (was === undefined) continue;
    if (was.state === 'locked' && now.state !== 'locked') {
      introduced.push(key);
      states.set(key, now.state);
    }
    const known = now.state === 'learned' || now.state === 'mastered';
    if ((was.state === 'locked' || was.state === 'learning') && known) {
      learned.push(key);
      states.set(key, now.state);
    }
    if (was.recall.length >= RECALL_WINDOW) {
      changes.push({ key, from: was.medianMs, to: now.medianMs });
    }
  }
  const delta = (change: MedianChange): number => change.to - change.from;
  const faster = changes
    .filter((change) => delta(change) <= -CHANGE_MIN_MS)
    .sort((a, b) => delta(a) - delta(b))
    .slice(0, CHANGE_LIMIT);
  const slower = changes
    .filter((change) => delta(change) >= CHANGE_MIN_MS)
    .sort((a, b) => delta(b) - delta(a))
    .slice(0, CHANGE_LIMIT);

  return {
    introduced,
    learned,
    faster,
    slower,
    mixups: input.mixups,
    errors: input.errors,
    states,
    stats: { before: before.stats, after: after.stats },
  };
}

/**
 * The forecast to compare a session with, read when it starts (D9): the one the home shows for
 * the session's track, only when it is `ready` and computed for the current view.
 */
export function forecastBeforeOf(
  insights: Insights | null,
  version: number,
  track: Track,
): ShownForecast | null {
  if (insights === null || insights.track !== track || insights.version !== version) return null;
  return insights.forecast.kind === 'ready' ? insights.forecast.forecast : null;
}
