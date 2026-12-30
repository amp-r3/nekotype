import type {
  EventId,
  IntroductionEvent,
  LearnKanaKey,
  LogEvent,
  AnswerEvent,
  MeaningEvent,
  RuleKey,
  Track,
  WordKey,
} from '@nekotype/shared/types';
import {
  ADAPT_RATE,
  GAP_MIN_MS,
  GAPS_KEPT,
  GRADUATE,
  OUTCOMES_KEPT,
  SITTINGS_KEPT,
  TASK_MS_KEPT,
  DAY_MS,
  WORDS_RECENT,
} from './constants';
import { firstMemory, nextMemory } from './fsrs';
import type { Grade, Memory } from './fsrs';
import { eachKanaEffect, isAgain } from './grade';
import type { EffectSink } from './grade';
import { ITEMS, isRuleKey, isWordKey, itemOf } from './items';
import type { KanaItem } from './items';
import { recallsToLearn, stepPassed } from './learner';
import { compareEvents, eventKey, localDay } from './order';
import { allDevices, isTimed, lineOf, logMs, notePace, oneDevice } from './pace';
import type { LivePace, Pace, TimedTask } from './pace';
import {
  copyStats,
  emptyStats,
  liveStats,
  noteAnswer,
  noteDayTask,
  noteIntro,
  noteRule,
  notePlace,
  noteSession,
  noteTest,
  snapshotStats,
} from './stats';
import type { KanaLogSlot, LogStats, MutableKana, StatsData } from './stats';
import { nextWord } from './word-state';
import type { WordState } from './word-state';

export type Phase = 'learning' | 'learned'; // a new kana has no entry

/**
 * One kana as the model knows it. An item of a live `fold.state` belongs to the fold: the next
 * `apply` changes it in place, and its reference stays the same when its content changes. Read it
 * at once; to keep an item or to compare it across an `apply`, take it from `snapshot()`.
 */
export type ItemState = {
  readonly phase: Phase;
  readonly memory: Memory; // FSRS-6; stability in days
  /** `at` of the last event that updated it: introduction, answer, credit. */
  readonly lastAt: number;
  /** Local day of `lastAt`, in the zone of the device that wrote that event. */
  readonly lastDay: number;
  /**
   * Correct recalls in a row while learning: a recall or a word's kana not judged `wrong`, given
   * once its step has passed (ADR 131).
   */
  readonly streak: number;
  /**
   * The number of the last task that asked it (credit does not move it): `learner.tasks` before
   * that task. Every kana of one task (a word, a run) takes the same number (P9 plan, D9).
   */
  readonly lastTask: number;
  /**
   * `at` the learning step counts from (ADR 131): the introduction, the last error that reset the
   * streak, or the last recall that added to it. An answer before the step has passed leaves it.
   */
  readonly stepAt: number;
};

/**
 * An `ItemState` the fold owns and changes in place: one object per kana for the fold's life, so a
 * grade makes no object and leaves its map as it is. `snapshot`, `clone` and `foldFromState` copy
 * them.
 */
type LiveItem = {
  phase: Phase;
  memory: Memory;
  lastAt: number;
  lastDay: number;
  streak: number;
  lastTask: number;
  stepAt: number;
};

/**
 * A copy of `item`. `memory` is copied by reference: that is safe only while `Memory` is immutable
 * and `nextMemory` returns a new object, so a grade replaces the memory and never changes it.
 */
function copyItem(item: ItemState): LiveItem {
  return {
    phase: item.phase,
    memory: item.memory,
    lastAt: item.lastAt,
    lastDay: item.lastDay,
    streak: item.streak,
    lastTask: item.lastTask,
    stepAt: item.stepAt,
  };
}

/** A map of copies of the items, in the order of `from`. */
function copyItems(from: ReadonlyMap<LearnKanaKey, ItemState>): Map<LearnKanaKey, LiveItem> {
  const copy = new Map<LearnKanaKey, LiveItem>();
  for (const [key, item] of from) copy.set(key, copyItem(item));
  return copy;
}

export type LearnerState = {
  /**
   * Tasks folded: the introductions and answers of one `(dev, at)` are one task (P9 plan, D9). A row
   * of a placement test is a task of this count, but it moves none of the clock below.
   */
  readonly tasks: number;
  /**
   * The clock of the learner's habits, `lastTaskAt` to `taskMs`: it moves on every task but a row of
   * a placement test, and stops from the first row of a test to its last, so the time a test takes
   * is in no interval, gap or sitting (P11 plan, D2). A task of a word session moves `lastTaskAt`
   * and `gaps` only: a sitting is the time of its kana (P13 plan, D3).
   */
  readonly lastTaskAt: number | null;
  /**
   * `at` of the first kana task of the current sitting (a sitting ends at a gap over an hour),
   * moved on by the time its words took; null while it has no kana task.
   */
  readonly sittingStart: number | null;
  /** The last 10 gaps of over an hour between two tasks, ms, oldest first. */
  readonly gaps: readonly number[];
  /** The last 10 finished sittings with a kana task: first to last task without the words, ms. */
  readonly sittings: readonly number[];
  /** The last 200 intervals between two kana tasks of one sitting, ms. */
  readonly taskMs: readonly number[];
  /** Moving average of review outcomes, rate 0.05, from 0.90. */
  readonly observed: number;
  /** The last 200 outcomes of answers on learning kana and of reviews (the forecast). */
  readonly outcomes: { readonly learning: readonly boolean[]; readonly review: readonly boolean[] };
  /** Per `dev`, the `tz` of its last `start`, `test` or `words`. */
  readonly tz: Readonly<Record<string, number>>;
  /**
   * The paces of ADR 115, keyed by `oneDevice(task, dev)` and `allDevices(task)`: what separates a
   * good timed answer from a hard one.
   */
  readonly pace: ReadonlyMap<string, Pace>;
  /**
   * The `w` of the last WORDS_RECENT word tasks of the kana sessions, oldest first, one per task: the
   * session plan does not give them again (P9 plan, D9).
   */
  readonly words: readonly string[];
};

