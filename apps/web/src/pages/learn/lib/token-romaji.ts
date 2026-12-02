import type { Matcher } from './prompt';

// The romaji a word shows: the reading of an answered word, the hint of a rule's example and what
// Esc reveals. It is the displayed romaji of learning (learning.md), and it can always be typed.

/**
 * The romaji shown for a token of a compiled word: its first spelling, with the doubling of a merged
 * っX and `-` for ー. ん is `n` (decision 96), and `nn` only where one `n` does not complete it: before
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
