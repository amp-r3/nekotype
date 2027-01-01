import type { SessionTask } from '@nekotype/model/session';
import { CHOICE_OPTIONS } from '@nekotype/model';
import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { displayRomaji, trackOfKey } from '@/entities/learn';
import { listeningOptions, recognitionOptions } from '../lib/distractors';
import { choiceError, mismatchError, scriptError, transferError } from '../lib/feedback';
import { shuffled } from '../lib/shuffle';
import { typedTask } from './typed';
import type {
  BuiltTask,
  Judged,
  SessionStore,
  TaskContext,
  TaskPort,
  TaskRun,
  TaskView,
} from './session';

// The choice mechanic of a session (P9 plan, D21): a task answered by picking one of its options,
// by number or by a click: a recognition, a contrast, a transfer, hiragana or katakana?, find the
// error and a listening. The pick is recorded in the core's deferred callback, and its marks
// are drawn there with the feedback, so a choice renders once.

/** The kana of a track that are not locked, for the filler of the options. */
function introducedOf(view: LearnView | null, track: Track): readonly LearnKanaKey[] {
  if (view === null) return [];
  const keys: LearnKanaKey[] = [];
  for (const [key, kana] of view.kana) {
    if (kana.state !== 'locked' && trackOfKey(key) === track) keys.push(key);
  }
  return keys;
}

/** What a kind records and shows of the pick at `index`, once the store is there. */
type Settle = (
  store: SessionStore,
  index: number,
  correct: boolean,
  ms: number,
) => Omit<Judged, 'choice'>;

/**
 * A task of `count` options whose right one is at `right`. `key` is the kana the sound plays, if any;
 * `settle` is the kind's own part: its event and what it shows after a wrong pick. `byEar`: the kana
 * was heard before the answer, so only a wrong pick plays it.
 */
export function pickRun(
  count: number,
  right: number,
  key: LearnKanaKey | null,
  ctx: TaskContext,
  settle: Settle,
  byEar = false,
): TaskRun {
  let port: TaskPort | null = null;
  let shownAt = 0;
  let done = false;
  return {
    attach(next, wait = 0) {
      port = next;
      shownAt = ctx.clock.now() + wait;
    },
    type: () => undefined,
    reveal: () => null,
    erase: () => undefined,
    choose(index) {
      if (port === null || done || !Number.isInteger(index) || index < 0 || index >= count) return;
      done = true;
      const correct = index === right;
      // Answered before its sound started, it took no time.
      const ms = Math.max(0, ctx.clock.now() - shownAt);
      ctx.answered({
        key: byEar && correct ? null : key,
        record: (store) => ({
          ...settle(store, index, correct, ms),
          choice: { index, right, correct },
        }),
      });
    },
    restart: () => false,
  };
}

function recognitionRun(
  key: LearnKanaKey,
  options: readonly LearnKanaKey[],
  ctx: TaskContext,
  task: 'recognition' | 'contrast' | 'transfer' | 'listening',
  alt: LearnKanaKey | null,
  from: LearnKanaKey | null = null,
): TaskRun {
  const settle: Settle = (store, index, correct, ms) => {
    const chosen = options[index] ?? key;
    const verdict = store.recordAnswer({
      task,
      key,
      ok: correct,
      ms,
      hint: false,
      wrong: correct ? null : chosen,
      alt,
      misses: 0,
    });
    const isWrong = verdict === 'wrong';
    return {
      wrong: isWrong ? [key] : [],
      miss: isWrong,
      // A wrong choice waits, so its marks can be read.
      held: !correct,
      error: correct
        ? null
        : from === null
          ? choiceError(key, chosen)
          : transferError(key, chosen, from),
      mixup: correct ? null : { key, chosen },
    };
  };
  return pickRun(options.length, options.indexOf(key), key, ctx, settle, task === 'listening');
}

/** The scripts of hiragana or katakana?, in the order of its two cards. */
const SCRIPTS: readonly Track[] = ['hiragana', 'katakana'];

function scriptRun(key: LearnKanaKey, ctx: TaskContext): TaskRun {
  return pickRun(
    SCRIPTS.length,
    SCRIPTS.indexOf(trackOfKey(key)),
    key,
    ctx,
    (store, _i, correct, ms) => {
      // Nothing is graded and nothing comes back: the answer is logged for the record (D4, D6).
      const verdict = store.recordAnswer({
        task: 'script',
        key,
        ok: correct,
        ms,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
      });
      return {
        wrong: verdict === 'wrong' ? [key] : [],
        miss: verdict === 'wrong',
        held: !correct,
        error: correct ? null : scriptError(key),
        mixup: null,
      };
    },
  );
}

