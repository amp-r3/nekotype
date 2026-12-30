import { describe, it, expect, vi } from 'vitest';
import type { Mock } from 'vitest';
import { encodePage } from '@nekotype/shared/runtime';
import type { LearnKanaKey, LogEvent } from '@nekotype/shared/types';
import { createMemoryDb } from '@/shared/lib';
import type { Db, TypedChannel } from '@/shared/lib';
import { createLearnStore } from './learn-store';
import type { LearnStore, LearnStoreDeps } from './learn-store';
import { appendEvents, isLogMeta, rowPageKey, readLog } from './log';
import type { LearnMessage } from './log';
import { ManualScheduler, TestClock } from './test-util';

const OTHER = '018f0000-0000-7000-8000-000000000002';
const A = 'hiragana:あ';
const I = 'hiragana:い';

let ids = 0;
const newId = (): string => `018f0000-0000-7000-8000-${String(100 + ids++).padStart(12, '0')}`;

type FakeChannel = TypedChannel<LearnMessage> & {
  readonly post: Mock<(message: LearnMessage) => void>;
  receive: (message: LearnMessage) => void;
};

function fakeChannel(): FakeChannel {
  let handler: (message: LearnMessage) => void = () => {};
  return {
    post: vi.fn<(message: LearnMessage) => void>(),
    listen: (onMessage) => {
      handler = onMessage;
    },
    receive: (message) => {
      handler(message);
    },
  };
}

function setup(
  options: {
    db?: Db;
    loadModel?: LearnStoreDeps['loadModel'];
    loadInsights?: LearnStoreDeps['loadInsights'];
  } = {},
) {
  const db = options.db ?? createMemoryDb();
  const clock = new TestClock();
  const scheduler = new ManualScheduler();
  const channel = fakeChannel();
  const onWriteFailed = vi.fn();
  /** What the browser says now; a test changes it. */
  const facts = { sound: false, lang: 'en', touch: false };
  const store = createLearnStore({
    db: () => Promise.resolve(db),
    clock,
    scheduler,
    loadModel: options.loadModel ?? (() => import('@nekotype/model')),
    loadInsights: options.loadInsights ?? (() => import('./insights')),
    newId,
    tz: () => 60,
    facts: () => ({ ...facts }),
    channel,
    onWriteFailed,
  });
  return { db, clock, scheduler, store, channel, onWriteFailed, facts };
}

async function ready(options: Parameters<typeof setup>[0] = {}) {
  const env = setup(options);
  await env.store.init();
  return env;
}

const recall = (store: LearnStore, key: LearnKanaKey, ms = 800, ok = true): void => {
  store.recordAnswer({
    task: 'recall',
    key,
    ok,
    keystrokes: [{ t: ms, accepted: true }],
    hint: false,
    wrong: null,
    alt: null,
    misses: 0,
  });
};

/** Runs the deferred write and waits for it. */
async function settle(env: { scheduler: ManualScheduler; store: LearnStore }): Promise<void> {
  env.scheduler.runAll();
  await env.store.flush();
}

describe('the clock', () => {
  it('has a fraction, and the stored event times are integers (D2)', async () => {
    const env = await ready();
    env.clock.time = 1_700_000_000_000.4;
    env.store.introduce(A);
    env.clock.time += 1000.7;
    recall(env.store, A);
    await settle(env);
    const events = await readLog(env.db);
    expect(events.map((e) => e.at)).toEqual([1_700_000_000_000, 1_700_000_001_001]);
    // They read back: a page with a fractional time would fail its check.
    expect(events).toHaveLength(2);
  });
});

describe('loading', () => {
  it('is ready only after the log and the model chunk are both read', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const env = setup({
      loadModel: async () => {
        await gate;
        return import('@nekotype/model');
      },
    });
    const loading = env.store.init();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(env.store.status.value).toBe('loading');
    expect(env.store.view.value).toBeNull();
    expect(env.store.liveModelState()).toBeNull();
    release();
    await loading;
    expect(env.store.status.value).toBe('ready');
    expect(env.store.view.value?.kana.get(A)?.state).toBe('locked');
    expect(env.store.liveModelState()).not.toBeNull();
  });

  it('a reload during loading reads the log again when the load ends', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const env = setup({
      loadModel: async () => {
        await gate;
        return import('@nekotype/model');
      },
    });
    const loading = env.store.init();
    await new Promise((resolve) => setTimeout(resolve, 5));
    // The log was read before the pull stored its row; the model chunk is still loading.
    const row: LogEvent = { t: 'intro', at: 1000, dev: OTHER, n: 1, k: A };
    await env.db.put('log', rowPageKey(1), encodePage([row]));
    const reloading = env.store.reload();
    release();
    await loading;
    await reloading;
    expect(env.store.view.value?.kana.get(A)?.state).toBe('learning');
  });

  it('is an error, and writes nothing, when the log cannot be read', async () => {
    const db = createMemoryDb();
    const env = setup({ db: { ...db, getAll: () => Promise.reject(new Error('closed')) } });
    await env.store.init();
    expect(env.store.status.value).toBe('error');
    env.store.introduce(A);
    expect(env.store.view.value).toBeNull();
    expect(await readLog(db)).toEqual([]);
  });

  it('reads the stored log into the view', async () => {
    const db = createMemoryDb();
    await appendEvents(db, [{ t: 'intro', at: 1000, k: A }], newId);
    const { store } = await ready({ db });
    expect(store.view.value?.kana.get(A)?.state).toBe('learning');
  });
});

