import type { ModelState } from '@nekotype/model';
import { isSentenceOpen, sentenceEntry } from '@nekotype/model/session';
import type { WordEntry } from '@nekotype/model/session';
import type { Rng } from '@nekotype/shared/types';
import type { Sentence } from '@/entities/prompt';
import { MEANING_GUARD_MS } from '../lib/constants';
import { MARKED_ERROR } from '../lib/feedback';
import { addReadId, clearReadIds, readIds } from '../lib/read-sentences';
import { NOTHING_WRONG } from './introduction';
import { createReadingPlan } from './reading-plan';
import { mnemonicsOf, readingRun, streamLine } from './stream';
import type {
  BuiltTask,
  ReadingPlan,
  SentenceKit,
  SentenceTask,
  TaskContext,
  TaskRun,
  TaskView,
} from './session';

// The sentences of a reading session (docs/spec/learning-sentences.md, "A reading"; P15 plan, D8, D10): which
// it takes, its plan and the three steps of a sentence. The module is in the chunk
// `session-sentences`, which no other session loads.

/** Sentences of a reading at most. */
export const READ_SENTENCES = 5;
/** Open sentences from which a list read through starts over. */
export const SENTENCES_AGAIN = 25;

/**
 * The open sentences not read yet, in table order. With none left and at least `SENTENCES_AGAIN`
 * open, the list of those read is cleared and they start from the first.
 */
export function pickSentences(
  sentences: readonly Sentence[],
  state: ModelState,
  now: number,
): readonly Sentence[] {
  const open = sentences.filter(({ text, words }) => {
    const entry = sentenceEntry(text, words);
    return entry !== null && isSentenceOpen(state, entry, now);
  });
  const read = readIds();
  let left = open.filter(({ id }) => !read.has(id));
  if (left.length === 0 && open.length >= SENTENCES_AGAIN) {
    clearReadIds();
    left = open;
  }
  return left.slice(0, READ_SENTENCES);
}

/** The kit of the sentences to read now; null when there is none, or no state yet. */
export function openSentenceKit(
  sentences: readonly Sentence[],
  state: ModelState | null,
  now: number,
): SentenceKit | null {
  const picked = state === null ? [] : pickSentences(sentences, state, now);
  return picked.length === 0 ? null : createSentenceKit(picked);
}

/** The kit of one reading that begins with `picked`. */
export function createSentenceKit(picked: readonly Sentence[]): SentenceKit {
  /** The sentences whose translation was shown, in the order given: was it not clear in the last answer? */
  const unclear = new Map<Sentence, boolean>();

  return {
    plan: (words, rng) =>
      sentencePlan(picked, (sentence) => unclear.get(sentence) === true, words, rng),
    build: (task, ctx) =>
      sentenceTask(task, ctx, {
        shown: (sentence) => {
          if (!unclear.has(sentence)) unclear.set(sentence, false);
        },
        answered: (sentence, clear) => {
          unclear.set(sentence, !clear);
          // After its second time it is read whatever the answer: a hard one would else stand
          // before all the others for good.
          if (clear || task.round) addReadId(sentence.id);
        },
      }),
    end: () => [...unclear].map(([sentence, last]) => ({ sentence, unclear: last })),
  };
}

/**
 * The sentences, then the plan of the words, whose round of kana the sentences answered `once more`
 * follow. They are settled once, after the last word: an answer in the round adds none.
 */
function sentencePlan(
  picked: readonly Sentence[],
  isUnclear: (sentence: Sentence) => boolean,
  words: readonly WordEntry[],
  rng: Rng,
): ReadingPlan {
  const ofWords = createReadingPlan({ words, rng, taken: picked.length });
  let given = 0;
  let back: readonly Sentence[] | null = null;
  let backGiven = 0;

  return {
    size: picked.length + ofWords.size,
    next(input, now) {
      const first = picked[given];
      if (first !== undefined) {
        given += 1;
        return { kind: 'sentence', sentence: first, round: false };
      }
      const task = ofWords.next(input, now);
      if (task?.kind === 'word') return task;
      back ??= picked.filter(isUnclear);
      if (task !== null) return task;
      const again = back[backGiven];
      if (again === undefined) return null;
      backGiven += 1;
      return { kind: 'sentence', sentence: again, round: true };
    },
    instead: () => null,
    record(wrong) {
      ofWords.record(wrong);
    },
    get count() {
      return given + ofWords.count;
    },
    get roundSize() {
      return back === null ? null : (ofWords.roundSize ?? 0) + back.length;
    },
    get roundKana() {
      return ofWords.roundKana;
    },
    get roundCount() {
      return ofWords.roundCount + backGiven;
    },
    get seen() {
      return ofWords.seen;
    },
  };
}

/** What the kit keeps of a sentence on its last step. */
type Kept = {
  readonly shown: (sentence: Sentence) => void;
  /** Called in the deferred record of the answer, never in a key handler: it writes the list. */
  readonly answered: (sentence: Sentence, clear: boolean) => void;
};

/**
 * A sentence, three steps under one number: its line typed as a word is, the screen `recall`, and
 * its translation with two answers. No comparison follows an error: the line has its marks.
 */
function sentenceTask({ sentence }: SentenceTask, ctx: TaskContext, kept: Kept): BuiltTask {
  const { matcher, ...line } = streamLine(sentence, ctx.strictness);
  const view: Extract<TaskView, { kind: 'sentence' }> = {
    kind: 'sentence',
    n: ctx.n,
    round: ctx.round,
    step: 'type',
    sentence,
    line,
    marks: {},
    mnemonics: mnemonicsOf(matcher),
  };
  return {
    view,
    run: readingRun(sentence.text, matcher, ctx, ({ wrong, missed, marks }) => ({
      ...NOTHING_WRONG,
      wrong,
      miss: missed,
      held: true,
      screens: [
        {
          word: { kind: 'recall', marks },
          error: missed ? MARKED_ERROR : null,
          promise: wrong,
          guarded: true,
        },
      ],
      then: { view: { ...view, step: 'answer', marks }, run: answerRun(sentence, ctx, kept) },
    })),
  };
}

/**
 * The two answers under a translation: 0 is `once more`, in the round `not yet`, 1 `got it`. Nothing
 * else goes on from it, and it takes nothing in its first `MEANING_GUARD_MS`, as a question about a
 * meaning does.
 */
function answerRun(sentence: Sentence, ctx: TaskContext, kept: Kept): TaskRun {
  let shownAt: number | null = null;
  let done = false;
  return {
    attach() {
      shownAt = ctx.clock.now();
      kept.shown(sentence);
    },
    type: () => undefined,
    reveal: () => null,
    erase: () => undefined,
    choose(index) {
      if (shownAt === null || done || (index !== 0 && index !== 1)) return;
      if (ctx.clock.now() - shownAt < MEANING_GUARD_MS) return;
      done = true;
      ctx.answered({
        key: null,
        record: () => {
          kept.answered(sentence, index === 1);
          return { ...NOTHING_WRONG, now: true };
        },
      });
    },
    restart: () => false,
  };
}