export type RuleState = {
  /** Rule errors in a row; a right rule token and an introduction set it to 0. */
  readonly errors: number;
};

export type ModelState = {
  readonly items: ReadonlyMap<LearnKanaKey, ItemState>;
  readonly learner: LearnerState;
  /** asked → given → count; only counts above 0. */
  readonly confusions: ReadonlyMap<LearnKanaKey, ReadonlyMap<LearnKanaKey, number>>;
  /** The rules introduced, by key (P9 plan, D8). */
  readonly rules: ReadonlyMap<RuleKey, RuleState>;
  /** The words of the set that are not new (P13 plan, D4). */
  readonly words: ReadonlyMap<WordKey, WordState>;
  /** The most words that were learned at a `words` event: at the end of an earlier word session. */
  readonly wordsBest: number;
};

export type FoldOptions = {
  readonly stats: boolean;
  /**
   * The line in ms of a timed answer instead of its pace: the forecast's plays grade every
   * correct answer good, and the simulator grades by rules of its own. The pace still follows
   * the answers.
   */
  readonly line?: (answer: AnswerEvent) => number;
};
export type ApplyResult = 'applied' | 'duplicate' | 'out-of-order';

export interface Fold {
  /** Applies an event that sorts after the last one applied; otherwise changes nothing. */
  apply(event: LogEvent): ApplyResult;
  /**
   * Live and read-only: valid until the next `apply`, which may change any part of it in place, an
   * `ItemState` included. The planner reads it.
   */
  readonly state: ModelState;
  /** Live statistics (D7), valid until the next `apply` as `state` is; null when `stats` is false. */
  readonly stats: LogStats | null;
  readonly last: EventId | null;
  /** Events skipped by rule 1. */
  readonly ignored: number;
  /** Copies that later applies do not change, for signals: O(kana + days). */
  snapshot(): { readonly state: ModelState; readonly stats: LogStats | null };
  /** An independent fold with the same state; the forecast clones with `stats: false`. */
  clone(options?: Partial<FoldOptions>): Fold;
}

const OBSERVED_START = 0.9;

/**
 * The last `max` values pushed, oldest first. A push moves the start instead of shifting the list
 * (the long lists take a push on every task and are read only now and then); the list is cut when
 * read, and kept until the next push. A class, as the fold is: see `LiveFold`.
 */
class Kept<T> {
  private readonly max: number;
  private values: T[];
  private start = 0;
  private cut: readonly T[] | null = null;

  constructor(max: number, from: readonly T[]) {
    this.max = max;
    this.values = [...from];
  }

  push(value: T): void {
    this.values.push(value);
    if (this.values.length - this.start > this.max) {
      this.start = this.values.length - this.max;
      if (this.start >= this.max) {
        this.values = this.values.slice(this.start);
        this.start = 0;
      }
    }
    this.cut = null;
  }

  list(): readonly T[] {
    this.cut ??= this.values.slice(this.start);
    return this.cut;
  }
}

/** The lists of the learner that take a push on every task. */
type LearnerLists = {
  readonly taskMs: Kept<number>;
  readonly learning: Kept<boolean>;
  readonly review: Kept<boolean>;
};

type MutableLearner = {
  tasks: number;
  lastTaskAt: number | null;
  sittingStart: number | null;
  gaps: number[];
  sittings: number[];
  /** Read from `LearnerLists`. */
  readonly taskMs: readonly number[];
  observed: number;
  /** Read from `LearnerLists`. */
  readonly outcomes: { readonly learning: readonly boolean[]; readonly review: readonly boolean[] };
  tz: Record<string, number>;
  pace: Map<string, LivePace>;
  words: string[];
};

/**
 * The task being folded (P9 plan, D9): the `(dev, at)` of its first event, its number, whether it
 * has given `learner.words` its word, and whether it moves the learner's clock (a row of a
 * placement test does not). `testRow`: the `at` of the last row of the running test while the clock
 * is stopped, null while it runs (P11 plan, D2). `words`: the last task of the clock was one of a
 * word session (P13 plan, D3).
 */
type CurrentTask = {
  dev: string | null;
  at: number;
  no: number;
  word: boolean;
  clock: boolean;
  testRow: number | null;
  words: boolean;
};