describe('actions', () => {
  it('apply at once and write once, after the key handler', async () => {
    const env = await ready();
    env.store.startSession();
    env.store.introduce(A);
    recall(env.store, A);
    recall(env.store, A);
    expect(env.store.view.value?.kana.get(A)?.recall).toHaveLength(2);
    expect(env.scheduler.pending).toBe(1);
    expect(await readLog(env.db)).toEqual([]);

    await settle(env);
    const stored = await readLog(env.db);
    expect(stored.map((e) => e.t)).toEqual(['start', 'intro', 'answer', 'answer']);
    expect(stored[0]).toMatchObject({ tz: 60 });
    expect(env.channel.post).toHaveBeenCalledTimes(1);
    expect(env.channel.post.mock.calls[0]?.[0]).toMatchObject({ kind: 'append' });
  });

  it('time a recall with K and cap the other tasks', async () => {
    const env = await ready();
    env.store.introduce(A);
    recall(env.store, A, 1234);
    env.store.recordAnswer({
      task: 'recognition',
      key: A,
      ok: false,
      ms: 99_999,
      hint: false,
      wrong: I,
      alt: null,
      misses: 0,
    });
    await settle(env);
    const answers = (await readLog(env.db)).flatMap((e) => (e.t === 'answer' ? [e] : []));
    expect(answers.map((e) => e.ms)).toEqual([1234, 10_000]);
    expect(answers[1]).toMatchObject({ task: 'recognition', ok: false, wrong: I });
  });

  it('time a build as a recall, and note its key intervals (P16 plan, D5)', async () => {
    const GA = 'hiragana:が';
    const env = await ready();
    env.store.introduce(GA);
    const build = {
      task: 'build',
      key: GA,
      hint: false,
      wrong: null,
      alt: null,
      keystrokes: [
        { t: 900, accepted: true },
        { t: 1300, accepted: true },
      ],
    } as const;
    // K is 200 ms until 20 intervals are known: max(900, 1300 − 200).
    expect(env.store.recordAnswer({ ...build, ok: true, misses: 0 })).toBe('right');
    // A slip of a build is spared, as a recall's (D4); a second rejected key is not.
    expect(env.store.recordAnswer({ ...build, ok: false, misses: 1 })).toBe('slip');
    expect(env.store.recordAnswer({ ...build, ok: false, misses: 2 })).toBe('wrong');
    await settle(env);
    const answers = (await readLog(env.db)).flatMap((e) => (e.t === 'answer' ? [e] : []));
    expect(answers.map((e) => [e.task, e.ms])).toEqual([
      ['build', 1100],
      ['build', 1100],
      ['build', 1100],
    ]);
    expect(await env.db.get('meta', 'keyIntervals')).toEqual([400, 400, 400]);
  });

  it('write the misses of an answer and no word', async () => {
    const env = await ready();
    env.store.introduce(A);
    env.store.recordAnswer({
      task: 'recall',
      key: A,
      ok: false,
      keystrokes: [{ t: 800, accepted: true }],
      hint: true,
      wrong: null,
      alt: null,
      misses: 3,
    });
    await settle(env);
    expect((await readLog(env.db)).at(-1)).toMatchObject({ misses: 3, hint: true, w: null });
  });

  it('return the verdict of an answer, before it is applied (P9 plan, D7)', async () => {
    const env = await ready();
    const slip = {
      task: 'recall',
      key: A,
      ok: false,
      keystrokes: [{ t: 800, accepted: true }],
      hint: false,
      wrong: null,
      alt: null,
    } as const;
    env.store.introduce(A);
    expect(env.store.recordAnswer({ ...slip, ok: true, misses: 0 })).toBe('right');
    expect(env.store.recordAnswer({ ...slip, misses: 1 })).toBe('slip');
    expect(env.store.recordAnswer({ ...slip, misses: 2 })).toBe('wrong');
    expect(env.store.recordAnswer({ ...slip, misses: 1, wrong: I })).toBe('wrong');
    // A slip counts as right in the kana's accuracy.
    expect(
      env.store
        .stats()
        ?.kana.get(A)
        ?.recall.map((r) => r.ok),
    ).toEqual([true, true, false, false]);
  });

  it('record a word as one task at one at, with each kana timed from its own keys', async () => {
    const env = await ready();
    for (const key of [A, I, 'rule:sokuon'] as const) {
      env.store.introduce(key);
      env.clock.advance(5000.4);
    }
    const verdicts = env.store.recordTokens({
      task: 'word',
      w: 'あっい',
      answers: [
        {
          key: A,
          ok: true,
          hint: false,
          wrong: null,
          misses: 0,
          keystrokes: [{ t: 900, accepted: true }],
        },
        { key: 'rule:sokuon', ok: false, hint: false, wrong: null, misses: 1, keystrokes: [] },
        {
          key: I,
          ok: false,
          hint: false,
          wrong: null,
          misses: 1,
          keystrokes: [
            { t: 300, accepted: false },
            { t: 500, accepted: true },
            { t: 700, accepted: true },
          ],
        },
      ],
    });
    expect(verdicts).toEqual(['right', 'slip']);
    const tasks = env.store.liveModelState()?.learner.tasks;
    expect(tasks).toBe(4);
    expect(env.store.liveModelState()?.rules.get('rule:sokuon')).toEqual({ errors: 1 });
    expect(env.store.liveModelState()?.learner.words).toEqual(['あっい']);
    await settle(env);
    const answers = (await readLog(env.db)).flatMap((e) => (e.t === 'answer' ? [e] : []));
    expect(new Set(answers.map((e) => e.at)).size).toBe(1);
    // K is 200 ms until 20 intervals are known: い is max(500, 700 − 200).
    expect(answers.map((e) => [e.k, e.ms, e.misses, e.w])).toEqual([
      [A, 900, 0, 'あっい'],
      ['rule:sokuon', 0, 1, 'あっい'],
      [I, 500, 1, 'あっい'],
    ]);
  });

  it('note the key intervals of a word across its tokens, each timed from the token before', async () => {
    const env = await ready();
    for (const key of [A, I] as const) env.store.introduce(key);
    const typed = (key: LearnKanaKey, ...times: number[]) => ({
      key,
      ok: true,
      hint: false,
      wrong: null,
      misses: 0,
      keystrokes: times.map((t) => ({ t, accepted: true })),
    });
    env.store.recordTokens({
      task: 'word',
      w: 'あい',
      answers: [typed(A, 900), typed(I, 400, 600)],
    });
    await settle(env);
    // い's first key is 400 ms after あ's last; read as one list it would be 400 − 900.
    expect(await env.db.get('meta', 'keyIntervals')).toEqual([400, 200]);
  });

  it('record a run and return null until ready', async () => {
    const env = setup();
    const run = {
      task: 'fluency',
      w: null,
      answers: [{ key: A, ok: true, hint: false, wrong: null, misses: 0, keystrokes: [] }],
    } as const;
    expect(env.store.recordTokens(run)).toBeNull();
    expect(env.store.stats()).toBeNull();
    await env.store.init();
    env.store.introduce(A);
    expect(env.store.recordTokens(run)).toEqual(['right']);
    await settle(env);
    expect((await readLog(env.db)).at(-1)).toMatchObject({ task: 'fluency', w: null });
  });

  it('record a test row, writing the test with the first row only, at its at (P11 plan, D5)', async () => {
    const env = await ready();
    const U = 'hiragana:う';
    const start = 1_700_000_000_000;
    env.clock.time = start;
    const token = (
      key: LearnKanaKey,
      over: { ok?: boolean; misses?: number; hint?: boolean } = {},
    ) => ({
      key,
      ok: true,
      hint: false,
      wrong: null,
      misses: 0,
      keystrokes: [{ t: 700, accepted: true }],
      ...over,
    });
    const first = env.store.recordTokens({
      task: 'place',
      w: null,
      test: 'hiragana',
      answers: [token(A), token(I, { ok: false, misses: 2 })],
    });
    expect(first).toEqual(['right', 'slip']);
    env.clock.advance(5000);
    const next = env.store.recordTokens({
      task: 'place',
      w: null,
      answers: [token(U, { ok: false, hint: true })],
    });
    expect(next).toEqual(['wrong']);
    expect(env.store.view.value?.stats.tested).toEqual({ hiragana: 1, katakana: 0 });
    expect(env.store.view.value?.stats.started).toBe(0);
    expect(env.store.liveModelState()?.items.get(I)?.phase).toBe('learned');
    await settle(env);
    const events = await readLog(env.db);
    expect(events.map((e) => [e.t, e.t === 'answer' ? e.k : null, e.at])).toEqual([
      ['test', null, start],
      ['answer', A, start],
      ['answer', I, start],
      ['answer', U, start + 5000],
    ]);
    expect(events[0]).toMatchObject({ tz: 60, track: 'hiragana' });
    expect(events[1]).toMatchObject({ task: 'place', ms: 700, w: null });
  });

  it('keep the keystrokes of a test row out of K (P11 plan, D5)', async () => {
    const env = await ready();
    const typed = (key: LearnKanaKey, ...times: number[]) => ({
      key,
      ok: true,
      hint: false,
      wrong: null,
      misses: 0,
      keystrokes: times.map((t) => ({ t, accepted: true })),
    });
    env.store.recordTokens({
      task: 'place',
      w: null,
      test: 'hiragana',
      answers: [typed(A, 3000), typed(I, 2500, 4000)],
    });
    await settle(env);
    expect(await env.db.get('meta', 'keyIntervals')).toBeUndefined();
    env.store.recordTokens({
      task: 'word',
      w: 'あい',
      answers: [typed(A, 900), typed(I, 400, 600)],
    });
    await settle(env);
    expect(await env.db.get('meta', 'keyIntervals')).toEqual([400, 200]);
  });

  it('never write a keystroke', async () => {
    const env = await ready();
    env.store.introduce(A);
    recall(env.store, A);
    await settle(env);
    expect(JSON.stringify(await env.db.getAll('log'))).not.toContain('accepted');
  });
});

