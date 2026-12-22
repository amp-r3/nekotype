import type { LearnKanaKey, MeaningKey, Rng, Track, WordClass } from '@nekotype/shared/types';
import { CHOICE_OPTIONS, DAY_MS, ROUND_MAX, SESSION_TASKS, WORDS_NEW } from './constants';
import type { ModelState } from './fold';
import { retrievability } from './fsrs';
import { trackItems } from './items';
import { shuffle } from './rng';
import { dueWords, isWordDue, newWords, sharesGroup } from './word-state';
import type { SetWord, WordContext, WordSet } from './word-state';

// The plan of a word session (docs/spec/learning-words.md), a part of `@nekotype/model/session`.

export type MeaningQuestion = {
  /** Four, shuffled. */
  readonly options: readonly MeaningKey[];
  /** The index of the right one. */
  readonly right: number;
};

export type WordPlanTask =
  | {
      /** `again`: a question of the round, without the reading. */
      readonly kind: 'new' | 'check' | 'again';
      readonly word: SetWord;
      /** Of a `new` word: for `I already know it`. */
      readonly question: MeaningQuestion;
    }
  | {
      readonly kind: 'recall';
      readonly key: LearnKanaKey;
      readonly review: false;
      readonly round: true;
    };

/**
 * `shown`: the meaning of a new word was shown at once. `misread`: a kana of a check was read
 * wrong, so its question was skipped.
 */
export type WordOutcome = 'right' | 'wrong' | 'unknown' | 'shown' | 'misread';

/** `new`: introduced in the session. `missed`: a check answered wrong or with `I don't know`. */
export type WordRoundItem =
  | { readonly kind: 'kana'; readonly key: LearnKanaKey }
  | { readonly kind: 'new' | 'missed'; readonly word: SetWord };

export type WordPlanDeps = {
  readonly set: WordSet;
  /** `settings.learn.track` when the session starts. */
  readonly track: Track;
  readonly rng: Rng;
  /** Minutes east of UTC of this device. */
  readonly tz: number;
};

export interface WordPlan {
  /** The next task, planned on `state` at `now`; null when the session and its round are over. */
  next(state: ModelState, now: number): WordPlanTask | null;
  /**
   * The answer to the last task of the session, once its events are folded. `wrong`: the kana read
   * wrong in it. A task of the round changes nothing.
   */
  record(outcome: WordOutcome, wrong: readonly LearnKanaKey[]): void;
  /** Tasks given before the round: the number of the session line. */
  readonly count: number;
  /** The tasks of the session as it stands: given, queued and the new words expected. */
  size(state: ModelState, now: number): number;
  /** The round in its order once it has started; null before. */
  readonly round: readonly WordRoundItem[] | null;
  /** Tasks of the round given so far. */
  readonly roundCount: number;
  /** Whether a hint may name the word: it is introduced, and no check of it is to come. */
  mayName(state: ModelState, key: SetWord['key']): boolean;
}

/** A check to come. */
type Queued = {
  readonly word: SetWord;
  /** `lastAt` of the word when the queue was made. */
  readonly lastAt: number;
  /** It was read wrong once in this session. */
  readonly again: boolean;
};

/** A meaning that can stand as a wrong option. */
type Option = {
  readonly key: MeaningKey;
  readonly track: Track;
  readonly cls: WordClass;
  readonly groups: readonly string[];
  /** The word of the set it belongs to; null for a spare meaning. */
  readonly word: SetWord['key'] | null;
};

/** Wrong options that are not learned yet, when there are so many. */
const OPEN_OPTIONS = 2;

/** A class, as the kana session's plan is. It reads the state at each call and never keeps it. */
class LiveWordPlan implements WordPlan {
  private readonly set: WordSet;
  private readonly track: Track;
  private readonly rng: Rng;
  private readonly tz: number;
  private readonly options: readonly Option[];