function noTask(): CurrentTask {
  return { dev: null, at: 0, no: 0, word: false, clock: true, testRow: null, words: false };
}

/**
 * The `n`s of one device, as a set of numbers would hold them: a bit per whole number below
 * SEEN_BITS (`n` is 1, 2, 3, … per device), a set for any other number. A set of every `n`
 * costs a fifth of the fold in Chromium.
 */
type SeenNumbers = { bits: Uint8Array; other: Set<number> | null };

const SEEN_BITS = 2 ** 22;

function isSmall(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n < SEEN_BITS;
}

function emptySeen(): SeenNumbers {
  return { bits: new Uint8Array(1024), other: null };
}

function copySeen(s: SeenNumbers): SeenNumbers {
  return { bits: s.bits.slice(), other: s.other === null ? null : new Set(s.other) };
}

function hasSeen(s: SeenNumbers, n: number): boolean {
  if (!isSmall(n)) return s.other?.has(n) ?? false;
  return ((s.bits[n >>> 3] ?? 0) & (1 << (n & 7))) !== 0;
}

function addSeen(s: SeenNumbers, n: number): void {
  if (!isSmall(n)) {
    (s.other ??= new Set()).add(n);
    return;
  }
  const at = n >>> 3;
  if (at >= s.bits.length) {
    const grown = new Uint8Array(Math.max(at + 1, s.bits.length * 2));
    grown.set(s.bits);
    s.bits = grown;
  }
  s.bits[at] = (s.bits[at] ?? 0) | (1 << (n & 7));
}

type Data = {
  readonly items: Map<LearnKanaKey, LiveItem>;
  readonly learner: MutableLearner;
  readonly lists: LearnerLists;
  readonly confusions: Map<LearnKanaKey, Map<LearnKanaKey, number>>;
  readonly rules: Map<RuleKey, RuleState>;
  readonly words: Map<WordKey, WordState>;
  wordsBest: number;
  readonly task: CurrentTask;
  /** The devices in a word session: the last of their `words`, `start` and `test` was `words`. */
  readonly inWords: Set<string>;
  /** Per `dev`, the `n` of every event applied (numbers are cheaper than `eventKey` strings). */
  readonly seen: Map<string, SeenNumbers>;
  /** Null when the fold keeps no statistics. */
  readonly stats: StatsData | null;
  /** The last event applied, kept as it came: `Fold.last` copies its identity when asked. */
  last: LogEvent | null;
  ignored: number;
};

function pushKept<T>(list: T[], value: T, max: number): void {
  list.push(value);
  while (list.length > max) list.shift();
}

const START: LearnerState = {
  tasks: 0,
  lastTaskAt: null,
  sittingStart: null,
  gaps: [],
  sittings: [],
  taskMs: [],
  observed: OBSERVED_START,
  outcomes: { learning: [], review: [] },
  tz: {},
  pace: new Map(),
  words: [],
};

/** A fold's learner from `from` (copied) and its lists. */
function learnerOf(from: LearnerState): { learner: MutableLearner; lists: LearnerLists } {
  const lists: LearnerLists = {
    taskMs: new Kept(TASK_MS_KEPT, from.taskMs),
    learning: new Kept(OUTCOMES_KEPT, from.outcomes.learning),
    review: new Kept(OUTCOMES_KEPT, from.outcomes.review),
  };
  const learner: MutableLearner = {
    tasks: from.tasks,
    lastTaskAt: from.lastTaskAt,
    sittingStart: from.sittingStart,
    gaps: [...from.gaps],
    sittings: [...from.sittings],
    get taskMs() {
      return lists.taskMs.list();
    },
    observed: from.observed,
    outcomes: {
      get learning() {
        return lists.learning.list();
      },
      get review() {
        return lists.review.list();
      },
    },
    tz: { ...from.tz },
    pace: new Map([...from.pace].map(([key, p]) => [key, { level: p.level, count: p.count }])),
    words: [...from.words],
  };
  return { learner, lists };
}

/** A plain copy that later applies do not change. */
function copyLearner(l: LearnerState): LearnerState {
  return {
    tasks: l.tasks,
    lastTaskAt: l.lastTaskAt,
    sittingStart: l.sittingStart,
    gaps: [...l.gaps],
    sittings: [...l.sittings],
    taskMs: [...l.taskMs],
    observed: l.observed,
    outcomes: { learning: [...l.outcomes.learning], review: [...l.outcomes.review] },
    tz: { ...l.tz },
    pace: new Map([...l.pace].map(([key, p]) => [key, { level: p.level, count: p.count }])),
    words: [...l.words],
  };
}

function copyConfusions(
  from: ReadonlyMap<LearnKanaKey, ReadonlyMap<LearnKanaKey, number>>,
): Map<LearnKanaKey, Map<LearnKanaKey, number>> {
  const copy = new Map<LearnKanaKey, Map<LearnKanaKey, number>>();
  for (const [asked, row] of from) copy.set(asked, new Map(row));
  return copy;
}