describe('folding again', () => {
  it('folds the log again when an event arrives out of order', async () => {
    const env = await ready();
    env.clock.time = 1_700_000_100_000;
    env.store.introduce(A);
    const earlier: LogEvent = {
      t: 'intro',
      at: 1_700_000_000_000,
      dev: OTHER,
      n: 1,
      k: I,
    };
    env.channel.receive({ kind: 'append', page: encodePage([earlier]) });
    const view = env.store.view.value;
    expect(view?.kana.get(I)?.state).toBe('learning');
    expect(view?.kana.get(A)?.state).toBe('learning');
    // The planner's state holds both
    expect(env.store.liveModelState()?.items.has(I)).toBe(true);
    expect(env.store.liveModelState()?.items.has(A)).toBe(true);
  });

  it('reads the log again when the store of another tab took the same n', async () => {
    const env = await ready();
    env.store.introduce(A);
    // Another tab of this device appends first: it takes n = 1
    await appendEvents(env.db, [{ t: 'intro', at: env.clock.now(), k: I }], newId);
    await settle(env);
    const stored = await readLog(env.db);
    expect(stored.map((e) => e.n)).toEqual([1, 2]);
    const view = env.store.view.value;
    expect(view?.kana.get(A)?.state).toBe('learning');
    expect(view?.kana.get(I)?.state).toBe('learning');
  });
});

