import type { LearnKanaKey, Rng, RuleKey, Track } from '@nekotype/shared/types';
import {
  ROUND_MAX,
  RULE_ERRORS,
  RULE_WORDS,
  SESSION_TASKS,
  WORD_EVERY,
  WORDS_START,
} from './constants';
import type { ModelState } from './fold';
import { nextTask } from './planner';
import type { PlannedTask } from './planner';
import type { LogStats } from './stats';
import { isReadable, kanaIntroduced } from './words';
import type { WordEntry } from './words';

/** What the screen can show (P9 plan, D12): each pull request turns on the kinds it draws. */
export type PlanFeature =
  | 'word'
  | 'closing'
  | 'rule'
  | 'round'
  | 'contrast'
  | 'transfer'
  | 'build'
  | 'script'
  | 'mismatch'
  | 'fluency';

export const PLAN_FEATURES: readonly PlanFeature[] = [
  'word',
  'closing',
  'rule',
  'round',
  'contrast',
  'transfer',
  'build',
  'script',
  'mismatch',
  'fluency',
];

export type SessionTask =
  | {
      readonly kind: 'introduction';
      readonly key: LearnKanaKey;
      readonly via: 'plain' | 'transfer' | 'build';
    }
  | {
      readonly kind: 'recall';
      readonly key: LearnKanaKey;
      readonly review: boolean;
      /** A task of the round after the session. */
      readonly round: boolean;
    }
  | { readonly kind: 'recognition'; readonly key: LearnKanaKey }
  | {
      readonly kind: 'contrast';
      readonly key: LearnKanaKey;
      /** The kana and 1–3 of its contrast set, not shuffled. */
      readonly options: readonly LearnKanaKey[];
      readonly alt: LearnKanaKey;
    }
  | { readonly kind: 'transfer'; readonly key: LearnKanaKey; readonly from: LearnKanaKey }
  | { readonly kind: 'build'; readonly key: LearnKanaKey }
  | { readonly kind: 'script'; readonly key: LearnKanaKey }
  | {
      readonly kind: 'mismatch';
      readonly key: LearnKanaKey;
      readonly alt: LearnKanaKey;
      readonly word: WordEntry;
      /** The position of `key` in `word.keys` that wears the romaji of `alt`. */
      readonly index: number;
    }
  | { readonly kind: 'word'; readonly word: WordEntry; readonly closing: boolean }
  | {
      readonly kind: 'rule';
      readonly key: RuleKey;
      readonly example: WordEntry;
      /** The rule was introduced before: shown again after its errors. */
      readonly again: boolean;
    }
  | { readonly kind: 'fluency'; readonly keys: readonly LearnKanaKey[] };

export type SessionPlanDeps = {
  /** `settings.learn.track` when the session starts. */
  readonly track: Track;
  /** The words of that track read by `wordEntry`, never the other track's (Q1). May be empty. */
  readonly words: readonly WordEntry[];
  readonly rng: Rng;
  /** What the screen can show; a feature left out falls back (D13, D14). Default: all. */
  readonly features?: ReadonlySet<PlanFeature>;
  /** `SESSION_TASKS` unless a test asks for fewer. */
  readonly tasks?: number;
};

/** The fold's live state and statistics (`Fold.state`, `Fold.stats`). */
export type PlanInput = { readonly state: ModelState; readonly stats: LogStats | null };

export interface SessionPlan {
  /** The next task, planned on `input` at `now`; null when the session and its round are over. */
  next(input: PlanInput, now: number): SessionTask | null;
  /** The kana the last task answered wrong (verdict `wrong`), in the order they were answered. */
  record(wrong: readonly LearnKanaKey[]): void;
  /** Tasks given before the round: the number of the session line. */
  readonly count: number;
  /** The round's length once it has started; null before. */
  readonly roundSize: number | null;
  /** The round's kana in their order once it has started; null before (decision 162). */
  readonly roundKana: readonly LearnKanaKey[] | null;
  /** Tasks of the round given so far. */
  readonly roundCount: number;
  /** The kana of this session's tasks so far, each once, in the order first met (decision 165). */
  readonly seen: readonly LearnKanaKey[];
}

/** The rules in the order they are shown when both are due: っ first (D15). */
const RULES: readonly RuleKey[] = ['rule:sokuon', 'rule:choon'];

const ALL_FEATURES: ReadonlySet<PlanFeature> = new Set(PLAN_FEATURES);

