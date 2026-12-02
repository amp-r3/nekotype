import { describe, it, expect } from 'vitest';
import { signal } from '@preact/signals';
import type { SessionTask } from '@nekotype/model/session';
import type { Verdict } from '@nekotype/model';
import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import type { AnswerInput } from '@/entities/learn';
import type { StrokeChunk } from '@/shared/ui/strokes';
import { Clock0, key, seededRng } from '../lib/test-util';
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
): { readonly task: BuiltTask; readonly port: Port; readonly answers: Answered[] } {
  const answers: Answered[] = [];
  const ctx: TaskContext = {
    n: 4,
    round: null,
    clock: new Clock0(),
    rng: seededRng(3),
    strictness: 'learner',
    view: null,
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
