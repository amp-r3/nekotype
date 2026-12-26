import { createEngine, engineTable } from '@nekotype/engine';
import type { Engine, Matcher, PromptItem, ReadingHint, Strictness } from '@nekotype/engine';
import type { WordItem } from '../model/content';

// The romaji of a word (learning-tasks.md, "Displayed romaji"). What is typed: the hint of a rule's
// example and what Esc reveals, `tokenRomaji`, which the engine always takes. What is said: the
// reading of an answered word, `tokenReading`; it differs at a particle in strict mode.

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

/** The romaji a token is read as: a particle as it is said, in both modes; else what is typed. */
export function tokenReading(
  matcher: Matcher,
  index: number,
  hints: readonly ReadingHint[] = [],
): string {
  const hint = hints.find(({ tokenIndex }) => tokenIndex === index);
  return hint?.learner[0] ?? tokenRomaji(matcher, index);
}

/** The romaji of a whole word: as it is typed or, with its `hints`, as it is read. */
export function wordRomaji(matcher: Matcher, hints: readonly ReadingHint[] = []): string {
  return matcher.tokens.map((_, index) => tokenReading(matcher, index, hints)).join('');
}

let engine: Engine | null = null;

/**
 * The reading a word task shows, for a word outside a session. The engine is created on the first
 * call, so a consumer of the slice that reads no word pays nothing for it.
 */
export function wordReading(
  word: Pick<WordItem, 'text' | 'readingHints'>,
  strictness: Strictness,
): string {
  engine ??= createEngine(engineTable);
  return wordRomaji(engine.compile([wordPrompt(word)], strictness), word.readingHints);
}
