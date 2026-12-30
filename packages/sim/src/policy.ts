import type { WordPlanTask } from '@nekotype/model/session';
import type { MeaningKey } from '@nekotype/shared/types';
import type { Track } from './items';

/** What a candidate model shows and asks; the harness plays the learner's side. */

/**
 * `rule`, `script` and `run` are the production plan's (P9 plan, D19): a rule introduction and
 * "hiragana or katakana?", which the harness answers and the memory does not hear, and a fluency
 * run, whose kana (`word`) are recalled one by one. `place` is a row of the placement test (P11
 * plan, D4), its kana (`word`) recalled one by one too. `listening` is a recognition by ear (P10
 * plan, D12): the learner answers it as a recognition, and the harness counts it.
 */
export type TaskKind =
  | 'introduction'
  | 'recall'
  | 'recognition'
  | 'listening'
  | 'word'
  | 'rule'
  | 'script'
  | 'run'
  | 'place';

export interface Task {
  readonly item: number;
  readonly kind: TaskKind;
  /** The 4 options of a recognition or a listening task, the answer among them. */
  readonly options: readonly number[];
  /** A scheduled review of a kana the policy holds as learned: what the retention goal counts. */
  readonly review: boolean;
  /** The kana of a word task in reading order (P9 research, part 2); `item` is the first of them. */
  readonly word?: readonly number[];
}

/** One kana of a word as the learner read it. */
export interface KanaRead {
  readonly item: number;
  readonly ok: boolean;
  readonly ms: number;
  /** The kana read instead, when the error was a confusion with a similar kana. */
  readonly confusedWith: number | undefined;
  /** Read right with one slip on the way (part 3). */
  readonly slip?: boolean;
  /** A right answer of the placement test typed with 2 rejected keys that name no kana (P11). */
  readonly typo?: boolean;
}

export interface Answer {
  readonly task: Task;
  readonly ok: boolean;
  readonly ms: number;
  readonly at: number;
  /** The kana chosen in recognition, or the kana a recall error was confused with. */
  readonly wrong: number | undefined;
  /** A recall's true probability before the answer: only an oracle grade reads it. */
  readonly p?: number;
  /** A word task: each kana as it was read; `ok` is true when all of them were. */
  readonly reads?: readonly KanaRead[];
  /** A right recall with one slip on the way (part 3): the app sees a rejected key. */
  readonly slip?: boolean;
}

export type SessionKind = 'learning' | 'review';

export interface Session {
  readonly kind: SessionKind;
  /** The next task, or undefined when the session is over. */
  next(now: number): Task | undefined;
  record(answer: Answer): void;
}

/** `raw` is the median before the correction by the history; the rest follow it. */
export interface ForecastAnswer {
  readonly raw: number;
  readonly low: number;
  readonly median: number;
  readonly high: number;
}

/** A task of the word session, with the ids of the kana the learner reads for it. */
export interface MeaningTask {
  readonly shape: WordPlanTask;
  /** The kana read, in order; empty for a question of the round. */
  readonly reads: readonly number[];
  /** A check of a learned word. */
  readonly review: boolean;
  /** Whole days since the day the check was due. */
  readonly late: number;
  /** The chance to be right by ruling out the learned words. */
  readonly guess: number;
}

/** `shown`: a new word whose meaning was shown at once. `misread`: a check with no question. */
export type MeaningOutcome =
  | { readonly kind: 'right' | 'unknown'; readonly ms: number }
  | { readonly kind: 'wrong'; readonly chosen: MeaningKey; readonly ms: number }
  | { readonly kind: 'shown' }
  | { readonly kind: 'misread' };

/**
 * The word session of P13: `record` gets the kana as they were read at `at`, then the outcome and
 * the time the meaning was shown or answered.
 */
export interface MeaningSession {
  next(now: number): MeaningTask | undefined;
  record(at: number, reads: readonly KanaRead[], outcome: MeaningOutcome, shownAt: number): void;
}

export interface MeaningPolicy {
  /** The selected track has a kana not introduced. */
  newKana(now: number): boolean;
  session(now: number): MeaningSession;
  /** The words by phase: how many are not introduced, and how many are learned. */
  progress(): { readonly fresh: number; readonly learned: number };
}

export interface Policy {
  readonly name: string;
  /** The session the learner starts now; `first` is true for the first session of a sitting. */
  session(now: number, first: boolean): Session;
  /** Kana the policy has unlocked so far. */
  unlocked(): number;
  /**
   * The production model's forecast of the sessions until every item of `ids` (one row) is
   * introduced, made at `now`; `history` holds the settled raw forecasts. Only the production
   * policy has it (P7 plan, D8): the harness asks, and counts what really happened.
   */
  forecast?(
    ids: readonly number[],
    now: number,
    history: readonly { readonly forecast: number; readonly actual: number }[],
  ): ForecastAnswer | undefined;
  /**
   * The items of the row the app forecasts now: the first row of the selected track with a kana not
   * introduced; undefined when every one is. Without it the harness takes the first such row of all
   * the items, hiragana first: on two tracks the app never shows that one once katakana is selected.
   */
  nextRow?(): readonly number[] | undefined;
  /** The memory model chosen at each fit, when the policy fits one (part 3). */
  readonly fits?: readonly string[];
  /**
   * A placement test of `track` from the row `from` (its first without), on the production
   * placement plan (P11 plan, D4); only the production policy has it.
   */
  placement?(track: Track, from: string | undefined): Session;
  /** The row a new test of `track` continues from (`LearnView.continueFrom`), if any. */
  continueFrom?(track: Track): string | undefined;
  /** The model's difficulty of the kana, when it is introduced. */
  difficulty?(id: number): number | undefined;
  /** The words learned with their meanings; only the production policy with `meanings` has it. */
  readonly meanings?: MeaningPolicy;
  /** Learned kana due at `now`. */
  due?(now: number): number;
  /** Whether the policy holds the kana as learned now; only the production policy has it (P9 research). */
  learned?(id: number): boolean;
}
