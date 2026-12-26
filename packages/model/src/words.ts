import { readingTokens } from '@nekotype/engine';
import type { LearnKanaKey, RuleKey, Track } from '@nekotype/shared/types';
import type { ModelState } from './fold';
import { ITEMS } from './items';
import { stepPassed } from './learner';
import type { LogStats } from './stats';

/** A word written in kana, as the session plan reads it (P9 plan, D11). */
export type WordEntry = {
  /** The word as written: its reading in kana; `w` in the log. */
  readonly text: string;
  readonly track: Track;
  /** The kana of its tokens in reading order, repeats kept; a merged っX gives X. */
  readonly keys: readonly LearnKanaKey[];
  /** The rules it needs, each once: `rule:sokuon` for っ or ッ, `rule:choon` for ー. */
  readonly rules: readonly RuleKey[];
};

/**
 * The entry of a word. Null when `readingTokens` is null, the kana are of two tracks, a kana is not
 * an item of the model, or it has fewer than 2 kana: a word of one kana is a recall.
 */
export function wordEntry(text: string): WordEntry | null {
  const tokens = readingTokens(text);
  if (tokens === null) return null;
  let track: Track | null = null;
  const keys: LearnKanaKey[] = [];
  const rules: RuleKey[] = [];
  for (const token of tokens) {
    if (token.kind === 'kana') {
      if (track !== null && token.script !== track) return null;
      track = token.script;
      const key: LearnKanaKey = `${token.script}:${token.kana}`;
      if (!ITEMS.has(key)) return null;
      keys.push(key);
    } else {
      const rule: RuleKey = token.kind === 'sokuon' ? 'rule:sokuon' : 'rule:choon';
      if (!rules.includes(rule)) rules.push(rule);
    }
  }
  if (track === null || keys.length < 2) return null;
  return { text, track, keys, rules };
}

/** Every kana of the word readable at `now`, and every rule it needs introduced. */
export function isReadable(
  state: ModelState,
  word: Pick<WordEntry, 'keys' | 'rules'>,
  now: number,
): boolean {
  for (const rule of word.rules) if (!state.rules.has(rule)) return false;
  return kanaReadable(state, word, now);
}

/**
 * Every kana of the word learned, or learning with its step passed (ADR 127): a word does not ask a
 * learning kana sooner than the planner's own step. The word is readable once its rules are
 * introduced (D15). Not part of the index.
 */
export function kanaReadable(
  state: ModelState,
  word: Pick<WordEntry, 'keys'>,
  now: number,
): boolean {
  for (const key of word.keys) {
    const item = state.items.get(key);
    if (item === undefined) return false;
    if (item.phase === 'learning' && !stepPassed(item, now)) return false;
  }
  return true;
}

/**
 * The task number at which the word became readable: the largest `introOrder` of its kana and
 * rules, or null while one of them has not entered the state (P12 plan, D1). A word the learner
 * can read is one where it is not null; unlike `isReadable`, it has no step wait.
 */
export function readableFrom(stats: LogStats, word: WordEntry): number | null {
  // `wordEntry` gives no word without kana; one built by hand is never readable.
  if (word.keys.length === 0) return null;
  let last = -1;
  for (const key of word.keys) {
    const at = stats.introOrder.get(key);
    if (at === undefined) return null;
    if (at > last) last = at;
  }
  for (const rule of word.rules) {
    const at = stats.introOrder.get(rule);
    if (at === undefined) return null;
    if (at > last) last = at;
  }
  return last;
}

/** The word's kana that comes last in track order: its row is the row that opens the word. */
export function openingKana(word: WordEntry): LearnKanaKey {
  let last: LearnKanaKey | null = null;
  let index = -1;
  for (const key of word.keys) {
    const item = ITEMS.get(key);
    if (item !== undefined && item.index > index) {
      index = item.index;
      last = key;
    }
  }
  if (last === null) throw new Error(`a word with no kana of the table: ${word.text}`);
  return last;
}
