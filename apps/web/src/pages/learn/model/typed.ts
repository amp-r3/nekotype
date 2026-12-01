import { MISSES_MAX } from '@nekotype/shared/runtime';
import type { SessionTask } from '@nekotype/model/session';
import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { chartRows, displayRomaji, keyOf, trackOfKey } from '@/entities/learn';
import type { Keystroke } from '@/entities/learn';
import { compile, isComplete, start, step } from '../lib/prompt';
import type { MatchState, Matcher } from '../lib/prompt';
import { typedError } from '../lib/feedback';
import { wrongKana } from '../lib/wrong-kana';
import type {
  BuiltTask,
  IntroductionRow,
  Judged,
  TaskContext,
  TaskPort,
  TaskRun,
  TaskView,
} from './session';

// The typed mechanic of a session (P9 plan, D21): a task answered by typing the romaji of one kana.
// An introduction takes only the romaji it shows; a recall takes every spelling of the strictness
// (PR 19 adds the build). A key handler pushes the key and writes the DOM through the port; the
// verdict, the kana a wrong answer named and the feedback come in `record`, which the core defers.

function kanaOfKey(key: LearnKanaKey): string {
  return key.slice(key.indexOf(':') + 1);
}

/** The row of `key` in the table, with the kana of it that are no longer locked. */
function rowOf(view: LearnView | null, key: LearnKanaKey): IntroductionRow {
  const track = trackOfKey(key);
  const own = kanaOfKey(key);
  const row = chartRows(track).find((each) => each.kana.includes(own));
  // Every kana of the model stands in a row of its table.
  const kana = row === undefined ? [own] : row.kana.filter((each) => each !== null);
  const known = kana.filter((each) => {
    const state = view?.kana.get(keyOf(track, each))?.state;
    return each !== own && state !== undefined && state !== 'locked';
  });
  return { id: `${track}:${row?.id ?? ''}`, kana, known };
}

const NOTHING_WRONG: Judged = {
  wrong: [],
  miss: false,
  held: false,
  error: null,
  choice: null,
  mixup: null,
};

// An introduction takes only the romaji it shows (ADR 062): another spelling of the kana is a
// rejected key, so the ghost hint and the typed letters always agree. Nothing is timed or judged.
function introductionRun(key: LearnKanaKey, romaji: string, ctx: TaskContext): TaskRun {
  let port: TaskPort | null = null;
  let typed = 0;
  return {
    attach(next) {
      port = next;
      typed = 0;
    },
    type(char) {
      if (port === null || typed === romaji.length) return;
      if (romaji[typed] !== char) {
        port.reject();
        return;
      }
      typed += 1;
      port.type(typed);
      if (typed < romaji.length) return;
      port.finish('correct');
      ctx.answered({
        key,
        record: (store) => {
          store.introduce(key);
          return NOTHING_WRONG;
        },
      });
    },
    reveal: () => null,
    choose: () => undefined,
    restart() {
      if (port === null) return false;
      typed = 0;
      port.reset();
      return true;
    },
  };
}

// A recall: the kana is typed in full whatever happens; a rejected key or a reveal makes the answer
// not `ok`, and the store's verdict says whether it was a slip or an error (D7).
function recallRun(key: LearnKanaKey, ctx: TaskContext): TaskRun {
  const { clock, strictness } = ctx;
  const matcher: Matcher = compile([{ key, text: kanaOfKey(key) }], strictness);
  let port: TaskPort | null = null;
  let state: MatchState = start(matcher);
  let typed = '';
  let keystrokes: Keystroke[] = [];
  let shownAt = 0;
  let ok = true;
  /** Keys rejected so far, at most `MISSES_MAX`. */
  let rejected = 0;
  /** The romaji was shown (Esc or the button): a `hint` in the log. */
  let revealed = false;
  /** The romaji typed up to and including the first rejected key; null for none. */
  let firstError: string | null = null;
  let done = false;

  const begin = (): void => {
    state = start(matcher);
    typed = '';
    keystrokes = [];
    shownAt = clock.now();
  };

  const complete = (current: TaskPort): void => {
    done = true;
    const answer = {
      keystrokes: [...keystrokes],
      ok,
      misses: rejected,
      hint: revealed,
      firstError,
    };
    // A clean answer is right whatever the verdict says; any other waits for it.
    if (answer.ok) current.finish('correct');
    ctx.answered({
      key,
      record: (store) => {
        // The kana the typed romaji named is worked out here, not in the key handler (D21).
        const wrong =
          answer.firstError === null
            ? null
            : wrongKana(trackOfKey(key), strictness, answer.firstError);
        const verdict = store.recordAnswer({
          task: 'recall',
          key,
          ok: answer.ok,
          keystrokes: answer.keystrokes,
          hint: answer.hint,
          misses: answer.misses,
          wrong,
          alt: null,
        });
        const isWrong = verdict === 'wrong';
        // A slip looks right: the caret flashed, the kana stays (decision 160).
        if (!answer.ok) current.finish(isWrong ? 'miss' : 'correct');
        if (!isWrong) return NOTHING_WRONG;
        return {
          wrong: [key],
          miss: true,
          held: true,
          error: typedError(key, wrong),
          choice: null,
          mixup: null,
        };
      },
    });
  };

  return {
    attach(next) {
      port = next;
      begin();
    },
    type(char) {
      if (port === null || done) return;
      const t = clock.now() - shownAt;
      const next = step(matcher, state, char);
      if (next === null) {
        keystrokes.push({ t, accepted: false });
        // Only the first error names a kana: the prefix typed so far plus this key.
        if (ok) firstError = typed + char;
        ok = false;
        rejected = Math.min(MISSES_MAX, rejected + 1);
        port.reject();
        return;
      }
      state = next;
      typed += char;
      keystrokes.push({ t, accepted: true });
      port.setBuffer(typed);
      if (isComplete(matcher, next)) complete(port);
    },
    reveal() {
      if (port === null || done) return null;
      keystrokes.push({ t: clock.now() - shownAt, accepted: false });
      ok = false;
      revealed = true;
      return displayRomaji(key);
    },
    choose: () => undefined,
    restart() {
      if (port === null || done) return false;
      // What was already seen and missed stays: the error, the reveal.
      begin();
      port.reset();
      return true;
    },
  };
}

/** An introduction or a recall of the plan, built for the screen; null for another kind. */
export function typedTask(task: SessionTask, ctx: TaskContext): BuiltTask | null {
  const { n, round } = ctx;
  if (task.kind === 'introduction') {
    const { key } = task;
    const romaji = displayRomaji(key);
    const view: TaskView = {
      kind: 'introduction',
      n,
      round,
      key,
      kana: kanaOfKey(key),
      romaji,
      row: rowOf(ctx.view, key),
    };
    return { view, run: introductionRun(key, romaji, ctx) };
  }
  if (task.kind === 'recall') {
    const { key } = task;
    const view: TaskView = { kind: 'recall', n, round, key, kana: kanaOfKey(key) };
    return { view, run: recallRun(key, ctx) };
  }
  return null;
}
