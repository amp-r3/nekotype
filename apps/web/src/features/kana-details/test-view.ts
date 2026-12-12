import { describe, foldLog } from '@nekotype/model';
import type { LearnView, LogStats } from '@nekotype/model';
import type { LearnKanaKey, LogEvent } from '@nekotype/shared/types';
import { answer, intro, learnAts } from '@nekotype/model/testing';

export const KEY_A: LearnKanaKey = 'hiragana:あ';
export const KEY_I: LearnKanaKey = 'hiragana:い';
export const KEY_U: LearnKanaKey = 'hiragana:う';
export const T0 = new Date(2026, 4, 1, 12).getTime();

/** Tests only: numbers the events of one device and folds them into a snapshot. */
function snapshotOf(events: readonly LogEvent[]) {
  const numbered = events.map((event, index) => ({ ...event, dev: 'd1', n: index + 1 }));
  const snapshot = foldLog(numbered, { stats: true }).snapshot();
  if (snapshot.stats === null) throw new Error('the fold has no statistics');
  return { state: snapshot.state, stats: snapshot.stats };
}

/** Tests only: the view of the events. */
export function viewOfEvents(events: readonly LogEvent[]): LearnView {
  const { state, stats } = snapshotOf(events);
  return describe(state, stats);
}

/** Tests only: the statistics of the events. */
export function statsOfEvents(events: readonly LogEvent[]): LogStats {
  return snapshotOf(events).stats;
}

/**
 * あ: learned, ten fast recalls, five recognitions with three errors (い twice, え once);
 * い: introduced and not answered; う stays locked.
 */
export function sampleView(): LearnView {
  return viewOfEvents(sampleEvents());
}

/** The statistics of `sampleView`: あ and い are introduced. */
export function sampleStats(): LogStats {
  return statsOfEvents(sampleEvents());
}

function sampleEvents(): readonly LogEvent[] {
  const wrongs = ['hiragana:い', 'hiragana:い', 'hiragana:え', KEY_A, KEY_A] as const;
  return [
    intro(KEY_A, { at: T0 }),
    ...wrongs.map((wrong, n) =>
      answer(KEY_A, {
        at: T0 + 1000 + n * 1000,
        task: 'recognition',
        ok: wrong === KEY_A,
        wrong: wrong === KEY_A ? null : wrong,
      }),
    ),
    // Five that learn it, each after its step (ADR 131), then five more.
    ...learnAts(T0 + 70_000).map((at) => answer(KEY_A, { at, ms: 1000 })),
    ...Array.from({ length: 5 }, (_, n) =>
      answer(KEY_A, { at: T0 + 1_000_000 + (n + 1) * 40_000, ms: 800 }),
    ),
    intro(KEY_I, { at: T0 + 1_300_000 }),
  ];
}
