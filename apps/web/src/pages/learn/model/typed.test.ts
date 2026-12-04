import { describe, it, expect } from 'vitest';
import { signal } from '@preact/signals';
import { createSessionPlan } from '@nekotype/model/session';
import type { SessionTask } from '@nekotype/model/session';
import type { LearnView, Verdict } from '@nekotype/model';
import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import type { AnswerInput } from '@/entities/learn';
import type { StrokeChunk } from '@/shared/ui/strokes';
import {
  Clock0,
  Timers,
  key,
  learnKana,
  readyStore,
  seededRng,
  viewOfEvents,
  intro,
} from '../lib/test-util';
import { typedTask } from './typed';
import type { Answered, BuiltTask, SessionStore, TaskContext, TaskPort } from './session';

type Port = TaskPort & { readonly calls: string[] };

function portOf(): Port {
  const calls: string[] = [];
  return {
    calls,
    setBuffer: (text) => calls.push(`buffer ${text}`),
    type: (count) => calls.push(`type ${count}`),
    setToken: () => undefined,
    reject: () => calls.push('reject'),
    finish: (result) => calls.push(`finish ${result}`),
    reset: () => calls.push('reset'),
  };
}

function fakeStore(verdict: Verdict): SessionStore & {
  readonly inputs: AnswerInput[];
  readonly introduced: (LearnKanaKey | RuleKey)[];
} {
  const inputs: AnswerInput[] = [];
  const introduced: (LearnKanaKey | RuleKey)[] = [];
  return {
    inputs,
    introduced,
    view: signal(null),
    liveModelState: () => null,
    stats: () => null,
    startSession: () => undefined,
    endSession: () => undefined,
    introduce: (each) => introduced.push(each),
    recordAnswer: (input) => {
      inputs.push(input);
      return input.ok ? 'right' : verdict;
    },
    recordTokens: () => null,
  };
}

function built(
  task: SessionTask,
  origins: StrokeChunk = {},
  view: LearnView | null = null,
): { readonly task: BuiltTask; readonly port: Port; readonly answers: Answered[] } {
  const answers: Answered[] = [];
  const ctx: TaskContext = {
    n: 4,
    round: null,
    clock: new Clock0(),
    rng: seededRng(3),
    strictness: 'learner',
    view,
    items: new Map(),
    origins,
    clearReveal: () => undefined,
    answered: (answer) => answers.push(answer),
  };
  const made = typedTask(task, ctx);
  if (made === null) throw new Error('not a typed task');
  const port = portOf();
  made.run.attach(port);
  return { task: made, port, answers };
}

const type = (task: BuiltTask, text: string): void => {
  for (const char of text) task.run.type(char);
};

const GA = key('が');

describe('build (P9 plan, D24; decision 170)', () => {
  it('shows the parts of the kana, and types it as a recall', () => {
    const { task, port, answers } = built({ kind: 'build', key: GA });
    expect(task.view).toMatchObject({ kind: 'build', kana: 'が', parts: ['か', '゛'] });
    type(task, 'g');
    expect(port.calls).toEqual(['buffer g']);
    type(task, 'a');
    expect(port.calls.at(-1)).toBe('finish correct');
    expect(answers).toHaveLength(1);
    const store = fakeStore('wrong');
    const judged = answers[0]?.record(store);
    expect(store.inputs).toMatchObject([{ task: 'build', key: GA, ok: true, misses: 0 }]);
    expect(store.inputs[0]?.keystrokes).toHaveLength(2);
    expect(judged).toMatchObject({ held: false, miss: false, wrong: [], built: true });
  });

  it('is held after an error, with the comparison, and still shows its result', () => {
    const { task, port, answers } = built({ kind: 'build', key: GA });
    type(task, 'gu');
    expect(port.calls).toContain('reject');
    type(task, 'a');
    const store = fakeStore('wrong');
    const judged = answers[0]?.record(store);
    expect(store.inputs[0]).toMatchObject({
      task: 'build',
      ok: false,
      wrong: key('ぐ'),
      misses: 1,
    });
    expect(port.calls.at(-1)).toBe('finish miss');
    expect(judged).toMatchObject({ held: true, miss: true, wrong: [GA], built: true });
    expect(judged?.error?.compare?.yours?.kana).toBe('ぐ');
  });

  it('shows its result after a slip as it does after a right answer', () => {
    const { task, port, answers } = built({ kind: 'build', key: GA });
    type(task, 'gea');
    const judged = answers[0]?.record(fakeStore('slip'));
    expect(port.calls.at(-1)).toBe('finish correct');
    expect(judged).toMatchObject({ held: false, miss: false, wrong: [], built: true });
  });
});

