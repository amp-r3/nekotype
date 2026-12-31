import { computed, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { decodePage, encodePage } from '@nekotype/shared/runtime';
import type {
  Clock,
  EventDraft,
  LearnKanaKey,
  LogEvent,
  MeaningEvent,
  RuleKey,
  Scheduler,
  SessionFacts,
  TaskKind,
  TimeoutHandle,
  Track,
  WordKey,
} from '@nekotype/shared/types';
import type * as ModelModule from '@nekotype/model';
import type * as InsightsModule from './insights';
import type { Db, TypedChannel } from '@/shared/lib';
import {
  META_STORE,
  defaultClock,
  defaultScheduler,
  getDatabase,
  matchesMedia,
  reportWriteFailure,
  typedChannel,
  uuidv7,
} from '@/shared/lib';
import { locale } from '@/shared/i18n';
import {
  ANSWER_TIME_CAP_MS,
  K_WINDOW,
  answerK,
  intervalsOf,
  tokenIntervals,
  recallAnswerTime,
} from '../lib/answer-time';
import type { Keystroke } from '../lib/answer-time';
import { appendEvents, clearLog, isLearnMessage, isLogMeta, loadLogMeta, readLog } from './log';
import type { LearnMessage, LogMeta } from './log';

// The learn store of P7 (P7 plan, D17): the log in memory, its fold, the screen data and the
// writes. `/` and the session use it since PR 9; PR 11 retires the old store.

type Model = typeof ModelModule;
type Fold = ModelModule.Fold;
type LearnView = ModelModule.LearnView;
type ModelState = ModelModule.ModelState;
type LogStats = ModelModule.LogStats;
type Verdict = ModelModule.Verdict;
export type StartSnapshot = ReturnType<Fold['snapshot']>;

const INTERVALS_KEY = 'keyIntervals';

export type LearnStatus = 'loading' | 'ready' | 'error';

export type AnswerInput = {
  readonly task: TaskKind;
  readonly key: LearnKanaKey;
  readonly ok: boolean;
  /** Recall: the keys of the answer; the time is `recallAnswerTime` with K (A37), capped at 10,000. */
  readonly keystrokes?: readonly Keystroke[];
  /** Other tasks: showing the task → the answer, ms. */
  readonly ms?: number;
  readonly hint: boolean;
  readonly wrong: LearnKanaKey | null;
  readonly alt: LearnKanaKey | null;
  /** Keys rejected on it, 0–9. */
  readonly misses: number;
};

/** One token of a word or a run (P9 plan, D21): a kana, or the rule of a っ or a ー. */
export type TokenAnswer = {
  readonly key: LearnKanaKey | RuleKey;
  readonly ok: boolean;
  readonly hint: boolean;
  readonly wrong: LearnKanaKey | null;
  readonly misses: number;
  /** Its keys, `t` from the end of the token before it (the first: from the task shown); none for a rule. */
  readonly keystrokes: readonly Keystroke[];
};

export type TokensInput = {
  readonly task: 'word' | 'fluency' | 'place';
  /** The word's reading; null for a run and a row of the placement test. */
  readonly w: string | null;
  readonly answers: readonly TokenAnswer[];
  /**
   * The first recorded row of a placement test (P11 plan, D5): its `test` event, of this track, is
   * written before the answers, at their `at`. The keystrokes of a test row never go into K.
   */
  readonly test?: Track;
};

/** An answer about the meaning of a word (P13 plan, D10); `ms` is rounded and capped here. */
export type MeaningInput = Pick<MeaningEvent, 'q' | 'a' | 'ms' | 'wrong'> & {
  readonly key: WordKey;
};

export type LearnStoreDeps = {
  /** The database; asked for when needed, so a reset works before the store is loaded. */
  readonly db: () => Promise<Db>;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  /** The model chunk. */
  readonly loadModel: () => Promise<Model>;
  /**
   * The insights chunk (`insights.ts`, P8 D8): loaded with the model so that it is there when the
   * home asks. A failure is not an error of the store: the insights stay pending.
   */
  readonly loadInsights?: () => Promise<typeof InsightsModule>;
  /** A new UUID for the log device id. */
  readonly newId: () => string;
  /** The device's UTC offset in minutes east of UTC, for the `start` and `test` events. */
  readonly tz: () => number;
  /** What a session is learned with (ADR 143), read when it starts; of a test, with its first row. */
  readonly facts: () => SessionFacts;
  /** The other tabs of the device. */
  readonly channel?: TypedChannel<LearnMessage>;
  /** A write failed (quota, a closed connection). */
  readonly onWriteFailed?: () => void;
};

export interface LearnStore {
  /** Screen data; null until ready. */
  readonly view: ReadonlySignal<LearnView | null>;
  /**
   * The live fold state for the planner, read at each task; null until ready. The next event
   * changes it in place, its items included, without a new reference: read it synchronously and
   * keep no reference to it or to anything in it. Signals and memos take `view` or a snapshot.
   */
  liveModelState: () => ModelState | null;
  /** The fold's live statistics, valid until the next event; null until ready. */
  stats: () => LogStats | null;
  /** Grows by one at every publish of `view` (P8 D8). */
  readonly version: ReadonlySignal<number>;
  /** The state just before the last `start` of the log; null without one (P8 D3). */
  startSnapshot: () => StartSnapshot | null;
  /** The model module; null until ready. */
  loadedModel: () => Model | null;
  /** The insights module; null until ready, and after a failed load. */
  loadedInsights: () => typeof InsightsModule | null;
  /**
   * Called when this tab starts a session, of kana or of words: the insights stop. Returns the way to
   * unsubscribe.
   */
  onSessionStart: (listener: () => void) => () => void;
  /** Called when the log was emptied (reset, sign-out, another account): what is derived goes. */
  onReset: (listener: () => void) => () => void;
  /**
   * `loading` until the log and the model chunk are both read; `error` when either fails. After an
   * error nothing is written, so the stored log is never replaced by an empty one.
   */
  readonly status: ReadonlySignal<LearnStatus>;
  readonly ready: ReadonlySignal<boolean>;
  /** Loads once; later calls return the same promise. Never rejects. */
  init: () => Promise<void>;
  /** Loads again after an error. Never rejects. */
  retry: () => Promise<void>;
  startSession: () => void;
  /** Marks a word session (P13 plan, D10): its `words` event is written with its first event. */
  startWords: () => void;
  /** Writes the `end` of a session that has its `start`; a word session has no end event. */
  endSession: () => void;
  /**
   * A kana, a rule of P9 once its example is typed, or a word once its meaning is shown. `mnemonic`:
   * of a kana, whether its introduction had one (ADR 143).
   */
  introduce: (key: LearnKanaKey | RuleKey | WordKey, mnemonic?: boolean) => void;
  /** The verdict the answer gets, computed before it is applied (P9 plan, D7); null until ready. */
  recordAnswer: (input: AnswerInput) => Verdict | null;
  /**
   * The events of one word, run or test row at one `at`, in reading order; the verdicts of its kana
   * in that order, a rule's left out (P9 plan, D21). Null until ready.
   */
  recordTokens: (input: TokensInput) => readonly Verdict[] | null;
  /** An answer about the meaning of a word; its reading is recorded before it by `recordTokens`. */
  recordMeaning: (input: MeaningInput) => void;
  /** "Reset progress" (guests): clears the log. False when the stored log could not be cleared. */
  reset: () => Promise<boolean>;
  /** Reads the log again and folds it: the sync engine calls it after a pull. */
  reload: () => Promise<void>;
  /** Writes what is pending now, or waits for the write in progress. Never rejects. */
  flush: () => Promise<void>;
}

type Stored = {
  readonly meta: LogMeta;
  readonly events: readonly LogEvent[];
  readonly intervals: readonly number[] | null;
};

function isIntervals(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'number' && Number.isFinite(v));
}

