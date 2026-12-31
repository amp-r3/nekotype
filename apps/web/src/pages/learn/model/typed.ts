import { MISSES_MAX } from '@nekotype/shared/runtime';
import type { SessionTask } from '@nekotype/model/session';
import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { chartRows, displayRomaji, keyOf, mnemonicOf, trackOfKey } from '@/entities/learn';
import type { Keystroke } from '@/entities/learn';
import { MISSED_SHOWN } from '../lib/constants';
import { compile, isComplete, start, step } from '../lib/prompt';
import type { MatchState, Matcher } from '../lib/prompt';
import { typedError, twinOf } from '../lib/feedback';
import { partsOfKana } from '../lib/parts';
import { introducedIn, looksLike, namedKana } from '../lib/wrong-kana';
import { introductionRun, NOTHING_WRONG } from './introduction';
import type {
  BuiltTask,
  IntroductionRow,
  IntroductionVia,
  TaskContext,
  TaskPort,
  TaskRun,
  TaskView,
} from './session';

// The typed mechanic of a session (P9 plan, D21): a task answered by typing the romaji of one kana.
// An introduction takes only the romaji it shows; a recall takes every spelling of the strictness,
// and a build is a recall from the parts shown. A key handler pushes the key and writes the DOM
// through the port; the verdict, the kana a wrong answer named and the feedback come in `record`,
// which the core defers.

/** The rejected keys after the first that `namedKana` reads: more than a spelling is long is noise. */
const MORE_MAX = 3;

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