describe('other tabs', () => {
  it('applies an appended page and moves the next n past the tab’s own', async () => {
    const env = await ready();
    env.store.introduce(A);
    await settle(env);
    // Another tab of this device stores its event, then tells this one
    const [next] = await appendEvents(
      env.db,
      [{ t: 'intro', at: env.clock.now() + 5, k: I }],
      newId,
    );
    expect(next?.n).toBe(2);
    env.channel.receive({ kind: 'append', page: encodePage(next === undefined ? [] : [next]) });
    expect(env.store.view.value?.kana.get(I)?.state).toBe('learning');
    env.store.introduce('hiragana:う');
    await settle(env);
    const stored = await readLog(env.db);
    expect(stored.map((e) => e.n)).toEqual([1, 2, 3]);
    // the third event was stored as this tab applied it: nothing was read again
    expect(env.store.view.value?.kana.get('hiragana:う')?.state).toBe('learning');
  });

  it('reads again on a pull message', async () => {
    const env = await ready();
    const foreign: LogEvent = { t: 'intro', at: 1000, dev: OTHER, n: 1, k: I };
    await env.db.put('log', rowPageKey(1), encodePage([foreign]));
    env.channel.receive({ kind: 'pull' });
    await env.store.flush();
    await env.store.reload();
    expect(env.store.view.value?.kana.get(I)?.state).toBe('learning');
  });

  it('empties on a reset message', async () => {
    const env = await ready();
    env.store.introduce(A);
    env.channel.receive({ kind: 'reset' });
    expect(env.store.view.value?.kana.get(A)?.state).toBe('locked');
    expect(env.store.liveModelState()?.items.size).toBe(0);
  });
});

