import { batch, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { createSessionPlan } from '@nekotype/model/session';
import type { PlanFeature, SessionPlan, SessionTask, WordEntry } from '@nekotype/model/session';
import type { LearnView, LogStats, ModelState, Verdict } from '@nekotype/model';
import type {
  AudioProvider,
  Clock,
  LearnKanaKey,
  Rng,
  RuleKey,
  Scheduler,
  TimeoutHandle,
  Track,
} from '@nekotype/shared/types';
import type { KeyIntent } from '@/shared/lib';
import { requestSync } from '@/shared/lib';
import type { WordItem } from '@/entities/prompt';
import type { AnswerInput, RowId, ShownForecast } from '@/entities/learn';
import type { Strictness } from '../lib/prompt';
import { ANSWER_PAUSE_MS, SESSION_TASKS } from '../lib/constants';
import { promised } from '../lib/feedback';
import type { Feedback, TaskError } from '../lib/feedback';
import { summarize } from '../lib/summary';
import type { Mixup, SessionSummary } from '../lib/summary';
import { choiceTask } from './choice';
import { typedTask } from './typed';

// The core of a learning session (P9 plan, D21): the plan, the phases, the held answer, the
// deferred recording, the ticks, the round and its screen, the summary. How a task takes its answer
// is its mechanic's: `typed.ts` (one kana typed) and `choice.ts` (an option picked). The types
// between the two are below and in docs/architecture/pages.md; a mechanic imports only types from
// this file.

/** The part of the controller of a task that the session drives. */
export type TaskPort = {
  readonly setBuffer: (text: string) => void;
  readonly type: (count: number) => void;
  readonly reject: () => void;
  readonly finish: (result: 'correct' | 'miss') => void;
  readonly reset: () => void;
};

/** The row of a new kana as its introduction shows it. */
export type IntroductionRow = {
  readonly id: RowId;
  /** The kana of the row in table order. */
  readonly kana: readonly string[];
  /** Those of them the learner has already met. */
  readonly known: readonly string[];
};

/** A task of the round: the session line reads `round · n of size` (decision 162). */
export type RoundPlace = { readonly n: number; readonly size: number };

/**
 * What the screen shows of a task. `n` is the task's number in the session line; in the round it
 * stays the session's last, and `round` says where the round is.
 */
export type TaskView =
  | {
      readonly kind: 'introduction';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly kana: string;
      readonly romaji: string;
      readonly row: IntroductionRow;
    }
  | {
      readonly kind: 'recall';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly kana: string;
    }
  | {
      readonly kind: 'recognition';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly romaji: string;
      readonly options: readonly LearnKanaKey[];
    }
  | {
      /** A screen of its own before the round (decision 162): it waits for Enter or `start`. */
      readonly kind: 'break';
      readonly n: number;
      readonly round: RoundPlace;
      readonly of: 'round';
      /** The round's kana in their order (`plan.roundKana`). */
      readonly keys: readonly LearnKanaKey[];
    };

export type Choice = { readonly chosen: LearnKanaKey; readonly correct: boolean };

/** What the notice line says; the screen words it. */
export type Notice =
  | { readonly kind: 'none' }
  | { readonly kind: 'revealed'; readonly answer: string }
  | { readonly kind: 'restarted' };

/**
 * `task`: waiting for the answer; `answered`: the answer is in, its record and the pause run;
 * `waiting`: a held answer or the round's screen, until Enter, Space or a click.
 */
export type Phase = 'idle' | 'task' | 'answered' | 'waiting' | 'summary';

/** What the session needs of the learn store (`entities/learn`). */
export type SessionStore = {
  readonly view: ReadonlySignal<LearnView | null>;
  /** Changed in place by the next event: read it synchronously and keep nothing from it. */
  readonly liveModelState: () => ModelState | null;
  /** The fold's live statistics, valid until the next event. */
  readonly stats: () => LogStats | null;
  readonly startSession: () => void;
  readonly endSession: () => void;
  readonly introduce: (key: LearnKanaKey | RuleKey) => void;
  /** The verdict of the answer, computed before it is applied; null when the store is not ready. */
  readonly recordAnswer: (input: AnswerInput) => Verdict | null;
};

// ---- Between the core and a mechanic ------------------------------------------------------------

/** A task on screen as its mechanic runs it; the core hands it the keys once it is attached. */
export interface TaskRun {
  /** The task is on screen: its time runs from now, and keys are taken. */
  attach(port: TaskPort): void;
  /** A letter typed (a typed task; a choice ignores it). */
  type(char: string): void;
  /** Esc or "show the romaji": the romaji the notice shows, or null when there is none. */
  reveal(): string | null;
  /** The option at `index` (a choice; a typed task ignores it). */
  choose(index: number): void;
  /** The tab was hidden: the task starts over; false when it cannot (a choice). */
  restart(): boolean;
}

/** What a recorded answer did, as its mechanic tells the core. */
export type Judged = {
  /** The kana its verdicts judged `wrong`, in the order they were answered: `plan.record`. */
  readonly wrong: readonly LearnKanaKey[];
  /** The task's tick turns `miss`. */
  readonly miss: boolean;
  /** It waits for Enter, Space or a click; otherwise it is held `ANSWER_PAUSE_MS`. */
  readonly held: boolean;
  /** What the held error shows; the core adds the promise. */
  readonly error: TaskError | null;
  /** A choice's marks, drawn in the answer's one render. */
  readonly choice: Choice | null;
  /** A wrong choice, for the summary. */
  readonly mixup: Mixup | null;
};

/** An answer the mechanic is done with. */
export type Answered = {
  /** The kana the sound plays. */
  readonly key: LearnKanaKey;
  /**
   * Writes the task's events: the core calls it in its deferred callback (D21), never in a key
   * handler, even when the learner has left the session.
   */
  readonly record: (store: SessionStore) => Judged;
};

/** What the core gives a mechanic to build the task the plan gave. */
export type TaskContext = {
  readonly n: number;
  readonly round: RoundPlace | null;
  readonly clock: Clock;
  readonly rng: Rng;
  /** The strictness when the task is shown. */
  readonly strictness: Strictness;
  /** The learn view when the task is shown: rows and options are read from it. */
  readonly view: LearnView | null;
  /** The answer is complete; called once, in a key handler. */
  readonly answered: (answer: Answered) => void;
};

/** A task a mechanic built: what the screen shows and how it takes its answer. */
export type BuiltTask = { readonly view: TaskView; readonly run: TaskRun };

// --------------------------------------------------------------------------------------------------

export type LearnSessionDeps = {
  /** `settings.learn.track`: where the plan takes new kana and words from. */
  readonly track: Track;
  /** The words of that track read by `wordEntry` (D20); empty when its chunk did not load. */
  readonly words: readonly WordEntry[];
  /** The items of those words by text: a word's meaning and the id of a report. */
  readonly items: ReadonlyMap<string, WordItem>;
  /** The kinds the screen draws (`SESSION_FEATURES`). */
  readonly features: ReadonlySet<PlanFeature>;
  readonly store: SessionStore;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly rng: Rng;
  readonly audio: AudioProvider;
  /** Read at each task, so a change of the setting applies to the next one. */
  readonly strictness: () => Strictness;
  readonly tasks?: number;
  /**
   * The forecast shown for the session's track when it starts, or null when none was ready: the
   * summary compares it with the one after the session (P8 plan, D9). Read once, in `start()`.
   */
  readonly forecastBefore?: () => ShownForecast | null;
};

export interface LearnSession {
  readonly task: ReadonlySignal<TaskView | null>;
  /** The answer to a choice; changes once, on the answer. */
  readonly choice: ReadonlySignal<Choice | null>;
  /** What a task answered wrong shows while it is held (D23); null otherwise. */
  readonly feedback: ReadonlySignal<Feedback | null>;
  readonly notice: ReadonlySignal<Notice>;
  readonly phase: ReadonlySignal<Phase>;
  readonly summary: ReadonlySignal<SessionSummary | null>;
  /**
   * The 0-based numbers of the session's tasks with a `wrong` verdict: their ticks are `miss`
   * (design 149). It grows when the answer is recorded, never in a key handler.
   */
  readonly misses: ReadonlySignal<readonly number[]>;
  /** The same for the round's tasks, numbered within the round. */
  readonly roundMisses: ReadonlySignal<readonly number[]>;
  /** The track the session plans from. */
  readonly track: Track;
  /** The forecast of the session's track when it started; null when none was ready. */
  readonly forecastBefore: ShownForecast | null;
  readonly total: number;
  /** Shows the first task. */
  start: () => void;
  /** The task is on screen: its answer time runs from now, and keys are taken. */
  attach: (port: TaskPort) => void;
  handleIntent: (intent: KeyIntent) => void;
  /** A typed task: shows the romaji (Esc, or the button on a touch screen); counts as an error. */
  reveal: () => void;
  /** A choice: the option at `index`. */
  choose: (index: number) => void;
  /** A held answer or the round's screen: on to the next task. */
  advance: () => void;
  /** The tab was hidden during a task: it starts over. */
  restart: () => void;
  /** Stops without a summary or an end; every answer is already recorded or will be. */
  leave: () => void;
}

/**
 * A learning session (docs/spec/learning.md, "Learning session"): the tasks of the session plan
 * of the model, each planned when it is shown, then the round. It holds no DOM: the screen hands it
 * a `TaskPort` once a task is on display and calls `handleIntent`, `choose` and `advance`. The
 * signals change once per task (`task`) and once per answer that the screen shows (`choice`,
 * `feedback`, the ticks), in one batch; a keystroke changes none of them.
 */
export function createLearnSession(deps: LearnSessionDeps): LearnSession {
  const { track, store, clock, scheduler, rng, audio } = deps;
  const total = deps.tasks ?? SESSION_TASKS;

  const task = signal<TaskView | null>(null);
  const choice = signal<Choice | null>(null);
  const feedback = signal<Feedback | null>(null);
  const notice = signal<Notice>({ kind: 'none' });
  const phase = signal<Phase>('idle');
  const summary = signal<SessionSummary | null>(null);
  const misses = signal<readonly number[]>([]);
  const roundMisses = signal<readonly number[]>([]);
  let forecastBefore: ShownForecast | null = null;

  let plan: SessionPlan | null = null;
  let run: TaskRun | null = null;
  let attached = false;
  /** The round's first task, behind the round's screen. */
  let pending: SessionTask | null = null;
  let before: LearnView | null = store.view.value;
  let timer: TimeoutHandle | null = null;
  const mixups: Mixup[] = [];
  /** The kana with a `wrong` verdict, in the order of their first error: the plan's wrong list. */
  const errors: LearnKanaKey[] = [];

  const clearTimer = (): void => {
    if (timer !== null) scheduler.clearTimeout(timer);
    timer = null;
  };

  const finish = (): void => {
    clearTimer();
    run = null;
    // After the round (D21): a session left before it has no end.
    store.endSession();
    requestSync();
    const after = store.view.value;
    // Copies: a new `start()` empties the session's lists.
    const listed = { mixups: [...mixups], errors: [...errors] };
    if (before !== null && after !== null) {
      summary.value = summarize({ before, after, ...listed });
    } else {
      summary.value = {
        introduced: [],
        learned: [],
        faster: [],
        slower: [],
        ...listed,
        states: new Map(),
      };
    }
    phase.value = 'summary';
  };

  const show = (view: TaskView, next: TaskRun | null, waiting: boolean): void => {
    run = next;
    attached = false;
    batch(() => {
      task.value = view;
      choice.value = null;
      feedback.value = null;
      notice.value = { kind: 'none' };
      phase.value = waiting ? 'waiting' : 'task';
    });
  };

  // The mechanic's deferred part, then what the screen shows of it, in one batch: one render.
  const settle = (answered: Answered, from: TaskRun, view: TaskView): void => {
    const judged = answered.record(store);
    // The learner left, or the session went on: the answer is recorded, nothing is shown.
    if (run !== from || phase.value !== 'answered' || plan === null) return;
    plan.record(judged.wrong);
    for (const key of judged.wrong) if (!errors.includes(key)) errors.push(key);
    if (judged.mixup !== null) {
      const { key, chosen } = judged.mixup;
      if (!mixups.some((m) => m.key === key && m.chosen === chosen)) mixups.push(judged.mixup);
    }
    const round = view.round;
    batch(() => {
      if (judged.miss) {
        if (round === null) misses.value = [...misses.value, view.n - 1];
        else roundMisses.value = [...roundMisses.value, round.n - 1];
      }
      if (judged.choice !== null) choice.value = judged.choice;
      if (judged.error !== null) {
        feedback.value = {
          ...judged.error,
          promise: promised(judged.wrong, errors, round !== null),
        };
      }
      if (judged.held) phase.value = 'waiting';
    });
    if (!judged.held) timer = scheduler.setTimeout(showNext, ANSWER_PAUSE_MS);
  };

  const context = (n: number, round: RoundPlace | null): TaskContext => ({
    n,
    round,
    clock,
    rng,
    strictness: deps.strictness(),
    view: store.view.value,
    answered: (answered) => {
      const from = run;
      const view = task.value;
      if (from === null || view === null || phase.value !== 'task') return;
      phase.value = 'answered';
      audio.play(answered.key);
      // The record is deferred: a key handler does no fold, grade or IndexedDB call (D21). The
      // pause starts once the verdict is known.
      scheduler.setTimeout(() => {
        settle(answered, from, view);
      }, 0);
    },
  });

  const present = (next: SessionTask): void => {
    if (plan === null) return;
    const round =
      next.kind === 'recall' && next.round
        ? { n: plan.roundCount, size: plan.roundSize ?? 0 }
        : null;
    const ctx = context(plan.count, round);
    const built = typedTask(next, ctx) ?? choiceTask(next, ctx);
    // A kind this screen does not draw is never planned (`SESSION_FEATURES`); were it given, the
    // session goes on to the next task.
    if (built === null) {
      showNext();
      return;
    }
    show(built.view, built.run, false);
  };

  // The plan runs here, when a task is shown, never in a key handler (D21).
  function showNext(): void {
    clearTimer();
    const state = store.liveModelState();
    const next =
      plan === null || state === null
        ? null
        : plan.next({ state, stats: store.stats() }, clock.now());
    if (next === null || plan === null) {
      finish();
      return;
    }
    if (next.kind === 'recall' && next.round && plan.roundCount === 1) {
      // The round opens with a screen of its own that lists its kana (decision 162).
      pending = next;
      const size = plan.roundSize ?? 0;
      show(
        {
          kind: 'break',
          n: plan.count,
          round: { n: 0, size },
          of: 'round',
          keys: plan.roundKana ?? [],
        },
        null,
        true,
      );
      return;
    }
    present(next);
  }

  const reveal = (): void => {
    if (run === null || !attached || phase.value !== 'task') return;
    const answer = run.reveal();
    if (answer !== null) notice.value = { kind: 'revealed', answer };
  };

  return {
    task,
    choice,
    feedback,
    notice,
    phase,
    summary,
    misses,
    roundMisses,
    track,
    get forecastBefore() {
      return forecastBefore;
    },
    total,

    start() {
      before = store.view.value;
      // Read before `startSession`, which drops the insights request (D8).
      forecastBefore = deps.forecastBefore?.() ?? null;
      plan = createSessionPlan({
        track,
        words: deps.words,
        rng,
        features: deps.features,
        tasks: total,
      });
      pending = null;
      errors.length = 0;
      mixups.length = 0;
      misses.value = [];
      roundMisses.value = [];
      store.startSession();
      showNext();
    },

    attach(port) {
      if (run === null || phase.value !== 'task') return;
      attached = true;
      run.attach(port);
    },

    handleIntent(intent) {
      if (run === null || !attached || phase.value !== 'task') return;
      if (intent.kind === 'reveal') reveal();
      else if (intent.kind === 'char') run.type(intent.char);
    },

    reveal,

    choose(index) {
      if (run === null || !attached || phase.value !== 'task') return;
      run.choose(index);
    },

    advance() {
      if (phase.value !== 'waiting') return;
      const next = pending;
      pending = null;
      if (next === null) showNext();
      else present(next);
    },

    restart() {
      if (run === null || !attached || phase.value !== 'task') return;
      if (run.restart()) notice.value = { kind: 'restarted' };
    },

    leave() {
      // The summary is kept: leaving after the end must not wipe it.
      if (phase.value === 'summary') return;
      clearTimer();
      run = null;
      attached = false;
      pending = null;
      phase.value = 'idle';
    },
  };
}