function sameIdentity(a: LogEvent, b: LogEvent): boolean {
  return a.dev === b.dev && a.n === b.n && a.at === b.at;
}

/** Grades follow the learner's pace, which the fold works out from the log (ADR 115). */
const FOLD_OPTIONS: { readonly stats: true } = { stats: true };

export function createLearnStore(deps: LearnStoreDeps): LearnStore {
  const view = signal<LearnView | null>(null);
  const status = signal<LearnStatus>('loading');
  const ready = computed(() => status.value === 'ready');

  const version = signal(0);
  const startListeners = new Set<() => void>();
  const resetListeners = new Set<() => void>();
  let model: Model | null = null;
  let insightsModule: typeof InsightsModule | null = null;
  let startSnap: StartSnapshot | null = null;
  let fold: Fold | null = null;
  /** The events of the log in order, repeats dropped: what the fold was built from. */
  let log: LogEvent[] = [];
  let meta: LogMeta | null = null;
  let intervals: number[] = [];
  let intervalsDirty = false;
  /** Events applied but not stored yet, with the identity this tab gave them. */
  let drafts: EventDraft[] = [];
  let provisional: LogEvent[] = [];
  let pending: TimeoutHandle | null = null;
  let writing: Promise<void> = Promise.resolve();
  let loading: Promise<void> | null = null;
  /**
   * The session of this tab (P16 plan, D2): `start` or `words` once `startSession` or `startWords` is
   * called and until that event is written with the session's first one; `started` from the `start`
   * until `endSession`. A session left before its first event writes nothing, and a word session is
   * `none` once its `words` is written, because it has no end event (P13 plan, D10).
   */
  let session: 'none' | 'start' | 'words' | 'started' = 'none';
  /** The facts of the marked session, read when it was marked. */
  let facts: SessionFacts | null = null;

  const publish = (): void => {
    if (model === null || fold === null) return;
    const snapshot = fold.snapshot();
    if (snapshot.stats === null) return;
    view.value = model.describe(snapshot.state, snapshot.stats);
    version.value = version.peek() + 1;
  };

  const isOrdered = (events: readonly LogEvent[], loaded: Model): boolean => {
    for (let i = 1; i < events.length; i += 1) {
      const a = events[i - 1];
      const b = events[i];
      if (a !== undefined && b !== undefined && loaded.compareEvents(a, b) >= 0) return false;
    }
    return true;
  };

  /**
   * Folds the whole log. The fold is split at the last `start` (P8 D3): the prefix is folded and
   * copied, then the rest applies to the same fold, so the cost is that of the plain fold.
   */
  const foldWhole = (loaded: Model): Fold => {
    let last = -1;
    for (let i = log.length - 1; i >= 0; i -= 1) {
      if (log[i]?.t === 'start') {
        last = i;
        break;
      }
    }
    if (last < 0) {
      startSnap = null;
      return loaded.foldLog(log, FOLD_OPTIONS);
    }
    const folded = loaded.foldLog(log.slice(0, last), FOLD_OPTIONS);
    startSnap = folded.snapshot();
    for (const event of log.slice(last)) folded.apply(event);
    return folded;
  };

  const refold = (): void => {
    if (model === null) return;
    fold = foldWhole(model);
    publish();
  };

  /** Puts the event where the order wants it and folds the whole log again. */
  const insert = (event: LogEvent, loaded: Model): void => {
    let lo = 0;
    let hi = log.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const at = log[mid];
      if (at !== undefined && loaded.compareEvents(at, event) < 0) lo = mid + 1;
      else hi = mid;
    }
    const next = log[lo];
    if (next !== undefined && loaded.compareEvents(next, event) === 0) return;
    log = [...log.slice(0, lo), event, ...log.slice(lo)];
    refold();
  };

  /** Applies one event to the fold; false when the log was folded again. */
  const place = (event: LogEvent): void => {
    if (model === null || fold === null) return;
    const beforeStart = event.t === 'start' ? fold.snapshot() : null;
    const result = fold.apply(event);
    if (result === 'applied') {
      log.push(event);
      if (beforeStart !== null) startSnap = beforeStart;
    } else if (result === 'out-of-order') insert(event, model);
  };

  const ensureMeta = (): LogMeta => {
    meta ??= { dev: deps.newId(), next: 1, lastAt: 0 };
    return meta;
  };

  // An action never touches IndexedDB: it gives the event its provisional identity, applies it to
  // the fold and queues the write (D17).
  /** Applies one event; the verdict of an answer, or `none`. */
  const add = (fields: EventDraft): Verdict | 'none' => {
    if (model === null || fold === null) return 'none';
    const current = ensureMeta();
    // The clock has a fraction; an event time is an integer (D2).
    const at = Math.max(Math.round(fields.at), current.lastAt);
    const event: LogEvent = { ...fields, at, dev: current.dev, n: current.next };
    meta = { dev: current.dev, next: current.next + 1, lastAt: at };
    const verdict = event.t === 'answer' ? model.verdictOf(event) : 'none';
    drafts.push(fields);
    provisional.push(event);
    place(event);
    return verdict;
  };

  const emit = (fields: EventDraft): Verdict | null => {
    if (status.value !== 'ready') return null;
    const verdict = add(fields);
    publish();
    schedule();
    return verdict === 'none' ? null : verdict;
  };

  /** Writes the `start` or the `words` of a marked session right before its first event, at its `at`. */
  const openSession = (at: number): void => {
    if ((session !== 'start' && session !== 'words') || status.value !== 'ready') return;
    const mark = session;
    session = mark === 'start' ? 'started' : 'none';
    add({ t: mark, at, tz: deps.tz(), facts: facts ?? deps.facts() });
  };

  const markSession = (mark: 'start' | 'words'): void => {
    // Nothing computes during a session (P8 rule 3d): the insights drop their pending steps.
    for (const listener of startListeners) listener();
    // The event waits for the session's first one (P16 plan, D2): a session entered and left
    // without one is no session, and "since the last session" stays as it was.
    session = mark;
    // Read at the press that starts it, not in the key handler that writes the event.
    facts = deps.facts();
  };

  /** A typed answer's time (A37) with the device's K, before the answer's own intervals join it. */
  const typedMs = (keystrokes: readonly Keystroke[], k: number): number =>
    Math.round(recallAnswerTime(keystrokes, k));

  const noteIntervals = (noted: readonly number[]): void => {
    intervals = [...intervals, ...noted].slice(-K_WINDOW);
    intervalsDirty = true;
  };

  const readStored = async (): Promise<Stored> => {
    const db = await deps.db();
    const [stored, events, saved] = await Promise.all([
      loadLogMeta(db, deps.newId),
      readLog(db),
      db.get(META_STORE, INTERVALS_KEY),
    ]);
    return { meta: stored, events, intervals: isIntervals(saved) ? saved : null };
  };

  const adopt = (loaded: Model, stored: Stored): void => {
    model = loaded;
    log = isOrdered(stored.events, loaded)
      ? [...stored.events]
      : [...stored.events].sort(loaded.compareEvents);
    meta = stored.meta;
    if (!intervalsDirty && stored.intervals !== null) intervals = stored.intervals.slice(-K_WINDOW);
    refold();
  };

  type Outcome = 'ok' | 'stale' | 'failed';

  /** Stores the pending drafts; 'stale' when what was stored differs from what was applied. */
  const writeBatch = async (): Promise<Outcome> => {
    if (drafts.length === 0 && !intervalsDirty) return 'ok';
    const taken = drafts;
    const applied = provisional;
    const keep = intervals;
    const keepDirty = intervalsDirty;
    drafts = [];
    provisional = [];
    intervalsDirty = false;
    try {
      const db = await deps.db();
      const stored = await appendEvents(db, taken, deps.newId);
      if (keepDirty) await db.put(META_STORE, INTERVALS_KEY, keep);
      if (stored.length > 0) deps.channel?.post({ kind: 'append', page: encodePage(stored) });
      return stored.length === applied.length &&
        stored.every((e, i) => {
          const was = applied[i];
          return was !== undefined && sameIdentity(e, was);
        })
        ? 'ok'
        : 'stale';
    } catch {
      // The write failed (quota, a closed connection): the events wait for the next write.
      drafts = [...taken, ...drafts];
      provisional = [...applied, ...provisional];
      if (keepDirty) intervalsDirty = true;
      deps.onWriteFailed?.();
      return 'failed';
    }
  };

  /** Writes everything pending, then reads the log and folds it again. In the chain of writes. */
  const rebuild = async (): Promise<void> => {
    if (model === null) return;
    while (drafts.length > 0 || intervalsDirty) {
      if ((await writeBatch()) === 'failed') return;
    }
    adopt(model, await readStored());
  };

  const write = (): Promise<void> => {
    pending = null;
    // After a failed read the log in memory is not the stored one: writing would mix them.
    if (status.value === 'error') {
      deps.onWriteFailed?.();
      return writing;
    }
    writing = writing.then(async () => {
      if ((await writeBatch()) === 'stale') await rebuild();
    });
    return writing;
  };

  const schedule = (): void => {
    if (pending !== null) return;
    pending = deps.scheduler.setTimeout(() => {
      void write();
    }, 0);
  };

  const reload = (): Promise<void> => {
    writing = writing
      .then(async () => {
        // A pull that lands while the log and the model chunk load is read by that load, or by
        // this reload once it ends; it is never dropped.
        if (loading !== null) await loading;
        if (status.value !== 'ready') return;
        await rebuild();
      })
      .catch(() => {});
    return writing;
  };

  const emptyLog = (): void => {
    drafts = [];
    provisional = [];
    intervalsDirty = false;
    log = [];
    meta = null;
    startSnap = null;
    if (model !== null) {
      fold = model.createFold(FOLD_OPTIONS);
      publish();
    }
    for (const listener of resetListeners) listener();
  };

  deps.channel?.listen((message) => {
    if (message.kind === 'pull') {
      void reload();
    } else if (message.kind === 'reset') {
      if (pending !== null) deps.scheduler.clearTimeout(pending);
      pending = null;
      emptyLog();
    } else if (status.value === 'ready') {
      // Another tab of this device wrote: its `n`s are ours too, so the next one moves on.
      const events = decodePage(message.page) ?? [];
      for (const event of events) {
        place(event);
        if (meta !== null && event.dev === meta.dev) {
          meta = {
            dev: meta.dev,
            next: Math.max(meta.next, event.n + 1),
            lastAt: Math.max(meta.lastAt, event.at),
          };
        }
      }
      publish();
    }
  });

  const init = (): Promise<void> => {
    loading ??= (async () => {
      status.value = 'loading';
      try {
        // The log and the model chunk load together.
        const [loaded, stored, insights] = await Promise.all([
          deps.loadModel(),
          readStored(),
          deps.loadInsights?.().catch(() => null) ?? null,
        ]);
        insightsModule = insights;
        adopt(loaded, stored);
        status.value = 'ready';
        // The mark `home-cost.spec.ts` measures the 300 ms line from (P8 D8): the log is read and
        // folded; the probe build only.
        if (__LATENCY_PROBE__) performance.mark('nekotype:store-ready');
      } catch {
        // The read failed: the stored log may be fine, so it is left alone until a retry succeeds.
        status.value = 'error';
      }
    })();
    return loading;
  };

  return {
    view,
    liveModelState: () => fold?.state ?? null,
    stats: () => fold?.stats ?? null,
    version,
    startSnapshot: () => startSnap,
    loadedModel: () => model,
    loadedInsights: () => insightsModule,
    onSessionStart(listener) {
      startListeners.add(listener);
      return () => startListeners.delete(listener);
    },
    onReset(listener) {
      resetListeners.add(listener);
      return () => resetListeners.delete(listener);
    },
    status,
    ready,
    init,

    retry() {
      if (status.value !== 'error') return loading ?? init();
      loading = null;
      return init();
    },

    startSession() {
      markSession('start');
    },

    startWords() {
      markSession('words');
    },

    endSession() {
      const started = session === 'started';
      session = 'none';
      if (started) emit({ t: 'end', at: deps.clock.now() });
    },

    introduce(key, mnemonic) {
      const at = deps.clock.now();
      openSession(at);
      emit({ t: 'intro', at, k: key, ...(mnemonic !== undefined && { mnemonic }) });
    },

    recordAnswer(input) {
      if (status.value !== 'ready') return null;
      let ms: number;
      // A build is typed as a recall is, and timed as one (P16 plan, D5).
      if (input.task === 'recall' || input.task === 'build') {
        const keystrokes = input.keystrokes ?? [];
        ms = typedMs(keystrokes, answerK(intervals));
        noteIntervals(intervalsOf(keystrokes));
      } else {
        ms = Math.min(ANSWER_TIME_CAP_MS, Math.max(0, Math.round(input.ms ?? 0)));
      }
      const at = deps.clock.now();
      openSession(at);
      return emit({
        t: 'answer',
        at,
        task: input.task,
        k: input.key,
        ok: input.ok,
        ms,
        hint: input.hint,
        wrong: input.wrong,
        alt: input.alt,
        misses: input.misses,
        // Outside a word task (P9 plan, D3).
        w: null,
      });
    },

    recordTokens(input) {
      if (status.value !== 'ready' || model === null) return null;
      const loaded = model;
      // One `at` for every event of the task: the fold makes them one task (P9 plan, D9).
      const at = deps.clock.now();
      const k = answerK(intervals);
      const verdicts: Verdict[] = [];
      // A test is written with its first recorded row, so a test left before it logs nothing. A test
      // is no session: it drops the mark of a session left without an event (D2).
      if (input.test === undefined) {
        openSession(at);
      } else {
        if (session !== 'started') session = 'none';
        add({ t: 'test', at, tz: deps.tz(), track: input.test, facts: deps.facts() });
      }
      for (const token of input.answers) {
        const rule = loaded.isRuleKey(token.key);
        const verdict = add({
          t: 'answer',
          at,
          task: input.task,
          k: token.key,
          ok: token.ok,
          ms: rule ? 0 : typedMs(token.keystrokes, k),
          hint: token.hint,
          wrong: token.wrong,
          alt: null,
          misses: token.misses,
          w: input.w,
        });
        if (!rule && verdict !== 'none') verdicts.push(verdict);
      }
      // A test row's keystrokes are the first contact with the line, not the learner's typing: they
      // stay out of K, so the time of a `place` answer moves nothing (P11 plan, D5).
      if (input.task !== 'place') {
        noteIntervals(tokenIntervals(input.answers.map((token) => token.keystrokes)));
      }
      publish();
      schedule();
      return verdicts;
    },

    recordMeaning({ key, q, a, ms, wrong }) {
      const at = deps.clock.now();
      openSession(at);
      emit({
        t: 'meaning',
        at,
        k: key,
        q,
        a,
        ms: Math.min(ANSWER_TIME_CAP_MS, Math.max(0, Math.round(ms))),
        wrong,
      });
    },

    reload,

    async flush() {
      if (pending === null) return writing;
      deps.scheduler.clearTimeout(pending);
      return write();
    },

    async reset() {
      if (pending !== null) deps.scheduler.clearTimeout(pending);
      pending = null;
      session = 'none';
      emptyLog();
      await writing;
      let cleared = false;
      try {
        const db = await deps.db();
        await clearLog(db);
        cleared = true;
        // The new identity is stored at once, so a tab that reads the log finds the same one.
        const stored = await loadLogMeta(db, deps.newId);
        if (isLogMeta(stored)) meta = stored;
        // The stored log is gone, so there is nothing a later write could replace.
        status.value = 'ready';
        deps.channel?.post({ kind: 'reset' });
        return true;
      } catch {
        if (cleared) return true;
        // The log could not be cleared: what is stored stays, so it is shown again.
        await reload();
        return false;
      }
    },
  };
}

