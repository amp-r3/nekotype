import type {
  AnswerEvent,
  IntroductionEvent,
  SessionEndEvent,
  SessionStartEvent,
  TestEvent,
  Track,
} from '@nekotype/shared/types';
import { STEP_MS } from '../constants';

/** Event builders for tests: the defaults of a correct recall by device `d1`; override what matters. */
const BASE = { at: 0, dev: 'd1', n: 1 } as const;

export function intro(
  k: IntroductionEvent['k'],
  over: Partial<Omit<IntroductionEvent, 't' | 'k'>> = {},
): IntroductionEvent {
  return { ...BASE, ...over, t: 'intro', k };
}

export function answer(
  k: AnswerEvent['k'],
  over: Partial<Omit<AnswerEvent, 't' | 'k'>> = {},
): AnswerEvent {
  return {
    ...BASE,
    task: 'recall',
    ok: true,
    ms: 1000,
    hint: false,
    wrong: null,
    alt: null,
    misses: 0,
    w: null,
    ...over,
    t: 'answer',
    k,
  };
}

export function start(
  tz = 0,
  over: Partial<Omit<SessionStartEvent, 't' | 'tz'>> = {},
): SessionStartEvent {
  return { ...BASE, ...over, t: 'start', tz };
}

export function end(over: Partial<Omit<SessionEndEvent, 't'>> = {}): SessionEndEvent {
  return { ...BASE, ...over, t: 'end' };
}

/** The event of a placement test of `track` (P11 plan, D1). */
export function testEvent(
  track: Track,
  tz = 0,
  over: Partial<Omit<TestEvent, 't' | 'tz' | 'track'>> = {},
): TestEvent {
  return { ...BASE, ...over, t: 'test', tz, track };
}

/**
 * The waits before the five correct recalls that make a new kana learned: each is its learning
 * step, STEP_MS doubled per recall, so that every recall counts (ADR 131).
 */
export const LEARN_GAPS: readonly number[] = [1, 2, 4, 8, 16].map((k) => k * STEP_MS);

/** The `at` of each of those recalls after an introduction at `at`. */
export function learnAts(at: number): number[] {
  let t = at;
  return LEARN_GAPS.map((gap) => (t += gap));
}
