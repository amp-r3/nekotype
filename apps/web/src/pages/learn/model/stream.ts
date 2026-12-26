import { isRuleKey } from '@nekotype/model';
import type { SessionTask, WordEntry } from '@nekotype/model/session';
import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { isLearnKanaKey } from '@nekotype/shared/runtime';
import { tokenReading, tokenRomaji, wordPrompt, wordRomaji } from '@/entities/prompt';
import type { WordItem } from '@/entities/prompt';
import { canonicalFor, displayRomaji, mnemonicOf } from '@/entities/learn';
import type { TokenAnswer } from '@/entities/learn';
import type { KanaWordMark } from '@/shared/ui/kana-word';
import { MISSED_SHOWN } from '../lib/constants';
import { compile, errorTarget, isComplete, ruleError, start, step, view } from '../lib/prompt';
import type { MatchState, Matcher } from '../lib/prompt';
import { MARKED_ERROR, runError, typedError } from '../lib/feedback';
import { answerTokens, eraseRejected, tokenAnswers } from '../lib/typed-answer';
import { introducedIn } from '../lib/wrong-kana';
import type { TypedKey } from '../lib/typed-answer';
import { introductionRun } from './introduction';
import type {
  BuiltTask,
  HeldScreen,
  Judged,
  Particle,
  ReadLine,
  SessionStore,
  TaskContext,
  TaskPort,
  TaskRun,
  TokenMarks,
  WordUse,
} from './session';

// The stream mechanic of a session (P9 plan, D21, D22): a word typed as one stream, token by token,
// the line of a sentence, typed as a word is (P15 plan, D10), the introduction of a rule on an
// example word, the fluency run, and a row of the placement test (P11 plan, D6), which is typed as a
// run and shows nothing after it. A key handler pushes the key and writes the DOM through the port;
// the answers of the tokens, their verdicts and the screens of the error come in `record`, which the
// core defers.

type Stream = {
  readonly matcher: Matcher;
  /** Writes the events of the finished stream and judges them; deferred by the core. */
  readonly record: (answers: readonly TokenAnswer[], store: SessionStore) => Judged;
};

/**
 * One stream: the caret stands before the token on display (`view`: the live conversion), and a
 * rejected key and a reveal belong to that token. Not to `errorTarget`, which waits on ん until the
 * next key tells `n` from `nn` and would charge it with the error of the kana after it.
 */
