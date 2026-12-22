import { heldTexts } from '@nekotype/model';
import type { WordSet } from '@nekotype/model';
import { liveModelState, wordClock } from '@/entities/learn';
import { defaultClock } from '@/shared/lib';

const NOTHING: ReadonlySet<string> = /* @__PURE__ */ new Set<string>();

/**
 * The words, by both spellings, that a session of kana and a reading session leave to the word
 * session at this moment (P13 plan, D9). A set that did not load holds nothing.
 */
export function heldNow(set: WordSet | null): ReadonlySet<string> {
  const state = liveModelState();
  if (set === null || state === null) return NOTHING;
  return heldTexts(state, set, wordClock(defaultClock.now()));
}
