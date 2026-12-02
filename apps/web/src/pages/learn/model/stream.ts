import { isRuleKey } from '@nekotype/model';
import type { SessionTask, WordEntry } from '@nekotype/model/session';
import type { LearnKanaKey, RuleKey, Track } from '@nekotype/shared/types';
import type { WordItem } from '@/entities/prompt';
import { canonicalFor } from '@/entities/learn';
import type { TokenAnswer } from '@/entities/learn';
import type { KanaWordMark } from '@/shared/ui/kana-word';
import { compile, errorTarget, isComplete, ruleError, start, step, view } from '../lib/prompt';
import type { MatchState, Matcher } from '../lib/prompt';
import { MARKED_ERROR, typedError } from '../lib/feedback';
import { tokenRomaji, wordRomaji } from '../lib/token-romaji';
import { answerTokens, tokenAnswers } from '../lib/typed-answer';
import type { TypedKey } from '../lib/typed-answer';
import { introductionRun } from './introduction';
import type {
  BuiltTask,
  HeldScreen,
  Judged,
  SessionStore,
  TaskContext,
  TaskPort,
  TaskRun,
} from './session';

// The stream mechanic of a session (P9 plan, D21, D22): a word typed as one stream, token by token,
// and the introduction of a rule on an example word (PR 20 adds the run). A key handler pushes the
// key and writes the DOM through the port; the answers of the tokens, their verdicts and the screens
// of the error come in `record`, which the core defers.

type Stream = {
  readonly matcher: Matcher;
  readonly track: Track;
  /** Writes the events of the finished stream and judges them; deferred by the core. */
  readonly record: (answers: readonly TokenAnswer[], store: SessionStore) => Judged;
};

/**
 * One stream: the caret stands before the token on display (`view`: the live conversion), and a
 * rejected key and a reveal belong to that token. Not to `errorTarget`, which waits on ん until the
 * next key tells `n` from `nn` and would charge it with the error of the kana after it.
 */
function streamRun({ matcher, track, record }: Stream, ctx: TaskContext): TaskRun {
  const { clock, strictness } = ctx;
  const last = matcher.tokens.length - 1;
  let port: TaskPort | null = null;
  let state: MatchState = start(matcher);
  /** Where the caret stands; the number of tokens after the last one. */
  let caret = 0;
  let buffer = '';
  let shownAt = 0;
  let keys: TypedKey[] = [];
  /** The letters of the token typed before each of `keys`. */
  let before: string[] = [];
  let done = false;

  const push = (key: string, kind: 'accepted' | 'rejected' | 'reveal', rule = false): void => {
    const accepted = kind === 'accepted';
    before.push(buffer);
    keys.push({
      t: clock.now() - shownAt,
      key,
      accepted,
      token: accepted ? null : Math.min(caret, last),
      rule,
      reveal: kind === 'reveal',
    });
  };

  // The task starts from its first token. What was already missed and revealed stays, each missed
  // key with the letters typed before it, so that it still names its kana.
  const begin = (): void => {
    keys = keys.flatMap((typed, i) =>
      typed.accepted ? [] : [{ ...typed, key: typed.reveal ? '' : (before[i] ?? '') + typed.key }],
    );
    before = keys.map(() => '');
    state = start(matcher);
    caret = 0;
    buffer = '';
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
        port.reject();
        return;
      }
      state = next;
      push(char, 'accepted');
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
          record(tokenAnswers({ matcher, state: next, keys, track, strictness }), store),
      });
    },
    reveal() {
      if (port === null || done) return null;
      push('', 'reveal');
      return tokenRomaji(matcher, Math.min(caret, last));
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

/**
 * A finished word: its events, and the screens of its answer (decisions 163, 164; D23): its first
 * wrong kana as a recall's error, the rules it broke, then the word with every error marked, its
 * reading and its meaning. A right word and a slip have the last one alone.
 */
function recordWord(
  word: WordEntry,
  item: WordItem | null,
  matcher: Matcher,
): (answers: readonly TokenAnswer[], store: SessionStore) => Judged {
  return (answers, store) => {
    const verdicts = store.recordTokens({ task: 'word', w: word.text, answers }) ?? [];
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
    const missed = wrong.length > 0 || rules.length > 0;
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
    screens.push({
      word: { kind: 'word', marks, item },
      error: missed ? MARKED_ERROR : null,
      promise: wrong,
    });
    return { wrong, miss: missed, held: true, error: null, choice: null, mixup: null, screens };
  };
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

/** A word or a rule introduction of the plan, built for the screen; null for another kind. */
export function streamTask(task: SessionTask, ctx: TaskContext): BuiltTask | null {
  if (task.kind !== 'word' && task.kind !== 'rule') return null;
  const { n, round, strictness } = ctx;
  const word = task.kind === 'word' ? task.word : task.example;
  const { text, track } = word;
  const matcher = compile([{ key: text, text }], strictness);
  const tokens = matcher.tokens.map((token) => token.glyph);
  const romaji = wordRomaji(matcher);
  if (task.kind === 'rule') {
    const { key, again } = task;
    const { marks, letters } = marksOfRule(matcher, key);
    return {
      view: { kind: 'rule', n, round, key, again, text, tokens, marks, romaji, letters },
      run: introductionRun({ key, romaji, sound: null }, ctx),
    };
  }
  const item = ctx.items.get(text) ?? null;
  return {
    view: { kind: 'word', n, round, text, tokens, reading: romaji, closing: task.closing },
    run: streamRun({ matcher, track, record: recordWord(word, item, matcher) }, ctx),
  };
}
