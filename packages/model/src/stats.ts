import type { AnswerEvent, LearnKanaKey, RuleKey, TaskKind, Track } from '@nekotype/shared/types';
import { RECENT_RECALLS } from './constants';
import type { RowId } from './items';

/** `ok`: the verdict was not `wrong` (P9 plan, D7): a forgiven slip counts as right. */
export type RecallStat = { readonly ms: number; readonly ok: boolean };
export type KanaLog = {
  /** The last 10 answers of task `recall`, oldest first. */
  readonly recall: readonly RecallStat[];
  /** Answers of task `recognition`, all of them; no decay. */
  readonly recognitions: number;
  readonly recognitionErrors: number;
};
/** Answers of task `listening`, all of them; no decay. */
export type EarLog = { readonly answers: number; readonly errors: number };
export type DayLog = {
  /** Answers of any task on the day: a day with one is active (A41). */
  readonly answers: number;
  /** Answer times of task `recall` per track, in fold order. */
  readonly recall: Readonly<Record<Track, readonly number[]>>;
};
export type LogStats = {
  readonly kana: ReadonlyMap<LearnKanaKey, KanaLog>;
  /** Local day (the event's `dev` zone) → its log. No day is dropped. */
  readonly days: ReadonlyMap<number, DayLog>;
  /** Session starts and ends: the `learn` counters. */
  readonly started: number;
  readonly finished: number;
  /** Kana → `started` when the fold introduced it: the number of the session that introduced it. */
  readonly introducedIn: ReadonlyMap<LearnKanaKey, number>;
  /**
   * Kana → `tested` of its track when a `place` answer introduced it: the number of the test that
   * placed it (P11 plan, D2). A forecast shown with fewer tests is dropped from the history.
   */
  readonly placedIn: ReadonlyMap<LearnKanaKey, number>;
  /** The `test` events of each track: placement tests taken (P11 plan, D2). They are no session. */
  readonly tested: Readonly<Record<Track, number>>;
  /** The row of the last `place` answer of each track, in the fold's order; null before any. */
  readonly testedTo: Readonly<Record<Track, RowId | null>>;
  /**
   * Kana or rule → the number of the fold's task (`lastTask` of an item) at which it first entered
   * the state (P12 plan, D1). Kana of one task share a number: the rows of a placement test.
   */
  readonly introOrder: ReadonlyMap<LearnKanaKey | RuleKey, number>;
  /**
   * Introduced kana → its typed answers in a row whose verdict is not `wrong` (P16 plan, D16): an
   * answer of any task judged `wrong` sets it to 0, a right choice leaves it. Beside `KanaLog`, not
   * in it, so the digests of the fold keep their input.
   */
  readonly rightInARow: ReadonlyMap<LearnKanaKey, number>;
  /**
   * Local day → its tasks by the fold's count, introductions and rows of a placement test included:
   * the events of one task count once (P16 plan, D21). Beside `DayLog`, as `rightInARow`.
   */
  readonly dayTasks: ReadonlyMap<number, number>;
  /** Kana → its answers by ear (P10 plan, D5). Beside `KanaLog`, as `rightInARow`. */
  readonly byEar: ReadonlyMap<LearnKanaKey, EarLog>;
};

/** The tasks whose answer is typed: their right answers in a row end a weak kana's mix-ups. */
function isTyped(task: TaskKind): boolean {
  switch (task) {
    case 'recall':
    case 'word':
    case 'build':
    case 'fluency':
    case 'place':
      return true;
    case 'recognition':
    case 'contrast':
    case 'transfer':
    case 'listening':
    case 'pair':
    case 'mismatch':
    case 'script':
      return false;
  }
}

/** A `KanaLog` as the fold changes it. */
export type MutableKana = { recall: RecallStat[]; recognitions: number; recognitionErrors: number };

/** A kana's right typed answers in a row, as the fold changes it. */
type MutableRun = { n: number };

/**
 * A kana and its log, which the fold keeps beside the kana's item: an answer finds the log there,
 * without a lookup in `StatsData.kana`. `log` is null until the first one is looked up; `run`, its
 * count of `rightInARow`, likewise.
 */
export type KanaLogSlot = {
  readonly key: LearnKanaKey;
  log: MutableKana | null;
  run: MutableRun | null;
};
type MutableDay = { answers: number; recall: Record<Track, number[]> };

/**
 * What the fold keeps for `LogStats`. A `KanaLog` is changed in place: it is small, so a snapshot
 * or a clone copies it. A day is changed in place only while `owned`; a snapshot or a clone shares
 * every day and empties `owned`, and the next change of a shared day copies it first. That keeps
 * `snapshot()` at O(kana + days).
 */