/** `stats`: whether the copy keeps statistics (empty ones when `d` had none). */
function copyData(d: Data, stats: boolean): Data {
  return {
    items: copyItems(d.items),
    ...learnerOf(d.learner),
    confusions: copyConfusions(d.confusions),
    rules: new Map(d.rules),
    words: new Map(d.words),
    wordsBest: d.wordsBest,
    task: { ...d.task },
    inWords: new Set(d.inWords),
    seen: new Map([...d.seen].map(([dev, ns]) => [dev, copySeen(ns)])),
    stats: stats ? (d.stats === null ? emptyStats() : copyStats(d.stats)) : null,
    last: d.last,
    ignored: d.ignored,
  };
}

function emptyData(stats: boolean): Data {
  return {
    items: new Map(),
    ...learnerOf(START),
    confusions: new Map(),
    rules: new Map(),
    words: new Map(),
    wordsBest: 0,
    task: noTask(),
    inWords: new Set(),
    seen: new Map(),
    stats: stats ? emptyStats() : null,
    last: null,
    ignored: 0,
  };
}

/** The paces of one timed task on the device being folded, as the fold looked them up. */
type PaceSlot = { own: LivePace | undefined; all: LivePace | undefined };

/** A key and its item; one per key. */
export type ItemSlot = {
  readonly key: LearnKanaKey;
  readonly item: ItemState;
  /** The key's track in `ITEMS`; null for a key that is not there. */
  readonly track: Track | null;
};

/**
 * A slot as the fold keeps it: the item it shares with the fold's map, and its kana's log of the
 * statistics (`KanaLogSlot`), null until an answer looks it up. The log belongs to the statistics
 * of the fold that made the slot.
 */
type KeptSlot = {
  readonly key: LearnKanaKey;
  readonly item: LiveItem;
  readonly track: Track | null;
  log: MutableKana | null;
  run: KanaLogSlot['run'];
};

function newSlot(key: LearnKanaKey, item: ItemState): ItemSlot {
  return { key, item, track: ITEMS.get(key)?.track ?? null };
}

/**
 * The items of a map in its order, as an array: the planner reads every item on every task (a
 * forecast plays up to 18,000 tasks), and an array is cheaper to walk than a map. `slotOf` finds
 * a key's slot.
 */
export type ItemSlots = {
  readonly slots: readonly ItemSlot[];
  readonly slotOf: (key: LearnKanaKey) => ItemSlot | undefined;
};

/** The slots a fold keeps beside the map it owns, changed with every change of the map. */
const KEPT_SLOTS = new WeakMap<ReadonlyMap<LearnKanaKey, ItemState>, ItemSlots>();

/** The slots of `items`: the ones its fold keeps, or new ones for any other map. Not part of the package's index. */
export function itemSlots(items: ReadonlyMap<LearnKanaKey, ItemState>): ItemSlots {
  const kept = KEPT_SLOTS.get(items);
  if (kept !== undefined) return kept;
  const slots = [...items].map(([key, item]) => newSlot(key, item));
  return { slots, slotOf: (key) => slots.find((slot) => slot.key === key) };
}

/**
 * The fold. A class rather than closures: every fold shares one `apply` and one `grade`, so the
 * calls to them (`foldLog`, the forecast's plays, `eachKanaEffect`) stay monomorphic; a closure
 * per fold made the optimized `foldLog` give up on each new fold. It is also the sink of the
 * effects.
 */
class LiveFold implements Fold, EffectSink {
  readonly state: ModelState;
  private readonly data: Data;
  private readonly options: FoldOptions;
  // The map's slots, in its order: `introduce` adds a key to both; a slot and the map share the
  // item, which a grade changes in place.
  private readonly slots: KeptSlot[] = [];
  private readonly slotByKey = new Map<LearnKanaKey, KeptSlot>();
  // The slots of the kana of `ITEMS`, by `KanaItem.slot`: the fold finds a kana's slot there.
  private readonly slotAt: (KeptSlot | undefined)[] = new Array<KeptSlot | undefined>(
    ITEMS.size,
  ).fill(undefined);
  // The `dev` of the last event applied, as the fold keeps it: the next event of that device is
  // given this string, so that the comparisons after this one (its numbers, its zone, its task, its
  // paces) find the very same string. Strings of a structured clone, as the browser's log has, are
  // each their own copy, and two copies compare character by character.
  private dev: string | null = null;
  // The zone of the last `dev` asked: a log is long runs of one device, and a session start
  // forgets it.
  private zoneDev: string | null = null;
  private zone = 0;
  // The `n`s of the last `dev` applied, for the same reason.
  private seenDev: string | null = null;
  private seenOf: SeenNumbers | undefined = undefined;
  // `recallsToLearn` reads only `observed`, which moves on reviews alone.
  private recallsObserved = Number.NaN;
  private recalls = 0;
  // The answer being applied: what the grades read. `answerSlot` is the slot of the kana it asked,
  // the only one a main grade names.
  private answerAt = 0;
  private answerDay = 0;
  private correctRecall = false;
  private answerSlot: KeptSlot | undefined = undefined;
  // The paces of the last device answered, by task: a log is long runs of one device, and a P9
  // session moves between recall, the kana of a word and a run's kana at every task.
  private paceDev: string | null = null;
  private readonly paceByTask = new Map<TimedTask, PaceSlot>();
  private paceSlot: PaceSlot = { own: undefined, all: undefined };

