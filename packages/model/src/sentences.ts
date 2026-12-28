import { readingTokens } from '@nekotype/engine';
import type { LearnKanaKey, RuleKey, WordKey } from '@nekotype/shared/types';
import type { ModelState } from './fold';
import { ITEMS } from './items';
import { isReadable } from './words';

// When a sentence of P15 is open (docs/spec/learning-sentences.md, "When a sentence is open").

/** A sentence as the opening rule reads it. */
export type SentenceEntry = {
  /** The kana of its text, each once; a merged っX gives X. */
  readonly keys: readonly LearnKanaKey[];
  /** The rules it needs, each once. */
  readonly rules: readonly RuleKey[];
  /** The words of the set in it. */
  readonly words: readonly WordKey[];
};

/** The space between words and the marks of a line, none of which is typed. */
const NOT_TYPED = /[ 、。！？]/g;

/**
 * The entry of a sentence, from its text and the main spellings of its words. Unlike a word, its
 * kana may be of both tracks. Null when a character is not a mark of a line, っ, ー or a kana of the
 * model.
 */
export function sentenceEntry(text: string, words: readonly string[]): SentenceEntry | null {
  const tokens = readingTokens(text.replace(NOT_TYPED, ''));
  if (tokens === null) return null;
  const keys = new Set<LearnKanaKey>();
  const rules = new Set<RuleKey>();
  for (const token of tokens) {
    if (token.kind === 'kana') {
      const key: LearnKanaKey = `${token.script}:${token.kana}`;
      if (!ITEMS.has(key)) return null;
      keys.add(key);
    } else {
      rules.add(token.kind === 'sokuon' ? 'rule:sokuon' : 'rule:choon');
    }
  }
  return {
    keys: [...keys],
    rules: [...rules],
    words: words.map((word): WordKey => `word:${word}`),
  };
}

/**
 * Its kana and rules are readable as those of a word, and every word of the set in it is learned,
 * or said to be known and answered right. A word being learned, again or not, closes it.
 */
export function isSentenceOpen(state: ModelState, sentence: SentenceEntry, now: number): boolean {
  return (
    sentence.words.every((key) => {
      const phase = state.words.get(key)?.phase;
      return phase === 'learned' || phase === 'known';
    }) && isReadable(state, sentence, now)
  );
}