/**
 * One session of the P9 plan (D13): the kana planner's tasks with a word slot after every
 * `WORD_EVERY` of them, a rule introduction in a slot when one is due, the closing word, and the
 * round of the kana answered wrong. The mix and the run come with PR 14: until then a planner task
 * keeps the planner's own kind and the run's slot gives nothing. A class, as the fold is: the
 * session asks it once a task.
 */
class LivePlan implements SessionPlan {
  private readonly track: Track;
  private readonly words: readonly WordEntry[];
  private readonly rng: Rng;
  private readonly features: ReadonlySet<PlanFeature>;
  private readonly tasks: number;

  private given = 0;
  /** Decided at the first `next` for the whole session (rule 2); null before. */
  private wordsOpen: boolean | null = null;
  /** Planner tasks since the last word slot that gave a task. */
  private sinceSlot = 0;
  private previous: LearnKanaKey | null = null;
  private closingGiven = false;
  private ruleGiven = false;
  /** The rule of the last introduction, and the word slots left that draw words needing it. */
  private ruleOfWords: RuleKey | null = null;
  private ruleWordsLeft = 0;
  /** The words given in this session, as `text`. */
  private readonly wordsGiven = new Set<string>();
  /** The kana answered wrong, each once, in the order of their first error. */
  private readonly wrong: LearnKanaKey[] = [];
  private readonly wrongSet = new Set<LearnKanaKey>();
  private readonly seenList: LearnKanaKey[] = [];
  private readonly seenSet = new Set<LearnKanaKey>();
  private round: readonly LearnKanaKey[] | null = null;
  private roundGiven = 0;
  /** Set when the session ends without a round (`round` off). */
  private over = false;

  constructor(deps: SessionPlanDeps) {
    this.track = deps.track;
    this.words = deps.words.filter((word) => word.track === deps.track);
    this.rng = deps.rng;
    this.features = deps.features ?? ALL_FEATURES;
    this.tasks = deps.tasks ?? SESSION_TASKS;
  }

  get count(): number {
    return this.given;
  }

  get roundSize(): number | null {
    return this.round === null ? null : this.round.length;
  }

  get roundKana(): readonly LearnKanaKey[] | null {
    return this.round;
  }

  get roundCount(): number {
    return this.roundGiven;
  }

  get seen(): readonly LearnKanaKey[] {
    return this.seenList;
  }

  next(input: PlanInput, now: number): SessionTask | null {
    const { state } = input;
    this.wordsOpen ??= this.features.has('word') && this.readableCount(state) >= WORDS_START;

    // The end: the round.
    if (this.over || this.round !== null || this.closingGiven || this.given >= this.tasks) {
      return this.roundTask();
    }
    // The closing slot.
    if (this.given === this.tasks - 1) {
      const closing = this.closingWord(state);
      if (closing !== null) return closing;
    }
    // The run's slot comes with PR 14. The word slot: a rule when one is due, else a word; with
    // neither it waits for the next call.
    if (this.wordsOpen && this.sinceSlot >= WORD_EVERY) {
      const task = this.slotTask(state);
      if (task !== null) return task;
    }
    // The planner.
    const planned = nextTask(state, {
      now,
      track: this.track,
      previous: this.previous,
      rng: this.rng,
    });
    if (planned === null) return this.closingWord(state) ?? this.roundTask();
    this.sinceSlot += 1;
    this.previous = planned.key;
    this.see(planned.key);
    this.given += 1;
    return sessionTaskOf(planned);
  }

  record(wrong: readonly LearnKanaKey[]): void {
    if (this.round !== null) return;
    for (const key of wrong) {
      if (this.wrongSet.has(key)) continue;
      this.wrongSet.add(key);
      this.wrong.push(key);
    }
  }

  private readableCount(state: ModelState): number {
    let count = 0;
    for (const word of this.words) {
      if (isReadable(state, word)) count += 1;
      if (count >= WORDS_START) break;
    }
    return count;
  }

  /** A word not among the learner's recent words (D9) and not given in this session. */
  private fresh(state: ModelState): (word: WordEntry) => boolean {
    const recent = new Set(state.learner.words);
    return (word) => !recent.has(word.text) && !this.wordsGiven.has(word.text);
  }

  private draw(pool: readonly WordEntry[]): WordEntry | null {
    if (pool.length === 0) return null;
    return pool[Math.min(pool.length - 1, Math.floor(this.rng.next() * pool.length))] ?? null;
  }