function streamRun({ matcher, record }: Stream, ctx: TaskContext): TaskRun {
  const { clock, strictness } = ctx;
  const last = matcher.tokens.length - 1;
  let port: TaskPort | null = null;
  let state: MatchState = start(matcher);
  /** The state before each accepted key: Backspace goes back to the last one. */
  let trail: MatchState[] = [];
  /** Where the caret stands; the number of tokens after the last one. */
  let caret = 0;
  let buffer = '';
  /** The keys rejected since the last accepted one, as the screen shows them (decision 205). */
  let missed = '';
  /** The token the last reveal was for: a second Esc there records nothing (decision 206). */
  let revealed: number | null = null;
  let shownAt = 0;
  let keys: TypedKey[] = [];
  /** The letters of the token typed before each of `keys`. */
  let before: string[] = [];
  let done = false;

  const push = (
    key: string,
    kind: 'accepted' | 'rejected' | 'reveal' | 'erase',
    rule = false,
  ): void => {
    const accepted = kind === 'accepted';
    before.push(buffer);
    keys.push({
      t: clock.now() - shownAt,
      key,
      accepted,
      token: accepted ? null : Math.min(caret, last),
      rule,
      reveal: kind === 'reveal',
      erase: kind === 'erase',
      erased: false,
    });
  };

  // A rejected key after the key at `at` was typed after its letter: the letter goes into it, so
  // that it still names the kana it named when it was typed, as a recall's first error does.
  const carry = (at: number, letter: string): void => {
    for (let i = at + 1; i < keys.length; i++) {
      const typed = keys[i];
      const typedBefore = before[i] ?? '';
      if (typed === undefined || typed.reveal || typed.erase) continue;
      if (typedBefore.endsWith(letter)) {
        keys[i] = { ...typed, key: letter + typed.key };
        before[i] = typedBefore.slice(0, typedBefore.length - letter.length);
      }
      return;
    }
  };

  const showMissed = (current: TaskPort, next: string): void => {
    if (next === missed) return;
    missed = next;
    current.setMissed(next);
  };

  // The task starts from its first token. What was already missed and revealed stays, each missed
  // key with the letters typed before it, so that it still names its kana; a Backspace goes.
  const begin = (): void => {
    keys = keys.flatMap((typed, i) =>
      typed.accepted || typed.erase
        ? []
        : [{ ...typed, key: typed.reveal ? '' : (before[i] ?? '') + typed.key }],
    );
    before = keys.map(() => '');
    state = start(matcher);
    trail = [];
    caret = 0;
    buffer = '';
    missed = '';
    // `revealed` stays, as the reveal it stands for does: Esc there again counts nothing more.
    shownAt = clock.now();
  };

  return {
    attach(next) {
      port = next;
      begin();
    },
    type(char) {
      if (port === null || done) return;
      const next = step(matcher, state, char);
      if (next === null) {
        // `ruleError` speaks of the `errorTarget` token.
        const own = errorTarget(matcher, state) === Math.min(caret, last);
        push(char, 'rejected', own && ruleError(matcher, state, char));
        showMissed(port, (missed + char).slice(-MISSED_SHOWN));
        port.reject();
        return;
      }
      trail.push(state);
      state = next;
      push(char, 'accepted');
      showMissed(port, '');
      const shown = view(matcher, next);
      buffer = shown.pendingLatin;
      port.setBuffer(buffer);
      if (shown.displayedTokens !== caret) {
        caret = shown.displayedTokens;
        port.setToken(caret);
        ctx.clearReveal();
      }
      if (!isComplete(matcher, next)) return;
      done = true;
      port.finish('correct');
      ctx.answered({
        key: null,
        record: (store) =>
          record(
            tokenAnswers({
              matcher,
              state: next,
              keys,
              strictness,
              introduced: introducedIn(ctx.view),
            }),
            store,
          ),
      });
    },
    reveal() {
      if (port === null || done) return null;
      const token = Math.min(caret, last);
      // A reveal takes every rejected key away (P16 plan, D8); they stay errors.
      showMissed(port, '');
      if (revealed !== token) push('', 'reveal');
      revealed = token;
      return { answer: tokenRomaji(matcher, token), token };
    },
    erase() {
      if (port === null || done) return;
      if (missed !== '') {
        // The last rejected key not yet erased is taken back, one a press (D8): alone in its token
        // it is a typo (P16 plan, D3). The mark ends the keys rejected in a row: those after it name
        // no kana (ADR 132).
        eraseRejected(keys);
        push('', 'erase');
        showMissed(port, missed.slice(0, -1));
        return;
      }
      // Only what the token on display has not made a kana yet: a kana typed in full stays, and so
      // does a ん that a later letter confirmed.
      const previous = trail[trail.length - 1];
      if (buffer === '' || previous === undefined) return;
      const shown = view(matcher, previous);
      if (shown.displayedTokens !== caret) return;
      trail.pop();
      state = previous;
      // The erased key leaves the answer, so it is timed from the keys that stay, never earlier.
      // A Backspace mark takes its place: the intervals break there, and so do the keys read after
      // a miss (ADR 132), as the accepted key broke them.
      let at = keys.length - 1;
      while (at >= 0 && keys[at]?.accepted !== true) at -= 1;
      const erased = keys[at];
      if (erased !== undefined) {
        keys[at] = {
          ...erased,
          key: '',
          accepted: false,
          token: Math.min(caret, last),
          erase: true,
        };
        carry(at, erased.key);
      }
      buffer = shown.pendingLatin;
      port.setBuffer(buffer);
    },
    choose: () => undefined,
    restart() {
      if (port === null || done) return false;
      begin();
      port.reset();
      return true;
    },
  };
}