/** Whether the switch of the sound is on: it is of another slice, so the app tells it. */
let soundIsOn = (): boolean => false;

/** Gives the log the switch of the sound, for the facts of a session (ADR 143). */
export function readSoundWith(read: () => boolean): void {
  soundIsOn = read;
}

const store = createLearnStore({
  db: getDatabase,
  clock: defaultClock,
  scheduler: defaultScheduler,
  loadModel: () =>
    import('@nekotype/model').then((loaded) => {
      if (__LATENCY_PROBE__) performance.mark('nekotype:model');
      return loaded;
    }),
  loadInsights: () => import('./insights'),
  newId: () => uuidv7(defaultClock.now()),
  tz: () => -new Date().getTimezoneOffset(),
  facts: () => ({
    sound: soundIsOn(),
    lang: locale.peek(),
    touch: matchesMedia('(pointer: coarse)'),
  }),
  channel: typedChannel('nekotype:learn', isLearnMessage),
  onWriteFailed: reportWriteFailure,
});

/** Loads the log and the model; `/` and `/progress` call it. */
export function initLearn(): Promise<void> {
  return store.init();
}

export const learnView: ReadonlySignal<LearnView | null> = store.view;
export const liveModelState = store.liveModelState;
export const logStats = store.stats;
export const learnVersion: ReadonlySignal<number> = store.version;
export const startSnapshot = store.startSnapshot;
export const loadedModel = store.loadedModel;
export const loadedInsights = store.loadedInsights;
export const onSessionStart = store.onSessionStart;
export const onLearnReset = store.onReset;
export const learnStatus: ReadonlySignal<LearnStatus> = store.status;
export const learnReady: ReadonlySignal<boolean> = store.ready;
export const retryLearn = store.retry;
export const startSession = store.startSession;
export const startWords = store.startWords;
export const endSession = store.endSession;
export const introduce = store.introduce;
export const recordAnswer = store.recordAnswer;
export const recordTokens = store.recordTokens;
export const recordMeaning = store.recordMeaning;
export const resetLearning = store.reset;
export const reloadLearning = store.reload;
export const flushLearning = store.flush;
