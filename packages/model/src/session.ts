import { allKanaRows, heardAs, similarKana } from '@nekotype/engine';
import type { LearnKanaKey, Rng, RuleKey, Track } from '@nekotype/shared/types';
import {
  CHOICE_OPTIONS,
  CONTRAST_OPTIONS,
  FLUENCY_AT,
  FLUENCY_MAX,
  FLUENCY_MIN,
  LISTENING_SHARE,
  MISMATCH_MAX_KANA,
  RECENT_RECALLS,
  ROUND_MAX,
  RULE_ERRORS,
  RULE_WORDS,
  SESSION_TASKS,
  WEAK_ACCURACY,
  WEAK_CONFUSIONS,
  WEAK_MIN_RECALLS,
  WORD_EVERY,
  WORDS_START,
} from './constants';
import type { ModelState } from './fold';
import { ITEMS, trackItems } from './items';
import type { KanaItem, RowId } from './items';
import { nextTask } from './planner';
import type { PlannedTask } from './planner';
import { shuffle } from './rng';
import type { LogStats } from './stats';
import { median } from './view';
import { isReadable, kanaReadable } from './words';
import type { WordEntry } from './words';

// The session plan is `@nekotype/model/session`, not a part of the index: the learn store loads the
// index for the home, and a re-export there would load the plan with it (P9 plan, D29).
export { isReadable, wordEntry } from './words';
export type { WordEntry } from './words';
export { isSentenceOpen, sentenceEntry } from './sentences';
export type { SentenceEntry } from './sentences';
export { createPlacementPlan } from './placement';
export type { PlacementPlanDeps } from './placement';
export { createWordPlan } from './word-plan';
export type {
  MeaningQuestion,
  WordOutcome,
  WordPlan,
  WordPlanDeps,
  WordPlanTask,
  WordRoundItem,
} from './word-plan';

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
  | 'listening'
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
  'listening',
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
  /** The kana is played and picked from the introduced ones (P10 plan, D12). */
  | { readonly kind: 'listening'; readonly key: LearnKanaKey }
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
  | { readonly kind: 'fluency'; readonly keys: readonly LearnKanaKey[] }
  /** A row of the placement test (P11 plan, D3): its kana not introduced, shuffled. */
  | { readonly kind: 'place'; readonly row: RowId; readonly keys: readonly LearnKanaKey[] };

export type SessionPlanDeps = {
  /** `settings.learn.track` when the session starts. */
  readonly track: Track;
  /** The words of that track read by `wordEntry`, never the other track's (Q1). May be empty. */
  readonly words: readonly WordEntry[];
  /**
   * The words left to the word session, by text (`heldTexts`, P13 plan, D9): none is given in any
   * place, because it would show a meaning before its check. They still count for `WORDS_START`, so
   * the words do not leave the session because some are being learned. Default: none.
   */
  readonly held?: ReadonlySet<string>;
  readonly rng: Rng;
  /** What the screen can show; a feature left out falls back (D13, D14). Default: all. */
  readonly features?: ReadonlySet<PlanFeature>;
  /** Whether the sound of a kana can be heard now, asked at each task. Default: none can. */
  readonly heard?: (key: LearnKanaKey) => boolean;
  /** `SESSION_TASKS` unless a test asks for fewer. */
  readonly tasks?: number;
};

/** The fold's live state and statistics (`Fold.state`, `Fold.stats`). */
export type PlanInput = { readonly state: ModelState; readonly stats: LogStats | null };

