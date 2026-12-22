import { CHOICE_OPTIONS } from '@nekotype/model';
import type { MeaningKey } from '@nekotype/shared/types';
import type { Learner } from './learner';
import { createMeaningLearner } from './meaning-learner';
import type { MeaningParams } from './meaning-learner';
import type { Meaning } from './meanings';
import type { MeaningOutcome, Policy } from './policy';
import type { Rng } from './rng';

/** The word session of a run (P13). */
export interface MeaningOptions {
  readonly list: readonly Meaning[];
  readonly params: MeaningParams;
  /** The words take their time from the kana's sitting instead of coming on top of it. */
  readonly within?: boolean;
}

/** What the words did on one day. */
export interface MeaningDay {
  readonly practised: boolean;
  /** The selected track had a kana not introduced when the first session of the day ended. */
  readonly newKana: boolean;
  /** Kana tasks and word tasks: a practised day with neither had nothing to do. */
  readonly kanaTasks: number;
  readonly tasks: number;
  readonly minutes: number;
  readonly kanaMinutes: number;
  /** New words, without those right at `I already know it`. */
  readonly introduced: number;
  readonly checks: number;
  /** Days the checks came late, in all. */
  readonly late: number;
  readonly firstChecks: number;
  readonly firstRight: number;
  /** Checks of learned words: right, and truly recalled (the sum of the chances to recall). */
  readonly reviews: number;
  readonly reviewsRight: number;
  readonly reviewsRecalled: number;
  /** The sum of the chances to be right by ruling out the learned words. */
  readonly guess: number;
  /** Words that became learned, and those whose recall was below a half just before. */
  readonly learned: number;
  readonly notKnown: number;
  /** At the end of the day: words not introduced, and words learned. */
  readonly freshLeft: number;
  readonly learnedTotal: number;
}

/** A word is not really known when its recall just before the check that learned it is below this. */
const NOT_KNOWN_P = 0.5;
/** Seeing the word, the pause after an answer, reading a meaning, reading the two after an error. */
const PROMPT_MS = 1_000;
const PAUSE_MS = 400;
const MEANING_MS = 3_000;
const ERROR_MS = 2_500;

type Totals = { -readonly [K in keyof MeaningDay]: MeaningDay[K] };

const emptyDay = (): Totals => ({
  practised: false,
  newKana: false,
  kanaTasks: 0,
  tasks: 0,
  minutes: 0,
  kanaMinutes: 0,
  introduced: 0,
  checks: 0,
  late: 0,
  firstChecks: 0,
  firstRight: 0,
  reviews: 0,
  reviewsRight: 0,
  reviewsRecalled: 0,
  guess: 0,
  learned: 0,
  notKnown: 0,
  freshLeft: 0,
  learnedTotal: 0,
});

export interface MeaningRun {
  /** One word session at `now`, after a kana session of `kanaTasks`; the time it took. */
  session(now: number, kanaTasks: number): number;
  endDay(kanaMinutes: number): void;
  readonly days: readonly MeaningDay[];
}

export function createMeaningRun(
  policy: Policy,
  learner: Learner,
  options: MeaningOptions,
  rng: Rng,
): MeaningRun {
  const words = policy.meanings;
  if (words === undefined) throw new Error(`${policy.name} has no word session`);
  const memory = createMeaningLearner(options.list, rng, options.params);
  const checked = new Set<MeaningKey>();
  const days: MeaningDay[] = [];
  let day = emptyDay();

  return {
    days,
    session(start, kanaTasks) {
      if (!day.practised) day.newKana = words.newKana(start);
      day.practised = true;
      day.kanaTasks += kanaTasks;
      const session = words.session(start);
      let now = start;
      for (let task = session.next(now); task !== undefined; task = session.next(now)) {
        const { shape } = task;
        const at = now;
        now += PROMPT_MS + PAUSE_MS;
        day.tasks += 1;
        if (shape.kind === 'recall') {
          const reads = task.reads.map((item) => {
            const r = learner.recall(item, at);
            now += r.ms;
            return { item, ...r };
          });
          session.record(at, reads, { kind: 'shown' }, now);
          continue;
        }
        const { key } = shape.word;
        const { options } = shape.question;
        if (options.length !== CHOICE_OPTIONS) {
          throw new Error(`${key} is asked with ${options.length} options`);
        }
        const reads = learner.read(task.reads, at);
        now += reads.reduce((sum, r) => sum + r.ms, 0);
        const misread = reads.some((r) => !r.ok);
        if (misread) now += ERROR_MS;
        const before = words.progress().learned;
        let outcome: MeaningOutcome;
        let p = 0;
        const shownAt = now;
        if (shape.kind === 'new' && !memory.claims(key)) {
          outcome = { kind: 'shown' };
          memory.study(key, now);
          now += MEANING_MS;
        } else if (shape.kind !== 'new' && misread) {
          outcome = { kind: 'misread' };
        } else {
          const answer = memory.answer(key, options, now);
          ({ p, outcome } = answer);
          const right = outcome.kind === 'right';
          now += answer.outcome.ms + (right ? 0 : ERROR_MS);
          if (shape.kind === 'check') {
            day.checks += 1;
            day.late += task.late;
            day.guess += task.guess;
            if (!checked.has(key)) {
              day.firstChecks += 1;
              if (right) day.firstRight += 1;
            }
            if (task.review) {
              day.reviews += 1;
              day.reviewsRecalled += p;
              if (right) day.reviewsRight += 1;
            }
          }
          if (shape.kind !== 'again') checked.add(key);
        }
        if (shape.kind === 'new' && outcome.kind !== 'right') day.introduced += 1;
        session.record(at, reads, outcome, shownAt);
        if (words.progress().learned > before) {
          day.learned += 1;
          if (p < NOT_KNOWN_P) day.notKnown += 1;
        }
      }
      day.minutes += (now - start) / 60_000;
      return now - start;
    },
    endDay(kanaMinutes) {
      const { fresh, learned } = words.progress();
      days.push({ ...day, kanaMinutes, freshLeft: fresh, learnedTotal: learned });
      day = emptyDay();
    },
  };
}