describe('reset', () => {
  it('empties the view and the stored log and tells the other tabs', async () => {
    const env = await ready();
    env.store.introduce(A);
    await settle(env);
    await env.store.reset();
    expect(env.store.view.value?.kana.get(A)?.state).toBe('locked');
    expect(await readLog(env.db)).toEqual([]);
    expect(env.channel.post).toHaveBeenLastCalledWith({ kind: 'reset' });
    // a new log is a new device
    const before = await env.db.get('meta', 'log');
    expect(isLogMeta(before)).toBe(true);
    env.store.introduce(A);
    await settle(env);
    const [event] = await readLog(env.db);
    expect(event?.n).toBe(1);
    expect(event?.dev).toBe(isLogMeta(before) ? before.dev : '');
  });

  it('says so and shows the stored log again when it cannot be cleared', async () => {
    const db = createMemoryDb();
    let failing = false;
    const flaky: Db = {
      ...db,
      write: (writes) => (failing ? Promise.reject(new Error('blocked')) : db.write(writes)),
    };
    const env = await ready({ db: flaky });
    env.store.introduce(A);
    await settle(env);
    failing = true;
    await expect(env.store.reset()).resolves.toBe(false);
    expect(env.store.view.value?.kana.get(A)?.state).toBe('learning');
    expect(env.channel.post).not.toHaveBeenCalledWith({ kind: 'reset' });
  });

  it('drops what was not written yet', async () => {
    const env = await ready();
    env.store.introduce(A);
    await env.store.reset();
    env.scheduler.runAll();
    await env.store.flush();
    expect(await readLog(env.db)).toEqual([]);
  });
});

describe('failed writes', () => {
  it('keep the events for the next write and report', async () => {
    const db = createMemoryDb();
    let failing = false;
    const flaky: Db = {
      ...db,
      update: (reads, compute, scope) =>
        failing ? Promise.reject(new Error('quota')) : db.update(reads, compute, scope),
    };
    const env = await ready({ db: flaky });
    failing = true;
    env.store.introduce(A);
    await settle(env);
    expect(env.onWriteFailed).toHaveBeenCalledTimes(1);
    expect(await readLog(db)).toEqual([]);
    expect(env.store.view.value?.kana.get(A)?.state).toBe('learning');

    failing = false;
    env.store.introduce(I);
    await settle(env);
    const stored = await readLog(db);
    expect(stored.map((e) => e.t === 'intro' && e.k)).toEqual([A, I]);
    expect(env.onWriteFailed).toHaveBeenCalledTimes(1);
  });
});

describe('startSnapshot (P8 D3)', () => {
  const stateOf = (env: Awaited<ReturnType<typeof ready>>): readonly LearnKanaKey[] => [
    ...(env.store.startSnapshot()?.state.items.keys() ?? []),
  ];

  it('is null while the log has no start', async () => {
    const env = await ready();
    expect(env.store.startSnapshot()).toBeNull();
    env.store.introduce(A);
    expect(env.store.startSnapshot()).toBeNull();
  });

  it('is the state just before the start the store applies', async () => {
    const env = await ready();
    env.store.startSession();
    env.store.introduce(A);
    expect(stateOf(env)).toEqual([]);
    recall(env.store, A);
    env.store.endSession();
    // The snapshot does not move until the next start, which comes with its first event (D2).
    expect(stateOf(env)).toEqual([]);
    env.clock.advance(60_000);
    env.store.startSession();
    expect(stateOf(env)).toEqual([]);
    recall(env.store, A);
    expect(stateOf(env)).toEqual([A]);
    expect(env.store.startSnapshot()?.stats?.started).toBe(1);
  });

  it('is rebuilt by a full fold: the load, a pull and a log out of order', async () => {
    const first = await ready();
    first.store.startSession();
    first.store.introduce(A);
    first.store.endSession();
    first.clock.advance(60_000);
    first.store.startSession();
    first.store.introduce(I);
    await settle(first);

    // Another tab of the device loads the same log: the snapshot is before its last start.
    const loaded = setup({ db: first.db });
    await loaded.store.init();
    expect(stateOf(loaded)).toEqual([A]);

    // A pulled row of another device that sorts before the last start moves it.
    const row: LogEvent = { t: 'start', at: 1000, dev: OTHER, n: 1, tz: 0 };
    const intro: LogEvent = { t: 'intro', at: 1001, dev: OTHER, n: 2, k: 'hiragana:う' };
    await first.db.put('log', rowPageKey(1), encodePage([row, intro]));
    await first.store.reload();
    expect(stateOf(first)).toEqual(['hiragana:う', A]);

    // The log emptied: no start.
    await first.store.reset();
    expect(first.store.startSnapshot()).toBeNull();
  });

  it('equals the plain fold: the split changes nothing', async () => {
    const env = await ready();
    env.store.startSession();
    env.store.introduce(A);
    recall(env.store, A);
    env.store.endSession();
    env.clock.advance(60_000);
    env.store.startSession();
    recall(env.store, A);
    await settle(env);
    const events = await readLog(env.db);
    const { foldLog, describe: describeView } = await import('@nekotype/model');
    const snapshot = foldLog(events, { stats: true }).snapshot();
    const split = setup({ db: env.db });
    await split.store.init();
    expect(snapshot.stats).not.toBeNull();
    if (snapshot.stats !== null) {
      expect(split.store.view.value).toEqual(describeView(snapshot.state, snapshot.stats));
    }
  });
});