  constructor(data: Data, options: FoldOptions) {
    this.data = data;
    this.options = options;
    const { items, learner, confusions, rules, words } = data;
    this.state = {
      items,
      learner,
      confusions,
      rules,
      words,
      get wordsBest() {
        return data.wordsBest;
      },
    };
    const { slots, slotByKey, slotAt } = this;
    for (const [key, item] of items) {
      const kana = ITEMS.get(key);
      const slot: KeptSlot = { key, item, track: kana?.track ?? null, log: null, run: null };
      slots.push(slot);
      slotByKey.set(key, slot);
      if (kana !== undefined) slotAt[kana.slot] = slot;
    }
    KEPT_SLOTS.set(items, { slots, slotOf: (key) => slotByKey.get(key) });
  }

  apply(event: LogEvent): ApplyResult {
    const dev = this.deviceOf(event.dev);
    const ns = this.seenNumbers(dev);
    if (ns !== undefined && hasSeen(ns, event.n)) return 'duplicate';
    const { last } = this.data;
    if (last !== null && compareEvents(event, last) <= 0) return 'out-of-order';
    this.applyNew(event, dev, ns);
    return 'applied';
  }

  /**
   * `apply` for `foldLog`, whose list is in strict order: the event sorts after the last one
   * applied, so only a repeat of its `(dev, n)` is left to skip, which strict order allows.
   */
  applyNext(event: LogEvent): void {
    const dev = this.deviceOf(event.dev);
    const ns = this.seenNumbers(dev);
    if (ns === undefined || !hasSeen(ns, event.n)) this.applyNew(event, dev, ns);
  }

  /**
   * Applies an event that is not a repeat and sorts after the last one; `dev`: its `dev` as
   * `deviceOf` gives it, `ns`: that device's `n`s.
   */
  private applyNew(event: LogEvent, dev: string, ns: SeenNumbers | undefined): void {
    const { data } = this;
    if (ns === undefined) {
      const added = emptySeen();
      addSeen(added, event.n);
      data.seen.set(dev, added);
      this.seenDev = dev;
      this.seenOf = added;
    } else {
      addSeen(ns, event.n);
    }
    data.last = event;

    if (event.t === 'start') {
      this.enter(dev, event.tz, false);
      if (data.stats !== null) noteSession(data.stats, 'start');
    } else if (event.t === 'end') {
      if (data.stats !== null) noteSession(data.stats, 'end');
    } else if (event.t === 'test') {
      // A placement test sets the zone as a session start does, and is no session (P11 plan, D2).
      this.enter(dev, event.tz, false);
      // Its rows stop the clock from the first: the time since an earlier test's rows runs.
      data.task.testRow = null;
      if (data.stats !== null) noteTest(data.stats, event.track);
    } else if (event.t === 'words') {
      // A word session is no `start`: no counter of the sessions sees it (P13 plan, D2).
      this.enter(dev, event.tz, true);
      let learned = 0;
      for (const word of data.words.values()) if (word.phase === 'learned') learned += 1;
      data.wordsBest = Math.max(data.wordsBest, learned);
    } else if (event.t === 'meaning') {
      // An answer of a check belongs to the reading before it; one of the round is a task.
      if (event.q === 'round') this.beginTask(dev, event.at);
      this.moveWord(event.k, event, dev);
    } else {
      // The key is told apart once: a kana of the table, a rule or unknown.
      const kana = itemOf(event.k);
      if (event.t === 'intro') {
        if (kana !== undefined) {
          this.beginTask(dev, event.at);
          if (this.slotAt[kana.slot] === undefined) this.introduce(kana, dev, event.at);
        } else if (isRuleKey(event.k)) {
          this.beginTask(dev, event.at);
          // Showing a rule again starts its count again (D8).
          data.rules.set(event.k, { errors: 0 });
          if (data.stats !== null) noteRule(data.stats, event.k, data.task.no);
        } else if (isWordKey(event.k)) {
          // No task: it belongs to the reading before it (P13 plan, D3).
          this.moveWord(event.k, event, dev);
        } else {
          data.ignored += 1;
        }
      } else if (event.task === 'pair' && (kana !== undefined || isRuleKey(event.k))) {
        // It moves nothing: a task and an answer of the day, its word a recent one (P10 plan, D4).
        this.beginTask(dev, event.at);
        this.noteWord(event);
        if (data.stats !== null) {
          noteAnswer(data.stats, event, null, null, this.dayOf(dev, event.at), event.ok);
        }
      } else if (kana !== undefined) {
        this.beginTask(dev, event.at, event.task !== 'place');
        this.noteWord(event);
        this.applyAnswer(event, kana, dev);
      } else if (isRuleKey(event.k)) {
        this.beginTask(dev, event.at);
        this.noteWord(event);
        const errors = data.rules.get(event.k)?.errors ?? 0;
        data.rules.set(event.k, { errors: event.ok ? 0 : errors + 1 });
        if (data.stats !== null) {
          noteRule(data.stats, event.k, data.task.no);
          noteAnswer(data.stats, event, null, null, this.dayOf(dev, event.at), event.ok);
        }
      } else {
        data.ignored += 1;
      }
    }
  }

