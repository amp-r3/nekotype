import type { LearnKanaKey, Rng, Track } from '@nekotype/shared/types';
import {
  DAY_MS,
  FORECAST_HISTORY,
  FORECAST_HISTORY_MIN,
  FORECAST_MAX_SESSIONS,
  FORECAST_MAX_SITTINGS,
  FORECAST_PLAYS,
  GAP_MIN_MS,
  OUTCOMES_MIN,
  PLAY_OK_MS,
  PLAY_WRONG_MS,
  SESSION_TASKS,
  SITTING_DEFAULT_MS,
  TASK_DEFAULT_MS,
  WORD_EVERY,
} from './constants';
import { foldFromState } from './fold';
import type { Fold, ModelState } from './fold';
import { retrievability } from './fsrs';
import { ITEMS, trackRows } from './items';
import type { RowId } from './items';
import { horizonMs } from './learner';
import { nextTask } from './planner';
import type { PlannedTask } from './planner';

/** The line of a play's answers: a play grades every correct answer good. */
const ALWAYS_GOOD = (): number => Number.POSITIVE_INFINITY;

export type Habits = {
  /** A sitting's usual length: the median of `sittings` plus the median of `taskMs`; SITTING_DEFAULT_MS while empty. */
  readonly sittingMs: number;
  /** `horizonMs(state)`: sittings start this far apart. */
  readonly gapMs: number;
  /** The median of `taskMs`, or TASK_DEFAULT_MS while it holds fewer than OUTCOMES_MIN. */
  readonly taskMs: number;
  /** Correct shares of `outcomes.learning` and `outcomes.review`; null while learning has fewer than OUTCOMES_MIN (then the model predicts). */
  readonly shares: { readonly learning: number; readonly review: number } | null;
};

/** `forecast`: a past `Forecast.raw`; `actual`: the sessions it took. */
export type SettledForecast = { readonly forecast: number; readonly actual: number };

/** "Not within 60 sessions": no number of sessions, so the correction leaves it as it is. */
const NOT_REACHED = FORECAST_MAX_SESSIONS + 1;

/** Sessions, 1 to FORECAST_MAX_SESSIONS, or FORECAST_MAX_SESSIONS + 1: "not within 60 sessions". */
export type Forecast = {
  readonly row: RowId;
  /** The median before the correction: what `SettledForecast.forecast` keeps. */
  readonly raw: number;
  readonly low: number;
  readonly median: number;
  readonly high: number;
};

export type Outline = {
  readonly reviews: number;
  readonly learning: number;
  readonly introductions: number;
  /** Word slots; 0 until the track has had a word. */
  readonly words: number;
  /** The rows of the kana it introduces, of either track, each once, in the order met (P16 plan, D15). */
  readonly rows: readonly RowId[];
};

/** The element at ⌊length / 2⌋ of the sorted list, as the horizon takes it. */
function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

function share(list: readonly boolean[]): number {
  return list.filter(Boolean).length / list.length;
}

export function habitsOf(state: ModelState): Habits {
  const { sittings, taskMs, outcomes } = state.learner;
  const task = taskMs.length < OUTCOMES_MIN ? TASK_DEFAULT_MS : (median(taskMs) ?? TASK_DEFAULT_MS);
  const sitting = median(sittings);
  const learning = outcomes.learning.length < OUTCOMES_MIN ? null : share(outcomes.learning);
  return {
    sittingMs:
      sitting === null ? SITTING_DEFAULT_MS : sitting + (median(taskMs) ?? TASK_DEFAULT_MS),
    gapMs: horizonMs(state),
    taskMs: task,
    shares:
      learning === null
        ? null
        : {
            learning,
            review: outcomes.review.length < OUTCOMES_MIN ? learning : share(outcomes.review),
          },
  };
}

/** The first row of the track with a kana not introduced; null when every kana is introduced. */
export function nextRow(state: ModelState, track: Track): RowId | null {
  for (const row of trackRows(track)) {
    if (row.keys.some((key) => !state.items.has(key))) return row.id;
  }
  return null;
}

/** One play: the state forward, one task at a time, with the answers a draw decides. */
type Play = {
  readonly fold: Fold;
  readonly track: Track;
  readonly rng: Rng;
  readonly habits: Habits;
  /** Device clock of the play, ms. */
  at: number;
  n: number;
};