export type StatsData = {
  readonly kana: Map<LearnKanaKey, MutableKana>;
  readonly days: Map<number, MutableDay>;
  readonly owned: Set<number>;
  /** The owned day of the last answer, or null: most answers fall on the day of the one before. */
  last: { readonly day: number; readonly entry: MutableDay } | null;
  started: number;
  finished: number;
  readonly introducedIn: Map<LearnKanaKey, number>;
  readonly placedIn: Map<LearnKanaKey, number>;
  readonly tested: Record<Track, number>;
  readonly testedTo: Record<Track, RowId | null>;
  readonly introOrder: Map<LearnKanaKey | RuleKey, number>;
  /** Changed in place, as a `KanaLog`: an answer writes no map. */
  readonly runs: Map<LearnKanaKey, MutableRun>;
  /** `rightInARow` as `liveStats` gives it, made on demand; null after any change of `runs`. */
  runCounts: Map<LearnKanaKey, number> | null;
  readonly dayTasks: Map<number, number>;
  /** An entry is replaced, never changed: a copy of the map shares it. */
  readonly byEar: Map<LearnKanaKey, EarLog>;
};

export function emptyStats(): StatsData {
  return {
    kana: new Map(),
    days: new Map(),
    owned: new Set(),
    last: null,
    started: 0,
    finished: 0,
    introducedIn: new Map(),
    placedIn: new Map(),
    tested: { hiragana: 0, katakana: 0 },
    testedTo: { hiragana: null, katakana: null },
    introOrder: new Map(),
    runs: new Map(),
    runCounts: null,
    dayTasks: new Map(),
    byEar: new Map(),
  };
}

function countsOf(runs: ReadonlyMap<LearnKanaKey, MutableRun>): Map<LearnKanaKey, number> {
  const counts = new Map<LearnKanaKey, number>();
  for (const [key, run] of runs) counts.set(key, run.n);
  return counts;
}

function copyKana(from: ReadonlyMap<LearnKanaKey, KanaLog>): Map<LearnKanaKey, MutableKana> {
  const copy = new Map<LearnKanaKey, MutableKana>();
  for (const [key, log] of from) {
    copy.set(key, {
      recall: [...log.recall],
      recognitions: log.recognitions,
      recognitionErrors: log.recognitionErrors,
    });
  }
  return copy;
}

/** Shares every day: the next change of one copies it first. */
function share(s: StatsData): void {
  s.owned.clear();
  s.last = null;
}

/** An independent copy; the days are shared until either side changes one. */
export function copyStats(s: StatsData): StatsData {
  share(s);
  return {
    kana: copyKana(s.kana),
    days: new Map(s.days),
    owned: new Set(),
    last: null,
    started: s.started,
    finished: s.finished,
    introducedIn: new Map(s.introducedIn),
    placedIn: new Map(s.placedIn),
    tested: { ...s.tested },
    testedTo: { ...s.testedTo },
    introOrder: new Map(s.introOrder),
    runs: new Map([...s.runs].map(([key, run]) => [key, { n: run.n }])),
    runCounts: null,
    dayTasks: new Map(s.dayTasks),
    byEar: new Map(s.byEar),
  };
}

function ownedDay(s: StatsData, day: number): MutableDay {
  if (s.last !== null && s.last.day === day) return s.last.entry;
  const have = s.days.get(day);
  if (have !== undefined && s.owned.has(day)) {
    s.last = { day, entry: have };
    return have;
  }
  const next: MutableDay =
    have === undefined
      ? { answers: 0, recall: { hiragana: [], katakana: [] } }
      : {
          answers: have.answers,
          recall: { hiragana: [...have.recall.hiragana], katakana: [...have.recall.katakana] },
        };
  s.days.set(day, next);
  s.owned.add(day);
  s.last = { day, entry: next };
  return next;
}

/**
 * An answer of the fold, on the local `day` of its device. `kana` is the kana asked and `track` its
 * track (from `ITEMS`); both are null for a rule and for a `pair`, which counts for the day alone. `ok`: its verdict is not `wrong`.
 */
