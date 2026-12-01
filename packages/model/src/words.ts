import { readingTokens } from '@nekotype/engine';
import type { LearnKanaKey, RuleKey, Track } from '@nekotype/shared/types';
import type { ModelState } from './fold';
import { ITEMS } from './items';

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

/** Every kana of the word introduced, and every rule it needs introduced. */
export function isReadable(state: ModelState, word: WordEntry): boolean {
  for (const rule of word.rules) if (!state.rules.has(rule)) return false;
  return kanaIntroduced(state, word);
}

/** Every kana of the word introduced: readable once its rules are (D15). Not part of the index. */
export function kanaIntroduced(state: ModelState, word: WordEntry): boolean {
  for (const key of word.keys) if (!state.items.has(key)) return false;
  return true;
}