/** What the outline asks of a play; the forecast asks nothing. */
type PlayOptions = {
  readonly onTask?: (task: PlannedTask) => void;
  /**
   * Called for a word slot after every `WORD_EVERY` planner tasks, as the session has them (D13).
   * A slot counts as a task and takes its time, but grades nothing: the play knows no words.
   */
  readonly onWord?: () => void;
};

/** Plays one session from `play.at`: up to SESSION_TASKS tasks; returns how many were made. */
function playSession(play: Play, options: PlayOptions = {}): number {
  const { fold, habits } = play;
  const { onTask, onWord } = options;
  let previous: LearnKanaKey | null = null;
  let sinceSlot = 0;
  let count = 0;
  while (count < SESSION_TASKS) {
    if (onWord !== undefined && sinceSlot >= WORD_EVERY) {
      onWord();
      sinceSlot = 0;
      count += 1;
      play.at += habits.taskMs;
      continue;
    }
    const task = nextTask(fold.state, {
      now: play.at,
      track: play.track,
      previous,
      rng: play.rng,
    });
    if (task === null) break;
    onTask?.(task);
    play.n += 1;
    if (task.kind === 'introduction') {
      fold.apply({ t: 'intro', at: play.at, dev: PLAY_DEV, n: play.n, k: task.key });
    } else {
      const ok = play.rng.next() < chanceOf(play, task);
      fold.apply({
        t: 'answer',
        at: play.at,
        dev: PLAY_DEV,
        n: play.n,
        task: task.kind,
        k: task.key,
        ok,
        ms: ok ? PLAY_OK_MS : PLAY_WRONG_MS,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
        w: null,
      });
    }
    previous = task.key;
    sinceSlot += 1;
    count += 1;
    play.at += habits.taskMs;
  }
  return count;
}

const PLAY_DEV = '~play';

/** The chance that a play answers correctly: the learner's share of its kind, else the model's. */
function chanceOf(
  play: Play,
  task: Exclude<PlannedTask, { readonly kind: 'introduction' }>,
): number {
  const { shares } = play.habits;
  if (shares !== null) {
    return task.kind === 'recall' && task.review ? shares.review : shares.learning;
  }
  const item = play.fold.state.items.get(task.key);
  if (item === undefined) return 1;
  const p = retrievability(item.memory.stability, Math.max(0, play.at - item.lastAt) / DAY_MS);
  return task.kind === 'recognition' ? p + (1 - p) / 4 : p;
}

function startPlay(
  state: ModelState,
  ctx: { readonly track: Track; readonly rng: Rng; readonly habits: Habits; readonly now: number },
): Play {
  // A play's answer has a fixed time: every correct one is good, as the learner's typical answer.
  const fold = foldFromState(state, { stats: false, line: ALWAYS_GOOD });
  // The zone of one device stands for the learner's; the plays differ by a day edge at most.
  const tz = Object.values(state.learner.tz)[0] ?? 0;
  const play: Play = {
    fold,
    track: ctx.track,
    rng: ctx.rng,
    habits: ctx.habits,
    at: ctx.now,
    n: 1,
  };
  fold.apply({ t: 'start', at: ctx.now, dev: PLAY_DEV, n: 1, tz });
  return play;
}

/** Where a forecast's plays begin: `at`, the moment, and `sitting`, the start of its sitting. */
export type PlayStart = { readonly at: number; readonly sitting: number };

/**
 * Where the forecast's plays begin, read from the log and not from the clock (P16 plan, D13), so
 * the forecast of one log changes only when `now` crosses a boundary. Within GAP_MIN_MS of the last
 * task the sitting goes on: one task after it. Later the next sitting comes one usual gap after the
 * last task or the latest answer on a kana, whichever is later (a placement test moves no clock),
 * moved on by the whole days that have passed since. With neither, `now`. Never before the latest
 * answer on a kana: a play that began before it would move that kana back in time.
 */
export function startOf(state: ModelState, habits: Habits, now: number): PlayStart {
  const { lastTaskAt, sittingStart } = state.learner;
  let latest: number | null = null;
  for (const item of state.items.values()) {
    if (latest === null || item.lastAt > latest) latest = item.lastAt;
  }
  if (lastTaskAt !== null && sittingStart !== null && now - lastTaskAt <= GAP_MIN_MS) {
    return {
      at: Math.max(lastTaskAt + habits.taskMs, latest ?? lastTaskAt),
      sitting: sittingStart,
    };
  }
  const last = lastTaskAt === null ? latest : Math.max(lastTaskAt, latest ?? lastTaskAt);
  if (last === null) return { at: now, sitting: now };
  const next = last + habits.gapMs;
  const at = now > next ? next + Math.floor((now - next) / DAY_MS) * DAY_MS : next;
  return { at, sitting: at };
}