  /** The checks to come, made at the first `next`; null before. */
  private queue: Queued[] | null = null;
  /** The new words stand between the checks: one after every `step` of them. */
  private step = 1;
  private sinceNew = 0;
  private given = 0;
  /** The task of the session on the screen; null once it is recorded. */
  private current: { readonly word: SetWord; readonly check: Queued | null } | null = null;
  private readonly wrong: LearnKanaKey[] = [];
  private readonly introduced: SetWord[] = [];
  private readonly missed: SetWord[] = [];
  private items: readonly WordRoundItem[] | null = null;
  private roundGiven = 0;

  constructor({ set, track, rng, tz }: WordPlanDeps) {
    this.set = set;
    this.track = track;
    this.rng = rng;
    this.tz = tz;
    this.options = [
      ...set.words.map(({ key, entry, cls, groups }) => ({
        key,
        track: entry.track,
        cls,
        groups,
        word: key,
      })),
      ...set.spares.map((spare) => ({ ...spare, word: null })),
    ];
  }

  get count(): number {
    return this.given;
  }

  get round(): readonly WordRoundItem[] | null {
    return this.items;
  }

  get roundCount(): number {
    return this.roundGiven;
  }

  next(state: ModelState, now: number): WordPlanTask | null {
    if (this.items === null) {
      const task = this.sessionTask(state, now);
      if (task !== null) return task;
      this.items = [
        ...this.wrong.slice(0, ROUND_MAX).map((key) => ({ kind: 'kana', key }) as const),
        ...this.introduced.map((word) => ({ kind: 'new', word }) as const),
        ...this.missed.slice(0, ROUND_MAX).map((word) => ({ kind: 'missed', word }) as const),
      ];
    }
    const item = this.items[this.roundGiven];
    if (item === undefined) return null;
    this.roundGiven += 1;
    if (item.kind === 'kana') return { kind: 'recall', key: item.key, review: false, round: true };
    return { kind: 'again', word: item.word, question: this.question(state, item.word) };
  }

  record(outcome: WordOutcome, wrong: readonly LearnKanaKey[]): void {
    if (this.current === null) return;
    const { word, check } = this.current;
    this.current = null;
    for (const key of wrong) if (!this.wrong.includes(key)) this.wrong.push(key);
    if (outcome === 'right') return;
    if (check === null) {
      this.introduced.push(word);
      return;
    }
    if (outcome !== 'misread') {
      this.missed.push(word);
      return;
    }
    // Asked once more at the end of the queue, within the tasks of the session.
    const queue = this.queue ?? [];
    if (!check.again && this.given + queue.length < SESSION_TASKS) {
      queue.push({ ...check, again: true });
    }
  }

  size(state: ModelState, now: number): number {
    if (this.items !== null) return this.given;
    const queued = this.queued(state, now).length;
    return this.given + queued + this.fresh(state, now, queued).length;
  }

  mayName(state: ModelState, key: SetWord['key']): boolean {
    return state.words.has(key) && this.queue?.some(({ word }) => word.key === key) !== true;
  }

  private context(now: number): WordContext {
    return { clock: { now, tz: this.tz }, track: this.track };
  }

  /**
   * The checks to come at `now`. A word whose check came from another device meanwhile is dropped;
   * one that has not changed stays, although the first answer of a sitting moves the look-ahead.
   */
  private queued(state: ModelState, now: number): Queued[] {
    const { clock } = this.context(now);
    if (this.queue !== null) {
      return this.queue.filter(({ word, lastAt }) => {
        const found = state.words.get(word.key);
        if (found === undefined) return false;
        return found.lastAt === lastAt || isWordDue(state, word.key, clock);
      });
    }
    // The lowest predicted recall first; the sort is stable, so ties keep the table order.
    return dueWords(state, this.set, clock)
      .map((word) => {
        const found = state.words.get(word.key);
        const lastAt = found?.lastAt ?? 0;
        const stability = found?.memory?.stability;
        const recall =
          stability === undefined ? 0 : retrievability(stability, (now - lastAt) / DAY_MS);
        return { queued: { word, lastAt, again: false }, recall };
      })
      .sort((a, b) => a.recall - b.recall)
      .slice(0, SESSION_TASKS)
      .map(({ queued }) => queued);
  }

