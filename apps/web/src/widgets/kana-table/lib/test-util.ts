import { describe, foldLog } from '@nekotype/model';
import type { LearnView } from '@nekotype/model';
import type { LogEvent } from '@nekotype/shared/types';
import { answer, intro, learnAts } from '@nekotype/model/testing';
import { keyOf } from '@/entities/learn';

export { answer, intro, learnAts };

/** Tests only: numbers the events of one device and folds them into a view. */
export function viewOfEvents(events: readonly LogEvent[]): LearnView {
  const numbered = events.map((event, index) => ({ ...event, dev: 'd1', n: index + 1 }));
  const snapshot = foldLog(numbered, { stats: true }).snapshot();
  if (snapshot.stats === null) throw new Error('the fold has no statistics');
  return describe(snapshot.state, snapshot.stats);
}

/** An introduction and five fast, correct recalls, each after its step: learned at the end. */
export function learnedEvents(kana: string, at: number): LogEvent[] {
  const key = keyOf('hiragana', kana);
  return [intro(key, { at }), ...learnAts(at).map((t) => answer(key, { at: t, ms: 900 }))];
}
