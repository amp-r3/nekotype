import type { SessionTask } from '@nekotype/model/session';
import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { displayRomaji, trackOfKey } from '@/entities/learn';
import { recognitionOptions } from '../lib/distractors';
import { choiceError } from '../lib/feedback';
import type { BuiltTask, TaskContext, TaskPort, TaskRun, TaskView } from './session';

// The choice mechanic of a session (P9 plan, D21): a task answered by picking one of its options,
// by number or by a click. Recognition now; PR 18 adds contrast, hiragana or katakana? and find
// the error, PR 19 the transfer. The pick is recorded in the core's deferred callback, and its
// marks are drawn there with the feedback, so a choice renders once.

/** The kana of a track that are not locked, for the filler of the options. */
function introducedOf(view: LearnView | null, track: Track): readonly LearnKanaKey[] {
  if (view === null) return [];
  const keys: LearnKanaKey[] = [];
  for (const [key, kana] of view.kana) {
    if (kana.state !== 'locked' && trackOfKey(key) === track) keys.push(key);
  }
  return keys;
}

function recognitionRun(
  key: LearnKanaKey,
  options: readonly LearnKanaKey[],
  ctx: TaskContext,
): TaskRun {
  let port: TaskPort | null = null;
  let shownAt = 0;
  let done = false;
  return {
    attach(next) {
      port = next;
      shownAt = ctx.clock.now();
    },
    type: () => undefined,
    reveal: () => null,
    choose(index) {
      const chosen = options[index];
      if (port === null || done || chosen === undefined) return;
      done = true;
      const correct = chosen === key;
      const ms = ctx.clock.now() - shownAt;
      ctx.answered({
        key,
        record: (store) => {
          const verdict = store.recordAnswer({
            task: 'recognition',
            key,
            ok: correct,
            ms,
            hint: false,
            wrong: correct ? null : chosen,
            alt: null,
            misses: 0,
          });
          const isWrong = verdict === 'wrong';
          return {
            wrong: isWrong ? [key] : [],
            miss: isWrong,
            // A wrong choice waits, so its marks can be read.
            held: !correct,
            error: correct ? null : choiceError(key, chosen),
            choice: { chosen, correct },
            mixup: correct ? null : { key, chosen },
          };
        },
      });
    },
    restart: () => false,
  };
}

/** A recognition of the plan, built for the screen; null for another kind. */
export function choiceTask(task: SessionTask, ctx: TaskContext): BuiltTask | null {
  if (task.kind !== 'recognition') return null;
  const { key } = task;
  const track = trackOfKey(key);
  const options = recognitionOptions({
    track,
    answer: key,
    introduced: introducedOf(ctx.view, track),
    confusions: ctx.view?.kana.get(key)?.confusions ?? [],
    strictness: ctx.strictness,
    rng: ctx.rng,
  });
  const view: TaskView = {
    kind: 'recognition',
    n: ctx.n,
    round: ctx.round,
    key,
    romaji: displayRomaji(key),
    options,
  };
  return { view, run: recognitionRun(key, options, ctx) };
}