/** A word or a line read: what its recorded answers were judged to be. */
export type ReadingDone = {
  /** The kana judged `wrong`, each once. */
  readonly wrong: readonly LearnKanaKey[];
  /** A kana was wrong or a rule was broken; a slip is neither. */
  readonly missed: boolean;
  /** Every error, by token. */
  readonly marks: TokenMarks;
  /** The screens of the errors: the first wrong kana as a recall's error, then the rules broken. */
  readonly screens: readonly HeldScreen[];
};

/** What follows a word or a line read, once its events are written: its last screens, or a question. */
export type AfterReading = (done: ReadingDone, store: SessionStore) => Judged;

/**
 * A finished word or line, `text`: its events, then the screens of its errors and what `after` puts
 * behind them.
 */
function recordWord(
  text: string,
  matcher: Matcher,
  after: AfterReading,
): (answers: readonly TokenAnswer[], store: SessionStore) => Judged {
  return (answers, store) => {
    const verdicts = store.recordTokens({ task: 'word', w: text, answers }) ?? [];
    const tokens = answerTokens(matcher);
    const marks: Record<number, KanaWordMark> = {};
    const ruleMarks: Record<number, KanaWordMark> = {};
    const rules: RuleKey[] = [];
    /** The kana judged `wrong`, each once, with its first wrong token and the kana that one named. */
    const errors = new Map<
      LearnKanaKey,
      { readonly token: number; readonly named: TokenAnswer['wrong'] }
    >();
    // The verdicts are those of the kana: a rule's answer grades none.
    let kana = 0;
    answers.forEach((answer, i) => {
      const token = tokens[i];
      const { key } = answer;
      if (token === undefined) return;
      if (isRuleKey(key)) {
        if (answer.ok) return;
        ruleMarks[token] = 'rule';
        marks[token] = 'rule';
        if (!rules.includes(key)) rules.push(key);
        return;
      }
      const verdict = verdicts[kana];
      kana += 1;
      if (verdict !== 'wrong') return;
      marks[token] = 'wrong';
      if (!errors.has(key)) errors.set(key, { token, named: answer.wrong });
    });

    const wrong = [...errors.keys()];
    const screens: HeldScreen[] = [];
    for (const [key, { token, named }] of [...errors].slice(0, 1)) {
      // ん as this word is typed: `nn` where one `n` does not complete it (ADR 128).
      const romaji = matcher.tokens[token]?.kind === 'n' ? tokenRomaji(matcher, token) : undefined;
      screens.push({
        word: { kind: 'kana', key },
        error: typedError(key, named, romaji),
        promise: [key],
      });
    }
    if (rules.length > 0) {
      screens.push({
        word: { kind: 'rule', rules, marks: ruleMarks },
        error: MARKED_ERROR,
        promise: [],
      });
    }
    return after({ wrong, missed: screens.length > 0, marks, screens }, store);
  };
}

/** A word that ends with itself: every error marked, its reading and its meaning (decision 163). */
function withItsMeaning(item: WordItem | null): AfterReading {
  return ({ wrong, missed, marks, screens }) => ({
    wrong,
    miss: missed,
    held: true,
    error: null,
    choice: null,
    mixup: null,
    screens: [
      ...screens,
      {
        word: { kind: 'word', marks, item },
        error: missed ? MARKED_ERROR : null,
        promise: wrong,
      },
    ],
  });
}

/**
 * A finished fluency run (decision 173): one event per kana, one screen: the run with its wrong
 * kana marked, `done` or the pair of the first one, and the promise naming every wrong kana.
 * Each kana is in the run once, so the token of an answer is its position.
 */
