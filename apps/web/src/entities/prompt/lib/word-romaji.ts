import { createEngine, engineTable } from '@nekotype/engine';
import type { Engine, Matcher, PromptItem, Strictness } from '@nekotype/engine';
import type { WordItem } from '../model/content';

// The romaji a word shows: the reading of an answered word, the hint of a rule's example and what
// Esc reveals. It is the displayed romaji of learning (learning-tasks.md), and it can always be typed.

/** A word as the engine compiles it, with the readings of its particles. */
export function wordPrompt({
  text,
  readingHints = [],
}: Pick<WordItem, 'text' | 'readingHints'>): PromptItem {
  return { key: text, text, readingHints };
}

/**
 * The romaji shown for a token of a compiled word: its first spelling, with the doubling of a merged
 * っX, `-` for ー and, in relaxed mode, the reading of a particle (は `wa`). ん is `n` (decision 96), and `nn` only where one `n` does not complete it: before
 * a vowel or `y`, and in strict mode before the n row.
 */
export function tokenRomaji(matcher: Matcher, index: number): string {
  const token = matcher.tokens[index];
  const first = token?.spellings[0];
  if (token === undefined || first === undefined) return '';
  if (token.kind !== 'n') return first.text;
  const bare = token.spellings.find((spelling) => spelling.text === 'n');
  // The spelling of the next token that the word shows is its first one.
  const enough = bare !== undefined && (bare.next === null || bare.next.includes(0));
  return enough ? 'n' : first.text;
}

/** The romaji of a whole word, token by token. */
export function wordRomaji(matcher: Matcher): string {
  return matcher.tokens.map((_, index) => tokenRomaji(matcher, index)).join('');
}

let engine: Engine | null = null;

/**
 * The romaji a word task shows for a word outside a session. The engine is created on the first
 * call, so a consumer of the slice that reads no word pays nothing for it.
 */
export function wordReading(
  word: Pick<WordItem, 'text' | 'readingHints'>,
  strictness: Strictness,
): string {
  engine ??= createEngine(engineTable);
  return wordRomaji(engine.compile([wordPrompt(word)], strictness));
}