export interface SessionPlan {
  /** The next task, planned on `input` at `now`; null when the session and its round are over. */
  next(input: PlanInput, now: number): SessionTask | null;
  /**
   * The task in place of the last one, when that was by ear and the learner cannot listen: for the
   * same kana, under the same count. The caller first makes `heard` say no, or it may be by ear
   * again. Null after any other task.
   */
  instead(input: PlanInput, now: number): SessionTask | null;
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

const NONE_HELD: ReadonlySet<string> = new Set();

const NONE_HEARD = (): boolean => false;

/**
 * One session of the P9 plan (D13): the kana planner's tasks with a word slot after every
 * `WORD_EVERY` of them, a rule introduction in a slot when one is due, the fluency run, the
 * closing word, and the round of the kana answered wrong; the mix (D14) turns a planner task into
 * another kind. A class, as the fold is: the session asks it once a task.
 */
class LivePlan implements SessionPlan {
  private readonly track: Track;
  private readonly words: readonly WordEntry[];
  private readonly held: ReadonlySet<string>;
  private readonly rng: Rng;
  private readonly features: ReadonlySet<PlanFeature>;
  private readonly heard: (key: LearnKanaKey) => boolean;
  private readonly tasks: number;

  private given = 0;
  /** Decided at the first `next` for the whole session (rule 2); null before. */
  private wordsOpen: boolean | null = null;
  /** Planner tasks since the last word slot that gave a task. */
  private sinceSlot = 0;
  private previous: LearnKanaKey | null = null;
  /** The kana of the last task when it was by ear: what `instead` asks another way. */
  private byEar: LearnKanaKey | null = null;
  private closingGiven = false;
  private ruleGiven = false;
  /** "Hiragana or katakana?" and "find the error" come once a session at most (D14). */
  private scriptGiven = false;
  private mismatchGiven = false;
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
    this.held = deps.held ?? NONE_HELD;
    this.rng = deps.rng;
    this.features = deps.features ?? ALL_FEATURES;
    this.heard = deps.heard ?? NONE_HEARD;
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
    this.byEar = null;
    this.wordsOpen ??= this.features.has('word') && this.readableCount(state, now) >= WORDS_START;

    // The end: the round.
    if (this.over || this.round !== null || this.closingGiven || this.given >= this.tasks) {
      return this.roundTask();
    }
    // The closing slot.
    if (this.given === this.tasks - 1) {
      const closing = this.closingWord(state, now);
      if (closing !== null) return closing;
    }
    // The run's slot.
    if (this.given === FLUENCY_AT - 1) {
      const run = this.fluencyRun(input);
      if (run !== null) return run;
    }
    // The word slot: a rule when one is due, else a word; with neither it waits for the next call.
    if (this.wordsOpen && this.sinceSlot >= WORD_EVERY) {
      const task = this.slotTask(state, now);
      if (task !== null) return task;
    }
    // The planner.
    const planned = nextTask(state, {
      now,
      track: this.track,
      previous: this.previous,
      rng: this.rng,
    });
    if (planned === null) return this.closingWord(state, now) ?? this.roundTask();
    this.sinceSlot += 1;
    this.previous = planned.key;
    this.see(planned.key);
    this.given += 1;
    return this.mix(state, planned, now);
  }

  instead({ state }: PlanInput): SessionTask | null {
    const key = this.byEar;
    if (key === null) return null;
    this.byEar = null;
    return this.recognitionTask(state, key, ITEMS.get(key));
  }

  record(wrong: readonly LearnKanaKey[]): void {
    if (this.round !== null) return;
    for (const key of wrong) {
      if (this.wrongSet.has(key)) continue;
      this.wrongSet.add(key);
      this.wrong.push(key);
    }
  }

  private readableCount(state: ModelState, now: number): number {
    let count = 0;
    for (const word of this.words) {
      if (isReadable(state, word, now)) count += 1;
      if (count >= WORDS_START) break;
    }
    return count;
  }