function recordRun(
  keys: readonly LearnKanaKey[],
): (answers: readonly TokenAnswer[], store: SessionStore) => Judged {
  return (answers, store) => {
    const verdicts = store.recordTokens({ task: 'fluency', w: null, answers }) ?? [];
    const marks: Record<number, KanaWordMark> = {};
    const wrong: LearnKanaKey[] = [];
    let first: { readonly key: LearnKanaKey; readonly named: LearnKanaKey | null } | null = null;
    answers.forEach((answer, i) => {
      const key = keys[i];
      if (key === undefined || verdicts[i] !== 'wrong') return;
      marks[i] = 'wrong';
      if (wrong.includes(key)) return;
      wrong.push(key);
      first ??= { key, named: answer.wrong };
    });
    return {
      wrong,
      miss: wrong.length > 0,
      held: true,
      error: null,
      choice: null,
      mixup: null,
      screens: [{ word: { kind: 'run', marks }, error: runError(first), promise: wrong }],
    };
  };
}

/**
 * A recorded row of the placement test (P11 plan, D6): one `place` answer per kana, and nothing
 * shown, held or marked; the kana with a `wrong` verdict go to the plan, which judges the row.
 */
function recordPlace(
  keys: readonly LearnKanaKey[],
): (answers: readonly TokenAnswer[], store: SessionStore) => Judged {
  return (answers, store) => {
    const verdicts = store.recordTokens({ task: 'place', w: null, answers });
    const wrong: LearnKanaKey[] = [];
    // A row the store could not record places nothing: none of its kana counts as known.
    answers.forEach((_, i) => {
      const key = keys[i];
      const known = verdicts !== null && verdicts[i] !== 'wrong';
      if (key !== undefined && !known && !wrong.includes(key)) wrong.push(key);
    });
    return { wrong, miss: false, held: false, error: null, choice: null, mixup: null };
  };
}

/** Kana typed in a row, one prompt each: the stream knows no word, so a ん before a vowel stays `n`. */
function lineOf(keys: readonly LearnKanaKey[], strictness: TaskContext['strictness']): Matcher {
  return compile(
    keys.map((key) => ({ key, text: key.slice(key.indexOf(':') + 1) })),
    strictness,
  );
}

/** The tokens of an example that hold its rule, and the letters of its romaji that the rule gives. */
function marksOfRule(
  matcher: Matcher,
  rule: RuleKey,
): { readonly marks: Record<number, KanaWordMark>; readonly letters: readonly number[] } {
  const marks: Record<number, KanaWordMark> = {};
  const letters: number[] = [];
  let from = 0;
  matcher.tokens.forEach((token, index) => {
    const romaji = tokenRomaji(matcher, index);
    const own = token.kind === 'choonpu' ? 'rule:choon' : 'rule:sokuon';
    if (own === rule && (token.sokuon || token.kind === 'choonpu' || token.kind === 'sokuon')) {
      marks[index] = 'eye';
      // A merged っX is X with its first letter doubled (both are the rule's), or with a small っ
      // spelled before it.
      const plain = token.kanaKey === null ? 0 : canonicalFor(token.kanaKey).length;
      const added = romaji.length - plain;
      const count = token.sokuon && added === 1 ? 2 : added;
      for (let i = 0; i < count; i++) letters.push(from + i);
    }
    from += romaji.length;
  });
  return { marks, letters };
}

/**
 * The mnemonic a reveal shows for each token, taken when the task is shown (P16 plan, D9): a merged
 * っX has that of X; っ, ー and a kana without one have none, nor has the particle は shown as `wa`:
 * the mnemonic says `ha`.
 */
export function mnemonicsOf(matcher: Matcher): readonly (string | null)[] {
  return matcher.tokens.map(({ kanaKey }, index) =>
    kanaKey !== null &&
    isLearnKanaKey(kanaKey) &&
    tokenRomaji(matcher, index).endsWith(displayRomaji(kanaKey))
      ? mnemonicOf(kanaKey)
      : null,
  );
}

/** A text as a stream takes it: a word, or the line of a sentence. */
export type StreamLine = ReadLine & { readonly matcher: Matcher };