export function noteAnswer(
  s: StatsData,
  a: AnswerEvent,
  kana: KanaLogSlot | null,
  track: Track | null,
  day: number,
  ok: boolean,
): void {
  const entry = ownedDay(s, day);
  entry.answers += 1;
  if (kana === null) return;
  if (!ok) {
    runOf(s, kana).n = 0;
    s.runCounts = null;
  } else if (isTyped(a.task)) {
    runOf(s, kana).n += 1;
    s.runCounts = null;
  }
  if (a.task === 'recall') {
    if (track !== null) entry.recall[track].push(a.ms);
    const log = kanaLog(s, kana);
    log.recall.push({ ms: a.ms, ok });
    // Cut to the last RECENT_RECALLS.
    if (log.recall.length > RECENT_RECALLS) log.recall.shift();
  } else if (a.task === 'recognition') {
    const log = kanaLog(s, kana);
    log.recognitions += 1;
    if (!a.ok) log.recognitionErrors += 1;
  } else if (a.task === 'listening') {
    const { answers, errors } = s.byEar.get(kana.key) ?? { answers: 0, errors: 0 };
    s.byEar.set(kana.key, { answers: answers + 1, errors: a.ok ? errors : errors + 1 });
  }
}

/** The count of `kana` in `s`, made on its first answer, and kept in `kana.run`. */
function runOf(s: StatsData, kana: KanaLogSlot): MutableRun {
  if (kana.run !== null) return kana.run;
  let run = s.runs.get(kana.key);
  if (run === undefined) {
    run = { n: 0 };
    s.runs.set(kana.key, run);
  }
  kana.run = run;
  return run;
}

/** The log of `kana` in `s`, made on its first answer, and kept in `kana.log`. */
function kanaLog(s: StatsData, kana: KanaLogSlot): MutableKana {
  if (kana.log !== null) return kana.log;
  let log = s.kana.get(kana.key);
  if (log === undefined) {
    log = { recall: [], recognitions: 0, recognitionErrors: 0 };
    s.kana.set(kana.key, log);
  }
  kana.log = log;
  return log;
}

/**
 * The fold introduces `key` (an `intro` event, an answer on a new kana or a right `place` answer) in
 * its task `task`: once per kana. `placedIn`: the number of the test whose `place` answer introduced
 * it, if one did.
 */
export function noteIntro(
  s: StatsData,
  key: LearnKanaKey,
  task: number,
  placedIn: number | null = null,
): void {
  if (s.introducedIn.has(key)) return;
  s.introducedIn.set(key, s.started);
  s.introOrder.set(key, task);
  if (placedIn !== null) s.placedIn.set(key, placedIn);
}

/** A rule enters the state (its `intro` or an answer, whichever comes first) in task `task`. */
export function noteRule(s: StatsData, key: RuleKey, task: number): void {
  if (!s.introOrder.has(key)) s.introOrder.set(key, task);
}

/** A task of the fold begins on the local `day` of its first event (P16 plan, D21). */
export function noteDayTask(s: StatsData, day: number): void {
  s.dayTasks.set(day, (s.dayTasks.get(day) ?? 0) + 1);
}

export function noteSession(s: StatsData, kind: 'start' | 'end'): void {
  if (kind === 'start') s.started += 1;
  else s.finished += 1;
}

/** A `test` event of `track` (P11 plan, D2). */
export function noteTest(s: StatsData, track: Track): void {
  s.tested[track] += 1;
}

/** A `place` answer on a kana of `track` in `row`: the row the test of the track reached. */
export function notePlace(s: StatsData, track: Track, row: RowId): void {
  s.testedTo[track] = row;
}

/** The live statistics: valid until the next change (a `KanaLog` changes in place). */
export function liveStats(s: StatsData): LogStats {
  return {
    kana: s.kana,
    days: s.days,
    get started() {
      return s.started;
    },
    get finished() {
      return s.finished;
    },
    introducedIn: s.introducedIn,
    placedIn: s.placedIn,
    tested: s.tested,
    testedTo: s.testedTo,
    introOrder: s.introOrder,
    get rightInARow() {
      return (s.runCounts ??= countsOf(s.runs));
    },
    dayTasks: s.dayTasks,
    byEar: s.byEar,
  };
}

/** Statistics that later changes do not touch. */
export function snapshotStats(s: StatsData): LogStats {
  share(s);
  return {
    kana: copyKana(s.kana),
    days: new Map(s.days),
    started: s.started,
    finished: s.finished,
    introducedIn: new Map(s.introducedIn),
    placedIn: new Map(s.placedIn),
    tested: { ...s.tested },
    testedTo: { ...s.testedTo },
    introOrder: new Map(s.introOrder),
    rightInARow: countsOf(s.runs),
    dayTasks: new Map(s.dayTasks),
    byEar: new Map(s.byEar),
  };
}