describe('a session starts with its first event (P16 plan, D2)', () => {
  const WORD: readonly LearnKanaKey[] = [A, I];
  const types = async (env: Awaited<ReturnType<typeof ready>>): Promise<string[]> => {
    await settle(env);
    return (await readLog(env.db)).map((e) => e.t);
  };
  const testRow = (store: LearnStore, test?: 'hiragana', key: LearnKanaKey = A): void => {
    store.recordTokens({
      task: 'place',
      w: null,
      answers: [{ key, ok: true, hint: false, wrong: null, misses: 0, keystrokes: [] }],
      ...(test === undefined ? {} : { test }),
    });
  };

  it('writes neither start nor end for a session left without an event', async () => {
    const env = await ready();
    env.store.startSession();
    env.clock.advance(5000);
    env.store.endSession();
    expect(await types(env)).toEqual([]);
    expect(env.store.view.value?.stats.started).toBe(0);
    expect(env.store.startSnapshot()).toBeNull();
  });

  it('keeps "since the last session" on a test taken before an empty session', async () => {
    const env = await ready();
    env.store.startSession();
    env.store.introduce(A);
    env.store.endSession();
    env.clock.advance(60_000);
    testRow(env.store, 'hiragana', I);
    expect(env.store.view.value?.kana.get(I)?.state).not.toBe('locked');
    // A look into a session, left without an answer: the kana of the test stay new since the
    // last session, whose snapshot is still the one before its start.
    env.clock.advance(60_000);
    env.store.startSession();
    env.store.endSession();
    expect(stateOfSnapshot(env)).toEqual([]);
    expect(await types(env)).toEqual(['start', 'intro', 'end', 'test', 'answer']);
    // A session with an answer moves it past the test.
    env.store.startSession();
    recall(env.store, A);
    expect(stateOfSnapshot(env)).toContain(I);
  });

  it('writes the start right before the first event, at its at', async () => {
    for (const first of ['introduce', 'recall', 'tokens'] as const) {
      const env = await ready();
      env.clock.time = 1_700_000_000_000;
      env.store.startSession();
      env.clock.advance(4000);
      if (first === 'introduce') {
        env.store.introduce(A);
      } else if (first === 'recall') {
        recall(env.store, A);
      } else {
        env.store.recordTokens({
          task: 'word',
          w: 'あい',
          answers: WORD.map((key) => ({
            key,
            ok: true,
            hint: false,
            wrong: null,
            misses: 0,
            keystrokes: [{ t: 500, accepted: true }],
          })),
        });
      }
      env.clock.advance(1000);
      recall(env.store, A);
      env.store.endSession();
      await settle(env);
      const events = await readLog(env.db);
      const firstType = first === 'introduce' ? 'intro' : 'answer';
      expect(events[0]).toMatchObject({ t: 'start', at: 1_700_000_004_000, tz: 60 });
      expect(events[1]).toMatchObject({ t: firstType, at: 1_700_000_004_000 });
      expect(events.filter((e) => e.t === 'start')).toHaveLength(1);
      expect(events.at(-1)).toMatchObject({ t: 'end', at: 1_700_000_005_000 });
      expect(env.store.view.value?.stats.started).toBe(1);
      expect(env.store.view.value?.stats.finished).toBe(1);
    }
  });

  it('writes no start for a test after an empty session, nor for the session after the test', async () => {
    const env = await ready();
    env.store.startSession();
    testRow(env.store, 'hiragana');
    testRow(env.store);
    env.store.endSession();
    expect(await types(env)).toEqual(['test', 'answer', 'answer']);
  });

  it('drops the mark on a reset', async () => {
    const env = await ready();
    env.store.startSession();
    await env.store.reset();
    env.store.introduce(A);
    env.store.endSession();
    expect(await types(env)).toEqual(['intro']);
  });
});