describe('introductions of a build and of a transfer (decisions 169, 170)', () => {
  it('shows the parts of a build and takes only the romaji it shows, as an intro', () => {
    const { task, port, answers } = built({ kind: 'introduction', key: GA, via: 'build' });
    expect(task.view).toMatchObject({
      kind: 'introduction',
      romaji: 'ga',
      via: { kind: 'build', parts: ['か', '゛'] },
    });
    type(task, 'gk');
    expect(port.calls).toEqual(['type 1', 'reject']);
    type(task, 'a');
    expect(port.calls.at(-1)).toBe('finish correct');
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    expect(store.introduced).toEqual([GA]);
    expect(store.inputs).toEqual([]);
  });

  const KATA_KA = key('カ');
  const origins: StrokeChunk = { 加: { s: ['M0,0'], kept: [0] } };
  const plan: SessionTask = { kind: 'introduction', key: KATA_KA, via: 'transfer' };

  it('draws the origin kanji of a transfer with its glyph when the chunk has it', () => {
    const { task } = built(plan, origins);
    expect(task.view).toMatchObject({
      kind: 'introduction',
      via: { kind: 'transfer', from: 'か', origin: { kanji: '加', glyph: origins['加'] } },
    });
  });

  it('shows the pair alone without the chunk, and for a kana with no origin', () => {
    expect(built(plan).task.view).toMatchObject({
      via: { kind: 'transfer', from: 'か', origin: null },
    });
    const { task } = built({ kind: 'introduction', key: key('ア'), via: 'transfer' }, origins);
    expect(task.view).toMatchObject({ via: { kind: 'transfer', from: 'あ', origin: null } });
  });

  it('logs an intro of the katakana once its romaji is typed', () => {
    const { task, answers } = built(plan, origins);
    type(task, 'ka');
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    expect(store.introduced).toEqual([KATA_KA]);
  });

  it('is plain without a via', () => {
    const { task } = built({ kind: 'introduction', key: key('か'), via: 'plain' });
    expect(task.view).toMatchObject({ kind: 'introduction', via: null });
  });
});

describe('a recall that types a similar kana (ADR 132)', () => {
  const NE = key('ね');
  const RE = key('れ');
  /** ね and the kana that look like it, all introduced. */
  const view = viewOfEvents(['ね', 'ぬ', 'め', 'わ', 'れ'].map((kana) => intro(key(kana))));

  /** The answer a recall of `asked` logs when `text` is typed. */
  const recall = (asked: LearnKanaKey, text: string, over: LearnView | null = view) => {
    const { task, port, answers } = built(
      { kind: 'recall', key: asked, review: false, round: false },
      {},
      over,
    );
    type(task, text);
    const store = fakeStore('wrong');
    const judged = answers[0]?.record(store);
    return { input: store.inputs[0], judged, port };
  };

  it.each([
    ['ね', 'rne', 'れ'],
    ['ね', 'wne', 'わ'],
    ['シ', 'tshi', 'ツ'],
    ['ソ', 'nso', 'ン'],
    ['さ', 'csa', 'ち'],
    ['ぬ', 'mnu', 'め'],
  ])('%s typed %s names %s', (asked, text, given) => {
    const ask: LearnKanaKey = asked.charCodeAt(0) >= 0x30a0 ? `katakana:${asked}` : key(asked);
    const named: LearnKanaKey = given.charCodeAt(0) >= 0x30a0 ? `katakana:${given}` : key(given);
    const katakana = viewOfEvents([intro(ask), intro(named)]);
    const { input, judged } = recall(ask, text, katakana);
    expect(input).toMatchObject({ task: 'recall', ok: false, misses: 1, wrong: named });
    expect(judged?.error?.compare?.yours?.kana).toBe(given);
  });

  it('names it after two rejected keys too', () => {
    expect(recall(NE, 'rene').input).toMatchObject({ ok: false, misses: 2, wrong: RE });
  });

  it('names none for a key no similar kana starts, nor for one not introduced', () => {
    expect(recall(NE, 'hne').input).toMatchObject({ ok: false, misses: 1, wrong: null });
    expect(recall(NE, 'rne', viewOfEvents([intro(NE)])).input).toMatchObject({ wrong: null });
    expect(recall(NE, 'rne', null).input).toMatchObject({ wrong: null });
  });

  it('tells two similar kana of one first key by the next rejected key', () => {
    const kata = (kana: string): LearnKanaKey => `katakana:${kana}`;
    const both = viewOfEvents(['タ', 'ク', 'ケ'].map((kana) => intro(kata(kana))));
    const ta = (text: string) => recall(kata('タ'), text, both).input?.wrong;
    expect(ta('keta')).toBe(kata('ケ'));
    expect(ta('kuta')).toBe(kata('ク'));
    // `k` alone fits both: no guess.
    expect(ta('kta')).toBeNull();
    // An accepted key ends the keys read after the first: `x` after `t` is not read.
    expect(ta('ktxa')).toBeNull();
  });

  it('is an error, not a slip, and two of them bring a contrast', async () => {
    const clock = new Clock0();
    clock.time = 1_000_000;
    const timers = new Timers();
    const store = await readyStore(clock, timers);
    store.startSession();
    learnKana(store, clock, 'れ');
    store.introduce(NE);
    const verdicts: (Verdict | null)[] = [];
    for (let i = 0; i < 2; i += 1) {
      clock.time += 60_000;
      const { task, answers } = built(
        { kind: 'recall', key: NE, review: false, round: false },
        {},
        store.view.value,
      );
      type(task, 'rne');
      const judged = answers[0]?.record({
        ...store,
        recordAnswer: (input) => {
          const verdict = store.recordAnswer(input);
          verdicts.push(verdict);
          return verdict;
        },
      });
      expect(judged).toMatchObject({ miss: true, held: true, wrong: [NE] });
    }
    expect(verdicts).toEqual(['wrong', 'wrong']);
    const state = store.liveModelState();
    if (state === null) throw new Error('the model is not loaded');
    const plan = createSessionPlan({
      track: 'hiragana',
      words: [],
      rng: { next: () => 0 },
      features: new Set(['contrast']),
    });
    const tasks: SessionTask[] = [];
    for (let i = 0; i < 10; i += 1) {
      const next = plan.next({ state, stats: null }, clock.now() + 60_000);
      if (next === null) break;
      tasks.push(next);
    }
    expect(tasks).toContainEqual(expect.objectContaining({ kind: 'contrast', key: NE, alt: RE }));
  });
});