export function streamLine(
  word: Pick<WordItem, 'text' | 'readingHints'>,
  strictness: TaskContext['strictness'],
): StreamLine {
  const { readingHints = [] } = word;
  const matcher = compile([wordPrompt(word)], strictness);
  const tokens = matcher.tokens.map((token) => token.glyph);
  const readings = tokens.map((_, index) => tokenReading(matcher, index, readingHints));
  const particles = new Map<string, Particle>();
  tokens.forEach((kana, index) => {
    const said = readings[index];
    if (said === undefined || particles.has(kana)) return;
    if (!readingHints.some(({ tokenIndex }) => tokenIndex === index)) return;
    const typed = tokenRomaji(matcher, index);
    particles.set(kana, { kana, said, typed: typed === said ? null : typed });
  });
  return { matcher, tokens, readings, particles: [...particles.values()] };
}

/** A word of the session by its text; `reading` is its readings joined. */
export function wordLine(
  text: string,
  { items, strictness }: Pick<TaskContext, 'items' | 'strictness'>,
): StreamLine & { readonly reading: string } {
  const line = streamLine(items.get(text) ?? { text }, strictness);
  return { ...line, reading: line.readings.join('') };
}

/** The typing of a word or of a line: `after` is what its answer leads to. */
export function readingRun(
  text: string,
  matcher: Matcher,
  ctx: TaskContext,
  after: AfterReading,
): TaskRun {
  return streamRun({ matcher, record: recordWord(text, matcher, after) }, ctx);
}

/** A word to type: `use` is what for, `after` what its answer leads to. */
export function wordTask(
  word: WordEntry,
  { use, closing = false }: { readonly use: WordUse; readonly closing?: boolean },
  ctx: TaskContext,
  after: AfterReading,
): BuiltTask {
  const { text } = word;
  const { matcher, tokens, reading, particles } = wordLine(text, ctx);
  return {
    view: {
      kind: 'word',
      n: ctx.n,
      round: ctx.round,
      use,
      text,
      tokens,
      reading,
      particles,
      closing,
      mnemonics: mnemonicsOf(matcher),
    },
    run: readingRun(text, matcher, ctx, after),
  };
}

/** A word, a rule introduction or a fluency run of the plan, built for the screen; else null. */
export function streamTask(task: SessionTask, ctx: TaskContext): BuiltTask | null {
  if (task.kind === 'fluency') {
    const { keys } = task;
    if (keys.length === 0) return null;
    const matcher = lineOf(keys, ctx.strictness);
    return {
      view: {
        kind: 'run',
        n: ctx.n,
        round: ctx.round,
        tokens: matcher.tokens.map((token) => token.glyph),
        keys,
        mnemonics: mnemonicsOf(matcher),
      },
      run: streamRun({ matcher, record: recordRun(keys) }, ctx),
    };
  }
  if (task.kind === 'place') {
    const { keys, row } = task;
    if (keys.length === 0) return null;
    const matcher = lineOf(keys, ctx.strictness);
    return {
      view: {
        kind: 'place',
        n: ctx.n,
        round: null,
        row,
        tokens: matcher.tokens.map((token) => token.glyph),
        keys,
      },
      run: streamRun({ matcher, record: recordPlace(keys) }, ctx),
    };
  }
  if (task.kind === 'word') {
    const { word, closing } = task;
    const item = ctx.items.get(word.text) ?? null;
    return wordTask(word, { use: 'read', closing }, ctx, withItsMeaning(item));
  }
  if (task.kind !== 'rule') return null;
  const { n, round } = ctx;
  const { key, again, example } = task;
  const { text } = example;
  const { matcher, tokens } = wordLine(text, ctx);
  // An introduction takes only the romaji it shows, so it is the one that is typed.
  const romaji = wordRomaji(matcher);
  const { marks, letters } = marksOfRule(matcher, key);
  return {
    view: { kind: 'rule', n, round, key, again, text, tokens, marks, romaji, letters },
    run: introductionRun({ key, romaji, sound: null }, ctx),
  };
}