  /** A word not held, not among the learner's recent words (D9) and not given in this session. */
  private fresh(state: ModelState): (word: WordEntry) => boolean {
    const recent = new Set(state.learner.words);
    return ({ text }) => !this.held.has(text) && !recent.has(text) && !this.wordsGiven.has(text);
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
  private closingWord(state: ModelState, now: number): SessionTask | null {
    if (this.wordsOpen !== true || !this.features.has('closing') || this.closingGiven) return null;
    const fresh = this.fresh(state);
    const word = this.draw(
      this.words.filter(
        (w) =>
          fresh(w) && isReadable(state, w, now) && w.keys.every((key) => this.seenSet.has(key)),
      ),
    );
    if (word === null) return null;
    this.closingGiven = true;
    this.giveWord(word);
    return { kind: 'word', word, closing: true };
  }

  /** The word slot (rule 3): a rule introduction when one is due (D15), else a word (rule 4). */
  private slotTask(state: ModelState, now: number): SessionTask | null {
    const fresh = this.fresh(state);
    const rule =
      this.features.has('rule') && !this.ruleGiven ? this.dueRule(state, fresh, now) : null;
    if (rule !== null) {
      this.ruleGiven = true;
      this.ruleOfWords = rule.key;
      this.ruleWordsLeft = RULE_WORDS;
      this.sinceSlot = 0;
      this.giveWord(rule.example);
      return rule;
    }
    const readable = this.words.filter((w) => fresh(w) && isReadable(state, w, now));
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
    now: number,
  ): Extract<SessionTask, { kind: 'rule' }> | null {
    for (const key of RULES) {
      const rule = state.rules.get(key);
      if (rule !== undefined && rule.errors < RULE_ERRORS) continue;
      const example = this.draw(
        this.words.filter(
          (w) => w.rules.includes(key) && fresh(w) && readableWith(state, w, key, now),
        ),
      );
      if (example !== null) return { kind: 'rule', key, example, again: rule !== undefined };
    }
    return null;
  }

  /** The fluency run (D16): the slowest of the accurate learned kana of the track, shuffled. */
  private fluencyRun({ state, stats }: PlanInput): SessionTask | null {
    if (stats === null || !this.features.has('fluency')) return null;
    const eligible: { readonly key: LearnKanaKey; readonly ms: number }[] = [];
    for (const { key } of trackItems(this.track)) {
      if (state.items.get(key)?.phase !== 'learned') continue;
      const recall = stats.kana.get(key)?.recall.slice(-RECENT_RECALLS) ?? [];
      if (recall.length < WEAK_MIN_RECALLS) continue;
      if (recall.filter((r) => r.ok).length / recall.length < WEAK_ACCURACY) continue;
      eligible.push({ key, ms: median(recall.map((r) => r.ms)) });
    }
    if (eligible.length < FLUENCY_MIN) return null;
    // The sort is stable, so ties keep the track order.
    const keys = eligible
      .sort((a, b) => b.ms - a.ms)
      .slice(0, FLUENCY_MAX)
      .map((kana) => kana.key);
    shuffle(keys, this.rng);
    for (const key of keys) this.see(key);
    this.given += 1;
    return { kind: 'fluency', keys };
  }

  /** A task of the planner as the session's task: the first row of the mix that holds (D14). */
  private mix(state: ModelState, task: PlannedTask, now: number): SessionTask {
    const item = ITEMS.get(task.key);
    switch (task.kind) {
      case 'introduction':
        return { kind: 'introduction', key: task.key, via: this.introductionVia(state, item) };
      case 'recognition':
        return this.recognitionTask(state, task.key, item);
      case 'recall': {
        const mismatch = task.review ? this.mismatchTask(state, task.key, now) : null;
        return mismatch ?? { kind: 'recall', key: task.key, review: task.review, round: false };
      }
    }
  }

  /** The planner introduces a kana with parts only once they are learned. */
  private introductionVia(state: ModelState, item: KanaItem | undefined): IntroductionVia {
    if (this.features.has('build') && hasParts(item)) return 'build';
    if (this.features.has('transfer') && transferFrom(state, item) !== null) return 'transfer';
    return 'plain';
  }

  private recognitionTask(
    state: ModelState,
    key: LearnKanaKey,
    item: KanaItem | undefined,
  ): SessionTask {
    if (this.features.has('contrast')) {
      const set = contrastSet(state, key);
      if (set.some((other) => confusionsOf(state, key, other) >= WEAK_CONFUSIONS)) {
        const [alt] = set;
        if (alt !== undefined) {
          const options = [key, ...set.slice(0, CONTRAST_OPTIONS - 1)];
          return { kind: 'contrast', key, options, alt };
        }
      }
    }
    if (this.features.has('script') && !this.scriptGiven && bothTracksLearned(state)) {
      this.scriptGiven = true;
      return { kind: 'script', key };
    }
    if (this.asksByEar(state, key, item)) {
      this.byEar = key;
      return { kind: 'listening', key };
    }
    if (this.features.has('build') && hasParts(item)) return { kind: 'build', key };
    // A choice offers introduced kana only; with too few of them the kana is recalled.
    if (!hasChoice(state, item)) return { kind: 'recall', key, review: false, round: false };
    const from = this.features.has('transfer') ? transferFrom(state, item) : null;
    if (from !== null) return { kind: 'transfer', key, from };
    return { kind: 'recognition', key };
  }

  /**
   * Whether the kana is asked by ear. The draw comes last: a plan that hears nothing makes the
   * draws, and so gives the tasks, of a plan without sound.
   */
  private asksByEar(state: ModelState, key: LearnKanaKey, item: KanaItem | undefined): boolean {
    return (
      this.features.has('listening') &&
      this.heard(key) &&
      hasSounds(state, item) &&
      this.rng.next() < LISTENING_SHARE
    );
  }

  /**
   * "Find the error" (D14) for a review of `key`: a fresh readable word that holds it, where it
   * wears the romaji of the first kana of its contrast set.
   */
  private mismatchTask(state: ModelState, key: LearnKanaKey, now: number): SessionTask | null {
    if (!this.features.has('mismatch') || this.mismatchGiven) return null;
    const [alt] = contrastSet(state, key);
    if (alt === undefined || confusionsOf(state, key, alt) < WEAK_CONFUSIONS) return null;
    const fresh = this.fresh(state);
    const word = this.draw(
      this.words.filter(
        (w) =>
          w.keys.length <= MISMATCH_MAX_KANA &&
          w.keys.includes(key) &&
          fresh(w) &&
          isReadable(state, w, now),
      ),
    );
    if (word === null) return null;
    this.mismatchGiven = true;
    // The word was on the screen, so the session does not give it again. Its other kana are not
    // `seen`: the task is a choice of `key`.
    this.wordsGiven.add(word.text);
    return { kind: 'mismatch', key, alt, word, index: word.keys.indexOf(key) };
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

/** Every kana readable at `now`, and every rule it needs but `rule` introduced. */
function readableWith(state: ModelState, word: WordEntry, rule: RuleKey, now: number): boolean {
  for (const other of word.rules) if (other !== rule && !state.rules.has(other)) return false;
  return kanaReadable(state, word, now);
}

type IntroductionVia = Extract<SessionTask, { kind: 'introduction' }>['via'];

/** A kana built from parts: dakuten, handakuten, yōon, extended. */
function hasParts(item: KanaItem | undefined): boolean {
  return item !== undefined && item.parts.length > 0;
}

/** The hiragana a katakana can be met next to: its pair, once learned. */
function transferFrom(state: ModelState, item: KanaItem | undefined): LearnKanaKey | null {
  if (item === undefined || item.track !== 'katakana' || item.pair === null) return null;
  return state.items.get(item.pair)?.phase === 'learned' ? item.pair : null;
}

/**
 * Whether a recognition or a transfer of `item` has its `CHOICE_OPTIONS` − 1 distractors: introduced
 * kana of its track that share no spelling with it. The relaxed spellings share the most, so the
 * app finds as many in either strictness.
 */
function hasChoice(state: ModelState, item: KanaItem | undefined): boolean {
  if (item === undefined) return false;
  let count = 0;
  for (const key of state.items.keys()) {
    const other = ITEMS.get(key);
    if (other === undefined || other.track !== item.track || other.key === item.key) continue;
    if (sharesSpelling(item.kana, other.kana)) continue;
    count += 1;
    if (count >= CHOICE_OPTIONS - 1) return true;
  }
  return false;
}

/**
 * Whether the introduced kana of the track of `item`, itself among them, have `CHOICE_OPTIONS`
 * different sounds: no two options of a listening task may sound the same.
 */
function hasSounds(state: ModelState, item: KanaItem | undefined): boolean {
  if (item === undefined) return false;
  const sounds = new Set([heardAs(item.kana)]);
  for (const key of state.items.keys()) {
    const other = ITEMS.get(key);
    if (other === undefined || other.track !== item.track) continue;
    sounds.add(heardAs(other.kana));
    if (sounds.size >= CHOICE_OPTIONS) return true;
  }
  return false;
}

function bothTracksLearned(state: ModelState): boolean {
  let hiragana = false;
  let katakana = false;
  for (const [key, item] of state.items) {
    if (item.phase !== 'learned') continue;
    if (ITEMS.get(key)?.track === 'katakana') katakana = true;
    else hiragana = true;
    if (hiragana && katakana) return true;
  }
  return false;
}

function confusionsOf(state: ModelState, key: LearnKanaKey, given: LearnKanaKey): number {
  return state.confusions.get(key)?.get(given) ?? 0;
}

/** Each kana of the engine's table with its spellings of the relaxed mode. */
const SPELLINGS: ReadonlyMap<string, readonly string[]> = new Map(
  allKanaRows.flatMap((row) =>
    row.entries.flatMap((entry): [string, readonly string[]][] => {
      const spellings = [...entry.ime, ...entry.learner];
      const both: [string, readonly string[]][] = [[entry.katakana, spellings]];
      if (entry.hiragana !== undefined) both.push([entry.hiragana, spellings]);
      return both;
    }),
  ),
);

function sharesSpelling(a: string, b: string): boolean {
  const other = SPELLINGS.get(b) ?? [];
  return (SPELLINGS.get(a) ?? []).some((spelling) => other.includes(spelling));
}

/**
 * The contrast set of a kana (D14): the introduced kana of its track that look like it or that it
 * was confused with, without one that shares a spelling with it, since the prompt of a contrast is
 * a romaji that would fit both. By confusions, then the similar table, then the track.
 */
function contrastSet(state: ModelState, key: LearnKanaKey): readonly LearnKanaKey[] {
  const item = ITEMS.get(key);
  if (item === undefined) return [];
  const similar = similarKana(item.kana).map((kana): LearnKanaKey => `${item.track}:${kana}`);
  const candidates = new Set(similar);
  for (const [given, count] of state.confusions.get(key) ?? []) {
    if (count > 0) candidates.add(given);
  }
  const set: { readonly other: KanaItem; readonly count: number; readonly place: number }[] = [];
  for (const candidate of candidates) {
    const other = ITEMS.get(candidate);
    if (other === undefined || candidate === key || other.track !== item.track) continue;
    if (!state.items.has(candidate) || sharesSpelling(item.kana, other.kana)) continue;
    const place = similar.indexOf(candidate);
    set.push({
      other,
      count: confusionsOf(state, key, candidate),
      place: place === -1 ? similar.length : place,
    });
  }
  return set
    .sort((a, b) => b.count - a.count || a.place - b.place || a.other.index - b.other.index)
    .map((entry) => entry.other.key);
}

/** The plan of one session (P9 plan, D12, D13, D15). */
export function createSessionPlan(deps: SessionPlanDeps): SessionPlan {
  return new LivePlan(deps);
}