/** Sessions until every kana of `keys` is introduced, or NOT_REACHED. */
function playRow(
  state: ModelState,
  keys: readonly LearnKanaKey[],
  ctx: {
    readonly from: PlayStart;
    readonly track: Track;
    readonly rng: Rng;
    readonly habits: Habits;
  },
): number {
  const { habits, from } = ctx;
  const play = startPlay(state, { ...ctx, now: from.at });
  const done = (): boolean => keys.every((key) => play.fold.state.items.has(key));
  let sessions = 0;
  for (let sitting = 0; sitting < FORECAST_MAX_SITTINGS; sitting += 1) {
    const start = from.sitting + sitting * habits.gapMs;
    const end = start + habits.sittingMs;
    play.at = Math.max(play.at, start);
    while (play.at < end) {
      if (playSession(play) === 0) break;
      sessions += 1;
      if (done()) return sessions;
      if (sessions >= FORECAST_MAX_SESSIONS) return NOT_REACHED;
    }
  }
  return NOT_REACHED;
}

export function forecastRow(
  state: ModelState,
  row: RowId,
  ctx: {
    readonly now: number;
    readonly track: Track;
    readonly rng: Rng;
    readonly habits: Habits;
    readonly history: readonly SettledForecast[];
  },
): Forecast {
  const keys = trackRows(row.startsWith('hiragana') ? 'hiragana' : 'katakana').find(
    (r) => r.id === row,
  )?.keys;
  if (keys === undefined) throw new Error(`no row ${row}`);
  const play = { ...ctx, from: startOf(state, ctx.habits, ctx.now) };
  const plays = Array.from({ length: FORECAST_PLAYS }, () => playRow(state, keys, play)).sort(
    (a, b) => a - b,
  );
  const at = (q: number): number => plays[Math.round(q * (FORECAST_PLAYS - 1))] ?? 0;
  const recent = ctx.history.slice(-FORECAST_HISTORY);
  const ratio =
    recent.length < FORECAST_HISTORY_MIN
      ? 1
      : (recent.map((s) => s.actual / s.forecast).sort((a, b) => a - b)[
          Math.floor(recent.length / 2)
        ] ?? 1);
  const corrected = (n: number): number =>
    n === NOT_REACHED ? n : Math.min(NOT_REACHED, Math.max(1, Math.round(n * ratio)));
  return {
    row,
    raw: at(0.5),
    low: corrected(at(0.1)),
    median: corrected(at(0.5)),
    high: corrected(at(0.9)),
  };
}

/** A word of the track's script, by its first character. */
const SCRIPT: Readonly<Record<Track, RegExp>> = {
  hiragana: /^[\u3041-\u3096]/,
  katakana: /^[\u30a1-\u30fa]/,
};

/**
 * The next session as the model would play it: how many reviews, learning tasks, introductions
 * and, once a recent word is of the track, words (Q6).
 */
export function outlineSession(
  state: ModelState,
  ctx: { readonly now: number; readonly track: Track; readonly rng: Rng },
): Outline {
  // The model predicts the answers: the habits' shares are left out.
  const habits: Habits = { ...habitsOf(state), shares: null };
  const play = startPlay(state, { ...ctx, habits });
  let reviews = 0;
  let learning = 0;
  let introductions = 0;
  let words = 0;
  const rows: RowId[] = [];
  const onWord = (): void => {
    words += 1;
  };
  const hasWords = state.learner.words.some((word) => SCRIPT[ctx.track].test(word));
  playSession(play, {
    onTask: (task) => {
      if (task.kind === 'introduction') {
        introductions += 1;
        const row = ITEMS.get(task.key)?.row;
        if (row !== undefined && !rows.includes(row)) rows.push(row);
      } else if (task.kind === 'recall' && task.review) reviews += 1;
      else learning += 1;
    },
    ...(hasWords ? { onWord } : {}),
  });
  return { reviews, learning, introductions, words, rows };
}
