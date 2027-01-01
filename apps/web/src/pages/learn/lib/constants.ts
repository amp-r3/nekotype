import type { PlanFeature } from '@nekotype/model/session';

// Code constants of the learning session (learning.md, "Constants").
/** Tasks of a session; equals `SESSION_TASKS` of the model (a test checks it). */
export const SESSION_TASKS = 30;
export const ANSWER_PAUSE_MS = 400;
/**
 * A question about a meaning takes no answer for so long, nor do the recall and the translation of a
 * sentence: a double tap or a held key belongs to the screen before it (P13 plan, D11; P15 plan, D10).
 */
export const MEANING_GUARD_MS = 400;
/**
 * The task in the place of one by ear shows no answer for so long: a second press of `can't listen
 * now` would count as `I don't know`, which the same key and button then mean.
 */
export const REFUSAL_GUARD_MS = 400;
/** Words of a reading session (P12 plan, D10). */
export const READ_WORDS = 20;
/** The rejected keys shown after the buffer, the latest (design decision 205). */
export const MISSED_SHOWN = 3;

/**
 * The kinds of the session plan this screen draws (P9 plan, D21): a kind reaches the screen only
 * through this list, which each pull request extends with what it builds.
 */
export const SESSION_FEATURES: ReadonlySet<PlanFeature> = /* @__PURE__ */ new Set<PlanFeature>([
  'round',
  'word',
  'closing',
  'rule',
  'contrast',
  'script',
  'mismatch',
  'transfer',
  'build',
  'listening',
  'fluency',
]);

/** Recognition options: the right one and three distractors. */
export const OPTION_COUNT = 4;