  get stats(): LogStats | null {
    return this.data.stats === null ? null : liveStats(this.data.stats);
  }

  get last(): EventId | null {
    const { last } = this.data;
    return last === null ? null : { at: last.at, dev: last.dev, n: last.n };
  }

  get ignored(): number {
    return this.data.ignored;
  }

  snapshot(): { readonly state: ModelState; readonly stats: LogStats | null } {
    const { data } = this;
    return {
      state: {
        items: copyItems(data.items),
        learner: copyLearner(data.learner),
        confusions: copyConfusions(data.confusions),
        rules: new Map(data.rules),
        words: new Map(data.words),
        wordsBest: data.wordsBest,
      },
      stats: data.stats === null ? null : snapshotStats(data.stats),
    };
  }

  clone(over: Partial<FoldOptions> = {}): Fold {
    const next = { ...this.options, ...over };
    return new LiveFold(copyData(this.data, next.stats), next);
  }

  gradeAsked(_key: LearnKanaKey, g: Grade): void {
    const slot = this.answerSlot;
    if (slot !== undefined) this.grade(slot, g, true);
  }

  gradeOther(at: number, g: Grade): void {
    const slot = this.slotAt[at];
    if (slot !== undefined) this.grade(slot, g, false);
  }

  /** Rule 7, and rule 8 for the main kana: the slot's item changes in place. */
  private grade(slot: KeptSlot, g: Grade, main: boolean): void {
    const { item } = slot;
    const elapsed = Math.max(0, this.answerAt - item.lastAt) / DAY_MS;
    item.memory = nextMemory(item.memory, g, elapsed, this.answerDay === item.lastDay);
    if (main) {
      // Rule 8: the phase and the streak of the kana the task asked.
      if (g === 1) {
        item.phase = 'learning';
        item.streak = 0;
        item.stepAt = this.answerAt;
      } else if (
        item.phase === 'learning' &&
        this.correctRecall &&
        // ADR 131: a recall before its step has passed (the planner's fallback) adds nothing.
        stepPassed(item, this.answerAt)
      ) {
        item.streak += 1;
        item.stepAt = this.answerAt;
      }
      if (item.phase === 'learning' && item.streak >= this.recallsNow()) item.phase = 'learned';
      item.lastTask = this.data.task.no;
    }
    item.lastAt = this.answerAt;
    item.lastDay = this.answerDay;
  }

  confusion(asked: LearnKanaKey, given: LearnKanaKey, delta: 1 | -1): void {
    const { confusions } = this.data;
    const row = confusions.get(asked) ?? new Map<LearnKanaKey, number>();
    const count = Math.max(0, (row.get(given) ?? 0) + delta);
    if (count > 0) row.set(given, count);
    else row.delete(given);
    if (row.size > 0) confusions.set(asked, row);
    else confusions.delete(asked);
  }

  learned(at: number): boolean {
    return this.slotAt[at]?.item.phase === 'learned';
  }

  /** `dev` starts a session or a test in the zone `tz`; `words`: a word session. */
  private enter(dev: string, tz: number, words: boolean): void {
    const { learner, inWords } = this.data;
    learner.tz[dev] = tz;
    this.zoneDev = null;
    if (words) inWords.add(dev);
    else inWords.delete(dev);
  }

  /** The introduction of a word or an answer about its meaning (P13 plan, D4). */
  private moveWord(key: WordKey, event: IntroductionEvent | MeaningEvent, dev: string): void {
    const { words } = this.data;
    const word = words.get(key);
    const next = nextWord(word, event, this.dayOf(dev, event.at));
    if (next !== undefined && next !== word) words.set(key, next);
  }

  /** The local day of `at` on `dev`, in the zone of its last `start`, `test` or `words`. */
  private dayOf(dev: string, at: number): number {
    if (dev !== this.zoneDev) {
      this.zone = this.data.learner.tz[dev] ?? 0;
      this.zoneDev = dev;
    }
    return localDay(at, this.zone);
  }

  /** `dev`, or the equal string of the event before it (see `dev`). */
  private deviceOf(dev: string): string {
    if (dev === this.dev) return this.dev;
    this.dev = dev;
    return dev;
  }

  private seenNumbers(dev: string): SeenNumbers | undefined {
    if (dev !== this.seenDev) {
      this.seenOf = this.data.seen.get(dev);
      this.seenDev = dev;
    }
    return this.seenOf;
  }

  private recallsNow(): number {
    const { observed } = this.data.learner;
    if (observed !== this.recallsObserved) {
      this.recalls = recallsToLearn(this.state);
      this.recallsObserved = observed;
    }
    return this.recalls;
  }