describe('a word session (P13 plan, D10)', () => {
  const KORE = 'word:これ';
  const SORE = 'word:それ';
  const stored = async (env: Awaited<ReturnType<typeof ready>>): Promise<LogEvent[]> => {
    await settle(env);
    return [...(await readLog(env.db))];
  };
  const typesOf = (events: readonly LogEvent[]): string[] => events.map((e) => e.t);
  const read = (store: LearnStore): void => {
    store.recordTokens({
      task: 'word',
      w: 'これ',
      answers: [
        {
          key: 'hiragana:こ',
          ok: true,
          hint: false,
          wrong: null,
          misses: 0,
          keystrokes: [{ t: 500, accepted: true }],
        },
      ],
    });
  };
  const right = (store: LearnStore, key: 'word:これ' | 'word:それ' = KORE, ms = 900): void => {
    store.recordMeaning({ key, q: 'check', a: 'right', ms, wrong: null });
  };

  it('writes `words` once, right before the first event, whatever it is, at its at', async () => {
    for (const [type, first] of [
      ['answer', read],
      [
        'intro',
        (store: LearnStore): void => {
          store.introduce(KORE);
        },
      ],
      [
        'meaning',
        (store: LearnStore): void => {
          right(store);
        },
      ],
    ] as const) {
      const env = await ready();
      env.clock.time = 1_700_000_000_000;
      env.store.startWords();
      env.clock.advance(4000);
      first(env.store);
      env.clock.advance(1000);
      right(env.store, SORE);
      const events = await stored(env);
      expect(typesOf(events)).toEqual(['words', type, 'meaning']);
      expect(events[0]).toMatchObject({ t: 'words', at: 1_700_000_004_000, tz: 60, n: 1 });
      expect(events[1]).toMatchObject({ at: 1_700_000_004_000, n: 2 });
    }
  });

  it('writes nothing when it is left before an event', async () => {
    const env = await ready();
    env.store.startWords();
    env.store.endSession();
    // The mark is gone: what follows is of no word session.
    env.store.introduce(A);
    expect(typesOf(await stored(env))).toEqual(['intro']);
  });

  it('writes no start and no end, and leaves the counters and the start snapshot alone', async () => {
    const env = await ready();
    env.store.startSession();
    recall(env.store, A);
    env.store.endSession();
    const before = env.store.startSnapshot();
    expect(before).not.toBeNull();
    env.clock.advance(60_000);
    env.store.startWords();
    read(env.store);
    env.store.introduce(KORE);
    env.store.endSession();
    expect(env.store.startSnapshot()).toBe(before);
    expect(typesOf(await stored(env))).toEqual([
      'start',
      'answer',
      'end',
      'words',
      'answer',
      'intro',
    ]);
    expect(env.store.view.value?.stats).toMatchObject({ started: 1, finished: 1 });
    // The full fold after a reload splits at the same `start`.
    await env.store.reload();
    expect(env.store.startSnapshot()?.state.items).toEqual(before?.state.items);
    expect(env.store.startSnapshot()?.state.words.size).toBe(0);
  });

  it('gives way to the session or the test marked after it, and takes the place of one', async () => {
    const env = await ready();
    env.store.startWords();
    env.store.startSession();
    recall(env.store, A);
    env.store.endSession();
    env.store.startSession();
    env.store.startWords();
    right(env.store);
    env.store.endSession();
    env.store.startWords();
    env.store.recordTokens({
      task: 'place',
      w: null,
      answers: [{ key: A, ok: true, hint: false, wrong: null, misses: 0, keystrokes: [] }],
      test: 'hiragana',
    });
    right(env.store);
    expect(typesOf(await stored(env))).toEqual([
      'start',
      'answer',
      'end',
      'words',
      'meaning',
      'test',
      'answer',
      'meaning',
    ]);
  });

  it('writes a meaning whole, its time rounded and capped, and folds it back after a reload', async () => {
    const env = await ready();
    env.store.startWords();
    env.store.introduce(KORE);
    env.clock.advance(86_400_000);
    env.store.recordMeaning({ key: KORE, q: 'check', a: 'wrong', ms: 1234.6, wrong: SORE });
    env.store.recordMeaning({ key: SORE, q: 'known', a: 'unknown', ms: 60_000, wrong: null });
    const events = await stored(env);
    expect(events[2]).toMatchObject({
      t: 'meaning',
      k: KORE,
      q: 'check',
      a: 'wrong',
      ms: 1235,
      wrong: SORE,
    });
    expect(events[3]).toMatchObject({ k: SORE, q: 'known', a: 'unknown', ms: 10_000, wrong: null });
    const words = new Map(env.store.liveModelState()?.words);
    expect(words.get(KORE)?.confused).toEqual([SORE]);

    const again = await ready({ db: env.db });
    expect(new Map(again.store.liveModelState()?.words)).toEqual(words);
  });

  it('tells the insights to stop, and writes nothing before the store is ready', async () => {
    const env = setup();
    const started = vi.fn();
    env.store.onSessionStart(started);
    env.store.startWords();
    expect(started).toHaveBeenCalledOnce();
    right(env.store);
    await env.store.init();
    expect(await stored(env)).toEqual([]);
  });

  it('shares no n with another tab: the events of both stay', async () => {
    const env = await ready();
    const other = await ready({ db: env.db });
    // The channels are apart here, so both tabs give their events the same numbers.
    env.store.startWords();
    right(env.store);
    other.store.startWords();
    right(other.store, SORE);
    await settle(env);
    await settle(other);
    const events = await readLog(env.db);
    expect(events).toHaveLength(4);
    expect(new Set(events.map((e) => `${e.dev} ${String(e.n)}`)).size).toBe(4);
    expect([...(other.store.liveModelState()?.words.keys() ?? [])].sort()).toEqual([KORE, SORE]);
  });
});

