import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { isLearnKanaKey } from '@nekotype/shared/runtime';
import { trackOfKey } from '@/entities/learn';
import type { Keystroke, TokenAnswer } from '@/entities/learn';
import {
  committedTimings,
  type Matcher,
  type MatchState,
  type Strictness,
  type Token,
} from './prompt';
import { looksLike, namedKana, wrongKana } from './wrong-kana';

// A word or a run is typed as one stream, and each of its tokens gets its own answer (P9 plan,
// D22). The key handler only pushes a `TypedKey`; the answers are worked out once the task is
// finished, in the deferred callback, never in a key handler.

/** One key of a typed stream. It stays in memory: the answers keep only `t` and `accepted`. */
export type TypedKey = {
  /** ms from the task shown. */
  readonly t: number;
  /** The character typed; Esc, "I don't know" and Backspace have none (''). */
  readonly key: string;
  readonly accepted: boolean;
  /** Not an accepted key: the token the caret stood before. An accepted key: null. */
  readonly token: number | null;
  /** A rejected key that `ruleError` calls a rule error. */
  readonly rule: boolean;
  /** Esc or "I don't know". */
  readonly reveal: boolean;
  /**
   * Backspace (design decision 205). No error: it breaks the key intervals and ends the keys
   * rejected in a row. The letter it erased is no longer among the keys.
   */
  readonly erase: boolean;
  /**
   * A rejected key taken back with a Backspace while it stood on screen (P16 plan, D3): the only
   * rejected key of its token makes it a typo.
   */
  readonly erased: boolean;
};

/**
 * A Backspace while rejected keys stand on screen takes back the last one not yet erased: marks it
 * `erased` in place (P16 plan, D3, D8). The caller pushes the Backspace mark after it.
 */
export function eraseRejected(keys: TypedKey[]): void {
  for (let i = keys.length - 1; i >= 0; i--) {
    const typed = keys[i];
    // Only a key rejected since the last accepted one stands on screen.
    if (typed === undefined || typed.accepted) return;
    // A Backspace takes one letter a press (D8): the ones it took before are passed over.
    if (typed.reveal || typed.erase || typed.erased) continue;
    keys[i] = { ...typed, erased: true };
    return;
  }
}

/** `misses` is stored as one digit (the log's `misses`, 0–9). */
const MISSES_MAX = 9;

// The doubling a merged っX is typed with: a leading small-tsu spelling, or a first letter that the
// second repeats (`kk`, `tt`), with `tch` (っち) as its one exception, whose `t` doubles a `c`.
const SMALL_TSU = /^(?:xtsu|ltsu|xtu|ltu)/;

function withoutDoubling(typed: string): string {
  const small = SMALL_TSU.exec(typed);
  if (small !== null) return typed.slice(small[0].length);
  if (typed.length > 1 && (typed[0] === typed[1] || typed.startsWith('tch'))) return typed.slice(1);
  return typed;
}

function ruleOf(kind: string): RuleKey {
  return kind === 'choonpu' ? 'rule:choon' : 'rule:sokuon';
}

/** How many answers a token gives: a merged っX the rule's and X's, a kana that is no item none. */
function answersOf(token: Token): number {
  if (token.kind === 'skip') return 0;
  if (token.kind === 'sokuon' || token.kind === 'choonpu') return 1;
  if (token.kanaKey === null || !isLearnKanaKey(token.kanaKey)) return 0;
  return token.sokuon ? 2 : 1;
}

/** The token of each answer of `tokenAnswers`, in the same order. */
export function answerTokens(matcher: Matcher): readonly number[] {
  return matcher.tokens.flatMap((token, index) =>
    Array.from({ length: answersOf(token) }, () => index),
  );
}

/**
 * The answers of a finished word or run, in reading order; a merged っX gives the rule's, then X's.
 * It answers every token of `matcher`: one matcher per word or run, never compacted.
 */