// A recall: the kana is typed in full whatever happens; a rejected key or a reveal makes the answer
// not `ok`, and the store's verdict says whether it was a slip or an error (D7). A build is the same
// answer to the parts of the kana (decision 170): its event is `build`, and it shows its result.
function recallRun(
  key: LearnKanaKey,
  ctx: TaskContext,
  task: 'recall' | 'build' = 'recall',
): TaskRun {
  const { clock, strictness } = ctx;
  const matcher: Matcher = compile([{ key, text: kanaOfKey(key) }], strictness);
  let port: TaskPort | null = null;
  let state: MatchState = start(matcher);
  /** The state before each letter of `typed`: Backspace goes back to the last one. */
  let trail: MatchState[] = [];
  let typed = '';
  /** The keys rejected since the last accepted one, as the screen shows them. */
  let missed = '';
  let keystrokes: Keystroke[] = [];
  let shownAt = 0;
  let ok = true;
  /** Keys rejected so far, at most `MISSES_MAX`. */
  let rejected = 0;
  /** The romaji was shown (Esc or the button): a `hint` in the log. */
  let revealed = false;
  /** The romaji typed up to and including the first rejected key; null for none. */
  let firstError: string | null = null;
  /** The keys rejected right after the first one, before any key is accepted (ADR 132). */
  let more = '';
  /** Whether a rejected key still adds to `more`. */
  let moreOpen = false;
  /** The one key rejected so far was erased with Backspace before any other key (P16 plan, D3). */
  let corrected = false;
  let done = false;

  const begin = (): void => {
    state = start(matcher);
    trail = [];
    typed = '';
    missed = '';
    keystrokes = [];
    moreOpen = false;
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
      more,
      // A typo: one rejected key taken back at once, no reveal (P16 plan, D3).
      typo: corrected && rejected === 1 && !revealed,
    };
    // A clean answer is right whatever the verdict says; any other waits for it.
    if (answer.ok) current.finish('correct');
    ctx.answered({
      key,
      record: (store) => {
        // The kana the typed romaji named is worked out here, not in the key handler (D21).
        const named =
          answer.firstError === null
            ? null
            : namedKana({
                asked: key,
                strictness,
                typed: answer.firstError,
                more: answer.more,
                introduced: introducedIn(ctx.view),
              });
        // A typo names a kana only when it looks like the one asked: the store then takes it for
        // a slip (P16 plan, D3).
        const wrong = answer.typo && named !== null && !looksLike(key, named) ? null : named;
        const verdict = store.recordAnswer({
          task,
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
        const built = task === 'build' ? { built: true } : {};
        if (!isWrong) return { ...NOTHING_WRONG, ...built };
        return {
          wrong: [key],
          miss: true,
          held: true,
          error: typedError(key, wrong),
          choice: null,
          mixup: null,
          ...built,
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
        // Only the first error names a kana: the prefix typed so far plus this key, and the keys
        // rejected right after it when two similar kana fit (ADR 132).
        if (ok) {
          firstError = typed + char;
          moreOpen = true;
        } else if (moreOpen && more.length < MORE_MAX) {
          more += char;
        }
        ok = false;
        rejected = Math.min(MISSES_MAX, rejected + 1);
        missed = (missed + char).slice(-MISSED_SHOWN);
        port.setMissed(missed);
        port.reject();
        return;
      }
      trail.push(state);
      state = next;
      typed += char;
      moreOpen = false;
      keystrokes.push({ t, accepted: true });
      if (missed !== '') {
        missed = '';
        port.setMissed('');
      }
      port.setBuffer(typed);
      if (isComplete(matcher, next)) complete(port);
    },
    reveal() {
      if (port === null || done) return null;
      // A reveal takes every rejected key away (P16 plan, D8).
      if (missed !== '') {
        missed = '';
        port.setMissed('');
      }
      // A second Esc shows the same romaji and records nothing more (decision 206).
      if (revealed) return { answer: displayRomaji(key), token: 0 };
      keystrokes.push({ t: clock.now() - shownAt, accepted: false });
      ok = false;
      revealed = true;
      moreOpen = false;
      return { answer: displayRomaji(key), token: 0 };
    },
    erase() {
      if (port === null || done) return;
      // Backspace ends the keys rejected in a row: those after it name no kana (ADR 132).
      moreOpen = false;
      if (missed !== '') {
        // The only key rejected so far, taken back before any other: a typo (P16 plan, D3).
        if (rejected === 1) corrected = true;
        // One rejected key a press, the last first (D8).
        missed = missed.slice(0, -1);
        port.setMissed(missed);
        return;
      }
      const previous = trail.pop();
      if (previous === undefined) return;
      state = previous;
      typed = typed.slice(0, -1);
      // The erased letter is no longer part of the answer: its time goes with it, so the answer is
      // timed from the letters that stay, never earlier. The Backspace breaks the key intervals.
      let last = keystrokes.length - 1;
      while (last >= 0 && keystrokes[last]?.accepted !== true) last -= 1;
      if (last >= 0) keystrokes.splice(last, 1);
      keystrokes.push({ t: clock.now() - shownAt, accepted: false });
      port.setBuffer(typed);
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

/** What the introduction of `key` shows besides it: its parts, or the hiragana and the kanji it comes from. */
function introductionVia(
  key: LearnKanaKey,
  via: 'plain' | 'transfer' | 'build',
  ctx: TaskContext,
): IntroductionVia | null {
  if (via === 'build') return { kind: 'build', parts: partsOfKana(kanaOfKey(key)) };
  if (via === 'plain') return null;
  const from = twinOf(key);
  if (from === null) return null;
  const kanji = ctx.originOf(kanaOfKey(key));
  const glyph = kanji === null ? undefined : ctx.origins[kanji];
  return {
    kind: 'transfer',
    from: kanaOfKey(from),
    origin: kanji === null || glyph === undefined ? null : { kanji, glyph },
  };
}

/** An introduction, a recall or a build of the plan, built for the screen; null for another kind. */
export function typedTask(task: SessionTask, ctx: TaskContext): BuiltTask | null {
  const { n, round } = ctx;
  if (task.kind === 'introduction') {
    const { key } = task;
    const romaji = displayRomaji(key);
    const mnemonic = mnemonicOf(key);
    const view: TaskView = {
      kind: 'introduction',
      n,
      round,
      key,
      kana: kanaOfKey(key),
      romaji,
      row: rowOf(ctx.view, key),
      via: introductionVia(key, task.via, ctx),
      mnemonic,
    };
    const run = introductionRun({ key, romaji, mnemonic: mnemonic !== null }, ctx);
    return { view, run, sound: key };
  }
  // The mnemonic a reveal shows is taken when the task is shown, as an introduction's (D9).
  if (task.kind === 'recall') {
    const { key } = task;
    const view: TaskView = {
      kind: 'recall',
      n,
      round,
      key,
      kana: kanaOfKey(key),
      mnemonic: mnemonicOf(key),
    };
    return { view, run: recallRun(key, ctx) };
  }
  if (task.kind === 'build') {
    const { key } = task;
    const kana = kanaOfKey(key);
    const view: TaskView = {
      kind: 'build',
      n,
      round,
      key,
      kana,
      parts: partsOfKana(kana),
      mnemonic: mnemonicOf(key),
    };
    return { view, run: recallRun(key, ctx, 'build') };
  }
  return null;
}