function mismatchRun(task: Extract<SessionTask, { kind: 'mismatch' }>, ctx: TaskContext): TaskRun {
  const { key, alt, word, index: right } = task;
  return pickRun(word.keys.length, right, key, ctx, (store, index, correct, ms) => {
    // A kana that stands twice in the word is the odd one's own: picking it names no other kana.
    const picked = word.keys[index] ?? key;
    const other = picked === key ? null : picked;
    const verdict = store.recordAnswer({
      task: 'mismatch',
      key,
      ok: correct,
      ms,
      hint: false,
      wrong: correct ? null : other,
      alt,
      misses: 0,
    });
    const isWrong = verdict === 'wrong';
    return {
      wrong: isWrong ? [key] : [],
      miss: isWrong,
      held: !correct,
      error: correct ? null : mismatchError(key, alt),
      mixup: other === null || correct ? null : { key, chosen: other },
    };
  });
}

/**
 * A recall of the kana in place of a choice the screen cannot ask:
 * - a recognition, a transfer or a listening the view cannot fill: the plan gives a choice only when three
 *   introduced kana can stand beside the answer (`CHOICE_OPTIONS`), so this is for a view that lags
 *   the plan, never a choice of one or two cards;
 * - "find the error" in a word with a particle, whose は could be `ha` or `wa`.
 */
function asRecall(key: LearnKanaKey, ctx: TaskContext): BuiltTask | null {
  return typedTask({ kind: 'recall', key, review: false, round: false }, ctx);
}

/** A choice of the plan, built for the screen; null for another kind. */
export function choiceTask(task: SessionTask, ctx: TaskContext): BuiltTask | null {
  const base = { n: ctx.n, round: ctx.round };
  switch (task.kind) {
    case 'recognition':
    case 'contrast': {
      const { key } = task;
      const options =
        task.kind === 'contrast'
          ? shuffled(task.options, ctx.rng)
          : recognitionOptions({
              track: trackOfKey(key),
              answer: key,
              introduced: introducedOf(ctx.view, trackOfKey(key)),
              confusions: ctx.view?.kana.get(key)?.confusions ?? [],
              strictness: ctx.strictness,
              rng: ctx.rng,
            });
      if (task.kind === 'recognition' && options.length < CHOICE_OPTIONS) return asRecall(key, ctx);
      const romaji = displayRomaji(key);
      const view: TaskView =
        task.kind === 'contrast'
          ? { kind: 'contrast', ...base, key, romaji, options }
          : { kind: 'recognition', ...base, key, romaji, options };
      const alt = task.kind === 'contrast' ? task.alt : null;
      return { view, run: recognitionRun(key, options, ctx, task.kind, alt) };
    }
    case 'transfer': {
      const { key, from } = task;
      const options = recognitionOptions({
        track: 'katakana',
        answer: key,
        introduced: introducedOf(ctx.view, 'katakana'),
        confusions: ctx.view?.kana.get(key)?.confusions ?? [],
        strictness: ctx.strictness,
        rng: ctx.rng,
      });
      if (options.length < CHOICE_OPTIONS) return asRecall(key, ctx);
      const view: TaskView = { kind: 'transfer', ...base, key, from, options };
      return { view, run: recognitionRun(key, options, ctx, 'transfer', null, from) };
    }
    case 'listening': {
      const { key } = task;
      const options = listeningOptions({
        track: trackOfKey(key),
        answer: key,
        introduced: introducedOf(ctx.view, trackOfKey(key)),
        confusions: ctx.view?.kana.get(key)?.confusions ?? [],
        rng: ctx.rng,
      });
      if (options.length < CHOICE_OPTIONS) return asRecall(key, ctx);
      const view: TaskView = { kind: 'listening', ...base, key, options };
      return { view, run: recognitionRun(key, options, ctx, 'listening', null), sound: key };
    }
    case 'script': {
      const view: TaskView = {
        kind: 'script',
        ...base,
        key: task.key,
        kana: task.key.slice(task.key.indexOf(':') + 1),
      };
      return { view, run: scriptRun(task.key, ctx) };
    }
    case 'mismatch': {
      const { key, word, alt, index } = task;
      // は of a particle has two romaji, `ha` and `wa`: either one looks like the error.
      if (ctx.items.get(word.text)?.readingHints !== undefined) return asRecall(key, ctx);
      const view: TaskView = {
        kind: 'mismatch',
        ...base,
        key,
        text: word.text,
        keys: word.keys,
        romaji: word.keys.map((each, i) => displayRomaji(i === index ? alt : each)),
        index,
      };
      return { view, run: mismatchRun(task, ctx) };
    }
    case 'introduction':
    case 'recall':
    case 'build':
    case 'word':
    case 'rule':
    case 'fluency':
    case 'place':
      return null;
  }
}