  /**
   * Starts the task of an introduction or an answer, or continues it: an event with the `dev` and
   * the `at` of the last task event continues that task (P9 plan, D9), so a word's events are one
   * task of the learner's clock. `clock` false: a row of a placement test, which takes a number and
   * stops the clock (P11 plan, D2).
   */
  private beginTask(dev: string, at: number, clock = true): void {
    const { learner, task } = this.data;
    if (task.dev === dev && task.at === at) {
      // An event of the clock at the moment of a test row: the clock runs again from there.
      if (clock && !task.clock) this.runClock(dev, at);
      return;
    }
    task.dev = dev;
    task.at = at;
    task.no = learner.tasks;
    task.word = false;
    learner.tasks += 1;
    if (this.data.stats !== null) noteDayTask(this.data.stats, this.dayOf(dev, at));
    if (clock) {
      this.runClock(dev, at);
      return;
    }
    task.clock = false;
    // From the first row of a test to its last the clock stands: the clock's moments move on by
    // the time between two rows, so that time is in no interval, gap or sitting.
    if (task.testRow !== null) {
      const stopped = Math.max(0, at - task.testRow);
      if (learner.lastTaskAt !== null) learner.lastTaskAt += stopped;
      if (learner.sittingStart !== null) learner.sittingStart += stopped;
    }
    task.testRow = at;
  }

  /** A task of `dev` that moves the learner's clock, at `at`. */
  private runClock(dev: string, at: number): void {
    const { learner, task, inWords } = this.data;
    // Most logs have no device in a word session: no lookup then.
    const words = inWords.size > 0 && inWords.has(dev);
    this.noteTask(at, words);
    learner.lastTaskAt = at;
    task.words = words;
    task.clock = true;
    task.testRow = null;
  }

  /**
   * The first `w` of a task goes to the recent words (D9), but not from a word session: they are the
   * words of the kana session, whose places for words the word session leaves as they are.
   */
  private noteWord(a: AnswerEvent): void {
    const { task } = this.data;
    if (a.w === null || task.word || task.words) return;
    task.word = true;
    pushKept(this.data.learner.words, a.w, WORDS_RECENT);
  }

  /**
   * Rule 3: the learner's clock moves on every task but a row of a placement test (P11 plan, D2).
   * `words`: a task of a word session, which moves only the gaps (P13 plan, D3).
   */
  private noteTask(at: number, words: boolean): void {
    const { learner, task, lists } = this.data;
    const { lastTaskAt, sittingStart } = learner;
    if (lastTaskAt === null) {
      learner.sittingStart = words ? null : at;
      return;
    }
    const gap = Math.max(0, at - lastTaskAt);
    if (gap > GAP_MIN_MS) {
      pushKept(learner.gaps, gap, GAPS_KEPT);
      if (sittingStart !== null) {
        pushKept(learner.sittings, lastTaskAt - sittingStart, SITTINGS_KEPT);
      }
      learner.sittingStart = words ? null : at;
    } else if (sittingStart === null) {
      // The first kana task after words alone starts the sitting.
      if (!words) learner.sittingStart = at;
    } else if (words || task.words) {
      // An interval with a word task at either end is cut out of the sitting.
      learner.sittingStart = sittingStart + gap;
    } else {
      lists.taskMs.push(gap);
    }
  }

  /**
   * Rule 4 for a kana that is new: never called for one in the map. `placed`: a right answer of the
   * placement test introduces it as learned, with the first memory of a good answer (P11 plan, D2).
   */
  private introduce(kana: KanaItem, dev: string, at: number, placed = false): KeptSlot {
    const item: LiveItem = {
      phase: placed ? 'learned' : 'learning',
      memory: firstMemory(placed ? 3 : 1),
      lastAt: at,
      lastDay: this.dayOf(dev, at),
      streak: placed ? GRADUATE : 0,
      lastTask: this.data.task.no,
      stepAt: at,
    };
    const { key } = kana;
    const slot: KeptSlot = { key, item, track: kana.track, log: null, run: null };
    this.slots.push(slot);
    this.slotByKey.set(key, slot);
    this.slotAt[kana.slot] = slot;
    this.data.items.set(key, item);
    const { stats } = this.data;
    if (stats !== null) {
      noteIntro(stats, key, this.data.task.no, placed ? stats.tested[kana.track] : null);
    }
    return slot;
  }