function stateOfSnapshot(env: Awaited<ReturnType<typeof ready>>): readonly LearnKanaKey[] {
  return [...(env.store.startSnapshot()?.state.items.keys() ?? [])];
}

describe('the facts of a session (ADR 143)', () => {
  const factsOf = (events: readonly LogEvent[]): readonly unknown[] =>
    events.flatMap((e) => ('facts' in e ? [[e.t, e.facts]] : []));

  it('are those of the press that starts it, not of its first event', async () => {
    const env = await ready();
    const atStart = { sound: true, lang: 'ru', touch: true };
    Object.assign(env.facts, atStart);
    env.store.startSession();
    Object.assign(env.facts, { sound: false, lang: 'en', touch: false });
    env.store.introduce(A, true);
    env.store.endSession();
    env.store.startWords();
    env.store.introduce('word:これ');
    await settle(env);
    expect(factsOf(await readLog(env.db))).toEqual([
      ['start', atStart],
      ['words', { sound: false, lang: 'en', touch: false }],
    ]);
  });

  it('stand on a test too, read with its first row', async () => {
    const env = await ready();
    env.facts.lang = 'ru';
    env.store.recordTokens({
      task: 'place',
      w: null,
      answers: [{ key: A, ok: true, hint: false, wrong: null, misses: 0, keystrokes: [] }],
      test: 'hiragana',
    });
    await settle(env);
    expect(factsOf(await readLog(env.db))).toEqual([
      ['test', { sound: false, lang: 'ru', touch: false }],
    ]);
  });

  it('an introduction says whether it had a mnemonic, and nothing when it was not told', async () => {
    const env = await ready();
    env.store.introduce(A, true);
    env.store.introduce(I, false);
    env.store.introduce('rule:sokuon');
    await settle(env);
    const events = await readLog(env.db);
    expect(events.map((e) => ('mnemonic' in e ? e.mnemonic : 'absent'))).toEqual([
      true,
      false,
      'absent',
    ]);
  });
});

describe('what the insights hook into', () => {
  it('version grows by one at each publish', async () => {
    const env = await ready();
    const v = env.store.version.value;
    env.store.introduce(A);
    expect(env.store.version.value).toBe(v + 1);
    // A session's start publishes nothing until its first event, which publishes once (D2).
    env.store.startSession();
    expect(env.store.version.value).toBe(v + 1);
    recall(env.store, A);
    expect(env.store.version.value).toBe(v + 2);
  });

  it('tells the session start and the reset, and the listener can leave', async () => {
    const env = await ready();
    const started = vi.fn();
    const reset = vi.fn();
    const leave = env.store.onSessionStart(started);
    env.store.onReset(reset);
    env.store.startSession();
    expect(started).toHaveBeenCalledTimes(1);
    env.channel.receive({ kind: 'reset' });
    expect(reset).toHaveBeenCalledTimes(1);
    await env.store.reset();
    expect(reset).toHaveBeenCalledTimes(2);
    leave();
    env.store.startSession();
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('holds the model and the insights module once ready; a failed insights load is no error', async () => {
    const env = setup({});
    expect(env.store.loadedModel()).toBeNull();
    expect(env.store.loadedInsights()).toBeNull();
    await env.store.init();
    expect(env.store.loadedModel()).not.toBeNull();
    expect(env.store.loadedInsights()?.computeStepOne).toBeTypeOf('function');

    const failing = setup({ loadInsights: () => Promise.reject(new Error('offline')) });
    await failing.store.init();
    expect(failing.store.status.value).toBe('ready');
    expect(failing.store.loadedInsights()).toBeNull();
  });
});