  /** The new words expected beside `queued` checks to come, the next one first. */
  private fresh(state: ModelState, now: number, queued: number): readonly SetWord[] {
    const shown = this.current?.check === null ? this.current.word : null;
    const room = SESSION_TASKS - this.given - queued;
    return newWords(state, this.set, this.context(now), room, shown);
  }

  private sessionTask(state: ModelState, now: number): WordPlanTask | null {
    const first = this.queue === null;
    const queue = this.queued(state, now);
    this.queue = queue;
    if (first) {
      const all = trackItems(this.track).every((item) => state.items.has(item.key));
      this.step = Math.max(1, Math.ceil(queue.length / (WORDS_NEW[all ? 1 : 0] + 1)));
    }
    this.current = null;
    if (queue.length === 0 || this.sinceNew >= this.step) {
      const [word] = this.fresh(state, now, queue.length);
      if (word !== undefined) {
        this.given += 1;
        this.sinceNew = 0;
        this.current = { word, check: null };
        return { kind: 'new', word, question: this.question(state, word) };
      }
    }
    const check = queue.shift();
    if (check === undefined) return null;
    this.given += 1;
    this.sinceNew += 1;
    this.current = { word: check.word, check };
    return { kind: 'check', word: check.word, question: this.question(state, check.word) };
  }

  private question(state: ModelState, word: SetWord): MeaningQuestion {
    const options = [word.key, ...this.wrongOptions(state, word)];
    shuffle(options, this.rng);
    return { options, right: options.indexOf(word.key) };
  }

  /**
   * The wrong meanings of a question: of the alphabet and the part of speech of the word, no two of
   * a common group, and none of a word still to be checked. Two are not learned yet: first of the
   * words being learned, then of the new ones, then spare. The third is any, a word before a spare
   * one. Among equals, one the learner has confused with this word comes first.
   */
  private wrongOptions(state: ModelState, asked: SetWord): readonly MeaningKey[] {
    const pending = new Set(this.queue?.map(({ word }) => word.key));
    const drawn = this.options.filter(
      ({ key, track, cls, groups, word }) =>
        key !== asked.key &&
        track === asked.entry.track &&
        cls === asked.cls &&
        (word === null || !pending.has(word)) &&
        !sharesGroup(groups, asked.groups),
    );
    shuffle(drawn, this.rng);
    const confused = state.words.get(asked.key)?.confused ?? [];
    const pool = [
      ...drawn.filter(({ key }) => confused.includes(key)),
      ...drawn.filter(({ key }) => !confused.includes(key)),
    ];
    const picked: Option[] = [];
    const take = (upTo: number, fits: (option: Option) => boolean): void => {
      for (const option of pool) {
        if (picked.length >= upTo) return;
        if (!fits(option) || picked.includes(option)) continue;
        if (!picked.some(({ groups }) => sharesGroup(groups, option.groups))) picked.push(option);
      }
    };
    const phase = ({ word }: Option): string | undefined =>
      word === null ? 'spare' : state.words.get(word)?.phase;
    take(OPEN_OPTIONS, (option) => phase(option) === 'learning');
    take(OPEN_OPTIONS, (option) => phase(option) === undefined);
    take(OPEN_OPTIONS, (option) => phase(option) === 'spare');
    take(CHOICE_OPTIONS - 1, ({ word }) => word !== null);
    take(CHOICE_OPTIONS - 1, () => true);
    return picked.map(({ key }) => key);
  }
}

/** The plan of one word session (P13 plan, D6), run by the app and the simulator. */
export function createWordPlan(deps: WordPlanDeps): WordPlan {
  return new LiveWordPlan(deps);
}