export function tokenAnswers(input: {
  readonly matcher: Matcher;
  readonly state: MatchState;
  readonly keys: readonly TypedKey[];
  readonly strictness: Strictness;
  /** Whether a kana is introduced: only those can be named as a similar kana (ADR 132). */
  readonly introduced: (key: LearnKanaKey) => boolean;
}): readonly TokenAnswer[] {
  const { matcher, state, keys, strictness, introduced } = input;
  // The accepted keys of the task, in order; the matcher numbers them from `base`.
  const accepted = keys.filter((key) => key.accepted);
  const base = state.keys - accepted.length;
  const owner = new Map<number, number>();
  const ends = new Map<number, number>();
  const timedTokens = new Set<number>();
  const untimed = (token: number): boolean => token >= 0 && !timedTokens.has(token);
  const nextUntimed = (after: number): number => {
    let token = after + 1;
    while (matcher.tokens[token]?.kind === 'skip') token += 1;
    return token;
  };
  for (const timing of committedTimings(matcher, state)) {
    timedTokens.add(timing.tokenIndex);
    for (let k = timing.firstKey; k <= timing.lastKey; k += 1)
      owner.set(k - base, timing.tokenIndex);
  }
  // A finished stream can leave its last ん without a timing: relaxed `hon` is ん by `n` on one path
  // and the start of `nn` on another. Its keys are the accepted ones after the last timed token.
  let current = -1;
  accepted.forEach((key, i) => {
    const timed = owner.get(i);
    if (timed === undefined) {
      if (!untimed(current)) current = nextUntimed(current);
      owner.set(i, current);
    } else {
      current = timed;
    }
    ends.set(current, key.t);
  });
  // The keys of each token: an accepted key by the timings, any other by its `token`.
  const byToken = new Map<number, TypedKey[]>();
  let a = 0;
  for (const key of keys) {
    const token = key.accepted ? owner.get(a++) : key.token;
    if (token === undefined || token === null) continue;
    const own = byToken.get(token);
    if (own === undefined) byToken.set(token, [key]);
    else own.push(key);
  }

  const answers: TokenAnswer[] = [];
  let since = 0;
  matcher.tokens.forEach((token, index) => {
    if (token.kind === 'skip') return;
    const own = byToken.get(index) ?? [];
    const from = since;
    since = ends.get(index) ?? since;
    // A typo (P16 plan, D3): the token's only rejected key was erased at once, and no reveal.
    const rejected = own.filter((typed) => !typed.accepted && !typed.reveal && !typed.erase);
    const reveal = own.some((typed) => typed.reveal);
    const typo = !reveal && rejected.length === 1 && rejected[0]?.erased === true;
    if (token.kind === 'sokuon' || token.kind === 'choonpu') {
      // Every rejected key and a reveal is an error of the rule; a Backspace and a typo are none.
      const errors = typo ? 0 : own.filter((key) => !key.accepted && !key.erase).length;
      answers.push(ruleAnswer(ruleOf(token.kind), errors));
      return;
    }
    const key = token.kanaKey;
    if (key === null || !isLearnKanaKey(key)) return;
    if (token.sokuon) {
      const ruleErrors = own.filter((typed) => typed.rule && !typed.accepted).length;
      answers.push(ruleAnswer('rule:sokuon', typo ? 0 : ruleErrors + (reveal ? 1 : 0)));
    }
    const misses = rejected.filter((typed) => !typed.rule);
    const named = lacksN(matcher, index, byToken, misses[0])
      ? null
      : wrongOf(own, misses[0], token.sokuon, key, strictness, introduced);
    answers.push({
      key,
      ok: misses.length === 0 && !reveal,
      hint: reveal,
      // A typo names a kana only when it looks like the one asked, so it is a slip (P16 plan, D3).
      wrong: typo && named !== null && !looksLike(key, named) ? null : named,
      misses: Math.min(MISSES_MAX, misses.length),
      keystrokes: own.map((typed): Keystroke => ({ t: typed.t - from, accepted: typed.accepted })),
    });
  });
  return answers;
}

function ruleAnswer(key: RuleKey, errors: number): TokenAnswer {
  return {
    key,
    ok: errors === 0,
    hint: false,
    wrong: null,
    misses: Math.min(MISSES_MAX, errors),
    keystrokes: [],
  };
}

// `konna` for strict こんな: `nn` closed ん, so `a` is rejected at な, though the learner meant the
// second `n` for it. The miss names no kana: it is a missing `n`, not あ read for な (ADR 128).
function lacksN(
  matcher: Matcher,
  index: number,
  byToken: ReadonlyMap<number, readonly TypedKey[]>,
  miss: TypedKey | undefined,
): boolean {
  if (miss === undefined || matcher.tokens[index - 1]?.kind !== 'n') return false;
  const typedOf = (token: number, until?: TypedKey): string => {
    const own = byToken.get(token) ?? [];
    return (until === undefined ? own : own.slice(0, own.indexOf(until)))
      .filter((typed) => typed.accepted)
      .map((typed) => typed.key)
      .join('')
      .toLowerCase();
  };
  if (typedOf(index - 1) !== 'nn' || typedOf(index, miss) !== '') return false;
  const continued = `n${miss.key.toLowerCase()}`;
  return matcher.tokens[index]?.spellings.some(({ text }) => text.startsWith(continued)) === true;
}

// The kana that the token's letters typed before its first miss, plus that key, spell (P7 plan,
// D18); on a merged っX, without the doubling when the letters with it spell none. Else a kana that
// looks like the one asked, as a recall names it (ADR 132).
function wrongOf(
  own: readonly TypedKey[],
  miss: TypedKey | undefined,
  sokuon: boolean,
  asked: LearnKanaKey,
  strictness: Strictness,
  introduced: (key: LearnKanaKey) => boolean,
): TokenAnswer['wrong'] {
  if (miss === undefined) return null;
  const at = own.indexOf(miss);
  const before = own.slice(0, at).filter((typed) => typed.accepted);
  let typed = (before.map((key) => key.key).join('') + miss.key).toLowerCase();
  const track = trackOfKey(asked);
  if (sokuon && wrongKana(track, strictness, typed) === null) typed = withoutDoubling(typed);
  // The keys rejected right after the miss, up to the next accepted key, reveal or Backspace.
  let more = '';
  for (const key of own.slice(at + 1)) {
    if (key.accepted || key.reveal || key.rule || key.erase) break;
    more += key.key.toLowerCase();
  }
  return namedKana({ asked, strictness, typed, more, introduced });
}