  /** An answer on a kana of the table, `kana` its entry; `dev` as `deviceOf` gives it. */
  private applyAnswer(a: AnswerEvent, kana: KanaItem, dev: string): void {
    const { data } = this;
    const { learner, lists } = data;
    const { task } = a;
    if (task === 'place') {
      this.applyPlace(a, kana, dev);
      return;
    }
    // ADR 115: the line is the pace before the answer; a correct answer without a hint moves it.
    let line = Number.POSITIVE_INFINITY;
    const timed = isTimed(task);
    if (timed) {
      this.lookUpPaces(task, dev);
      line = this.options.line?.(a) ?? lineOf(this.paceSlot.own, this.paceSlot.all);
    }
    // D7: what the answer did to its kana drives the streak, the outcomes and the statistics: its
    // verdict (`verdictOf`) is not `wrong`.
    const right = a.ok || !isAgain(a);
    const slot = this.slotAt[kana.slot] ?? this.introduce(kana, dev, a.at);
    // Rule 6: outcomes and `observed`, read from the phase before the answer. A review is a
    // recall; another task on a learned kana moves neither. A word's kana does not (ADR 127): words
    // meet a learned kana long before it is due, and their right answers would hide the misses of
    // the reviews from the pressure.
    if (slot.item.phase === 'learned') {
      if (task === 'recall') {
        learner.observed += ADAPT_RATE * ((right ? 1 : 0) - learner.observed);
        lists.review.push(right);
      }
    } else if (task !== 'script') {
      lists.learning.push(right);
    }

    const day = this.dayOf(dev, a.at);
    if (data.stats !== null) noteAnswer(data.stats, a, slot, kana.track, day, right);
    this.answerAt = a.at;
    this.answerDay = day;
    this.correctRecall = (task === 'recall' || task === 'word') && right;
    this.answerSlot = slot;
    eachKanaEffect(a, kana.key, line, this, kana);
    // A correct answer without a hint counts toward the pace; one of 0 ms was not timed (the builds
    // logged before P16 plan, D5).
    if (timed && a.ok && !a.hint && a.ms > 0) {
      const x = logMs(a.ms);
      const paces = this.paceSlot;
      notePace((paces.own ??= this.newPace(oneDevice(task, dev))), x);
      notePace((paces.all ??= this.newPace(allDevices(task))), x);
    }
  }

  /**
   * A `place` answer (P11 plan, D2): never timed, no outcome, no credit, and not in the kana's
   * recall statistics. A right one introduces a new kana as learned; a wrong one leaves it new. On
   * an introduced kana (another device introduced it meanwhile) it is good or again, and a right
   * one counts as a recall by the step rule (ADR 131).
   */
  private applyPlace(a: AnswerEvent, kana: KanaItem, dev: string): void {
    const { stats } = this.data;
    const right = a.ok || !isAgain(a);
    const day = this.dayOf(dev, a.at);
    const slot = this.slotAt[kana.slot];
    if (stats !== null) notePlace(stats, kana.track, kana.row);
    if (slot === undefined) {
      // A right one is the first typed answer of the kana it introduces (P16 plan, D16).
      const placed = right ? this.introduce(kana, dev, a.at, true) : null;
      if (stats !== null) noteAnswer(stats, a, placed, kana.track, day, right);
      if (!right && a.wrong !== null) this.confusion(kana.key, a.wrong, 1);
      return;
    }
    if (stats !== null) noteAnswer(stats, a, slot, kana.track, day, right);
    this.answerAt = a.at;
    this.answerDay = day;
    this.correctRecall = right;
    this.answerSlot = slot;
    eachKanaEffect(a, kana.key, Number.POSITIVE_INFINITY, this, kana);
  }

  private lookUpPaces(task: TimedTask, dev: string): void {
    if (dev !== this.paceDev) {
      this.paceByTask.clear();
      this.paceDev = dev;
    }
    let slot = this.paceByTask.get(task);
    if (slot === undefined) {
      const { pace } = this.data.learner;
      slot = { own: pace.get(oneDevice(task, dev)), all: pace.get(allDevices(task)) };
      this.paceByTask.set(task, slot);
    }
    this.paceSlot = slot;
  }

  private newPace(key: string): LivePace {
    const pace: LivePace = { level: 0, count: 0 };
    this.data.learner.pace.set(key, pace);
    return pace;
  }
}

export function createFold(options: FoldOptions): Fold {
  return new LiveFold(emptyData(options.stats), options);
}

function isList(events: Iterable<LogEvent>): events is readonly LogEvent[] {
  return Array.isArray(events);
}

/** Drops repeated `eventKey`s, sorts by `compareEvents` and applies. */
export function foldLog(events: Iterable<LogEvent>, options: FoldOptions): Fold {
  const list = isList(events) ? events : [...events];
  const fold = new LiveFold(emptyData(options.stats), options);
  // A log that is already in strict order (a stored log is) needs no sort, and each event sorts
  // after the one before it: the order is checked once per event, here.
  let ordered = true;
  let previous: LogEvent | null = null;
  for (const e of list) {
    if (previous !== null && compareEvents(previous, e) >= 0) {
      ordered = false;
      break;
    }
    previous = e;
  }
  if (ordered) {
    for (const e of list) fold.applyNext(e);
    return fold;
  }
  const unique = new Map<string, LogEvent>();
  for (const e of list) if (!unique.has(eventKey(e))) unique.set(eventKey(e), e);
  for (const e of [...unique.values()].sort(compareEvents)) fold.apply(e);
  return fold;
}

/**
 * A fold that starts from a state (a copy; the state is not changed): the forecast plays it
 * forward. It has no words, no statistics, no applied keys and no last event, so any event applies.
 * Not part of the package's index.
 */
export function foldFromState(state: ModelState, options: FoldOptions): Fold {
  const data: Data = {
    items: copyItems(state.items),
    ...learnerOf(state.learner),
    confusions: copyConfusions(state.confusions),
    rules: new Map(state.rules),
    words: new Map(),
    wordsBest: 0,
    task: noTask(),
    inWords: new Set(),
    seen: new Map(),
    stats: null,
    last: null,
    ignored: 0,
  };
  return new LiveFold(data, options);
}