  private see(key: LearnKanaKey): void {
    if (this.seenSet.has(key)) return;
    this.seenSet.add(key);
    this.seenList.push(key);
  }

  private giveWord(word: WordEntry): void {
    this.wordsGiven.add(word.text);
    for (const key of word.keys) this.see(key);
    this.given += 1;
  }

  /** The closing word (rule 5), when the session gives one and one is made of its kana. */
  private closingWord(state: ModelState): SessionTask | null {
    if (this.wordsOpen !== true || !this.features.has('closing') || this.closingGiven) return null;
    const fresh = this.fresh(state);
    const word = this.draw(
      this.words.filter(
        (w) => fresh(w) && isReadable(state, w) && w.keys.every((key) => this.seenSet.has(key)),
      ),
    );
    if (word === null) return null;
    this.closingGiven = true;
    this.giveWord(word);
    return { kind: 'word', word, closing: true };
  }

  /** The word slot (rule 3): a rule introduction when one is due (D15), else a word (rule 4). */
  private slotTask(state: ModelState): SessionTask | null {
    const fresh = this.fresh(state);
    const rule = this.features.has('rule') && !this.ruleGiven ? this.dueRule(state, fresh) : null;
    if (rule !== null) {
      this.ruleGiven = true;
      this.ruleOfWords = rule.key;
      this.ruleWordsLeft = RULE_WORDS;
      this.sinceSlot = 0;
      this.giveWord(rule.example);
      return rule;
    }
    const readable = this.words.filter((w) => fresh(w) && isReadable(state, w));
    let pool = readable;
    const ruleOfWords = this.ruleOfWords;
    if (this.ruleWordsLeft > 0 && ruleOfWords !== null) {
      const needing = readable.filter((w) => w.rules.includes(ruleOfWords));
      if (needing.length > 0) pool = needing;
    }
    const word = this.draw(pool);
    if (word === null) return null;
    if (this.ruleWordsLeft > 0) this.ruleWordsLeft -= 1;
    this.sinceSlot = 0;
    this.giveWord(word);
    return { kind: 'word', word, closing: false };
  }

  /**
   * The first rule due (D15) with its example: a fresh word that needs it and is readable with it
   * introduced. A rule is due when it is not introduced, or when its errors in a row reached
   * `RULE_ERRORS`; with no fresh example the rule cannot be shown and is not due.
   */
  private dueRule(
    state: ModelState,
    fresh: (word: WordEntry) => boolean,
  ): Extract<SessionTask, { kind: 'rule' }> | null {
    for (const key of RULES) {
      const rule = state.rules.get(key);
      if (rule !== undefined && rule.errors < RULE_ERRORS) continue;
      const example = this.draw(
        this.words.filter((w) => w.rules.includes(key) && fresh(w) && readableWith(state, w, key)),
      );
      if (example !== null) return { kind: 'rule', key, example, again: rule !== undefined };
    }
    return null;
  }

  /** The round (rule 6): started at the first call after the session, then one kana a call. */
  private roundTask(): SessionTask | null {
    if (this.round === null) {
      if (this.over || !this.features.has('round')) {
        this.over = true;
        return null;
      }
      this.round = this.wrong.slice(0, ROUND_MAX);
    }
    const key = this.round[this.roundGiven];
    if (key === undefined) return null;
    this.roundGiven += 1;
    this.previous = key;
    this.see(key);
    return { kind: 'recall', key, review: false, round: true };
  }
}

/** Every kana introduced, and every rule it needs but `rule` introduced. */
function readableWith(state: ModelState, word: WordEntry, rule: RuleKey): boolean {
  for (const other of word.rules) if (other !== rule && !state.rules.has(other)) return false;
  return kanaIntroduced(state, word);
}

/** A planner task as the session's task: the planner's own kind until the mix (PR 14). */
function sessionTaskOf(task: PlannedTask): SessionTask {
  switch (task.kind) {
    case 'introduction':
      return { kind: 'introduction', key: task.key, via: 'plain' };
    case 'recall':
      return { kind: 'recall', key: task.key, review: task.review, round: false };
    case 'recognition':
      return { kind: 'recognition', key: task.key };
  }
}

/** The plan of one session (P9 plan, D12, D13, D15). */
export function createSessionPlan(deps: SessionPlanDeps): SessionPlan {
  return new LivePlan(deps);
}
