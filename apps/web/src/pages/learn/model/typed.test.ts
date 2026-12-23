import { originOf } from '@nekotype/engine';
import { describe, it, expect } from 'vitest';
import { signal } from '@preact/signals';
import { createSessionPlan } from '@nekotype/model/session';
import type { SessionTask } from '@nekotype/model/session';
import type { LearnView, Verdict } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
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

type Port = TaskPort & { readonly calls: string[]; readonly missed: string[] };

function portOf(): Port {
  const calls: string[] = [];
  const missed: string[] = [];
  return {
    calls,
    missed,
    setMissed: (keys) => missed.push(keys),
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
  readonly introduced: Parameters<SessionStore['introduce']>[0][];
} {
  const inputs: AnswerInput[] = [];
  const introduced: Parameters<SessionStore['introduce']>[0][] = [];
  return {
    inputs,
    introduced,
    view: signal(null),
    liveModelState: () => null,
    stats: () => null,
    startSession: () => undefined,
    startWords: () => undefined,
    endSession: () => undefined,
    introduce: (each) => introduced.push(each),
    recordAnswer: (input) => {
      inputs.push(input);
      return input.ok ? 'right' : verdict;
    },
    recordTokens: () => null,
    recordMeaning: () => undefined,
  };
}

function built(
  task: SessionTask,
  origins: StrokeChunk = {},
  view: LearnView | null = null,
): {
  readonly task: BuiltTask;
  readonly port: Port;
  readonly answers: Answered[];
  readonly clock: Clock0;
} {
  const answers: Answered[] = [];
  const clock = new Clock0();
  const ctx: TaskContext = {
    n: 4,
    round: null,
    clock,
    rng: seededRng(3),
    strictness: 'learner',
    view,
    items: new Map(),
    origins,
    originOf,
    clearReveal: () => undefined,
    answered: (answer) => answers.push(answer),
  };
  const made = typedTask(task, ctx);
  if (made === null) throw new Error('not a typed task');
  const port = portOf();
  made.run.attach(port);
  return { task: made, port, answers, clock };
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

describe('the rejected keys on screen and Backspace (decision 205)', () => {
  const NU = key('ぬ');
  const recallOf = (asked: LearnKanaKey, view: LearnView | null = null) =>
    built({ kind: 'recall', key: asked, review: false, round: false }, {}, view);
  /** Types `text`: `<` is Backspace, `!` is Esc. */
  const press = (task: BuiltTask, text: string): void => {
    for (const char of text) {
      if (char === '<') task.run.erase();
      else if (char === '!') task.run.reveal();
      else task.run.type(char);
    }
  };

  it('shows the keys rejected since the last accepted one, the last three, until a key is accepted', () => {
    const { task, port } = recallOf(NU);
    press(task, 'nabcd');
    expect(port.missed).toEqual(['a', 'ab', 'abc', 'bcd']);
    press(task, 'u');
    expect(port.missed.at(-1)).toBe('');
    expect(port.calls.at(-1)).toBe('buffer nu');
  });

  it('takes the rejected keys away first, then the letters not yet a kana; the error stays', () => {
    const { task, port, answers } = recallOf(NU);
    press(task, 'nm<');
    expect(port.missed).toEqual(['m', '']);
    expect(port.calls.at(-1)).toBe('reject');
    press(task, '<');
    expect(port.calls.at(-1)).toBe('buffer ');
    // Nothing is left to erase: Backspace does nothing.
    press(task, '<');
    expect(port.calls.at(-1)).toBe('buffer ');
    press(task, 'nu');
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    expect(store.inputs[0]).toMatchObject({ ok: false, misses: 1 });
  });

  it('takes one rejected key a press, the last first, then the letters of the buffer (P16 plan, D8)', () => {
    const { task, port, answers } = recallOf(NU);
    press(task, 'nxyz<');
    expect(port.missed.at(-1)).toBe('xy');
    press(task, '<<');
    expect(port.missed.slice(-2)).toEqual(['x', '']);
    expect(port.calls.at(-1)).toBe('reject');
    press(task, '<');
    expect(port.calls.at(-1)).toBe('buffer ');
    press(task, 'nu');
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    // Three rejected keys are no typo, erased or not.
    expect(store.inputs[0]).toMatchObject({ ok: false, misses: 3 });
  });

  it('takes every rejected key away on a reveal, and on a second one (D8)', () => {
    const { task, port } = recallOf(NU);
    press(task, 'nxy!');
    expect(port.missed.at(-1)).toBe('');
    press(task, 'q!');
    expect(port.missed.slice(-2)).toEqual(['q', '']);
    expect(task.run.reveal()).toEqual({ answer: 'nu', token: 0 });
  });

  it('takes the mnemonic of a recall and of a build when it is shown (D9)', () => {
    // The part is not loaded in a unit test: none, though the field is there.
    expect(recallOf(NU).task.view).toMatchObject({ kind: 'recall', mnemonic: null });
    expect(built({ kind: 'build', key: GA }).task.view).toMatchObject({ mnemonic: null });
  });

  it('times the answer from the letters that stay: erasing the first one never shortens it', () => {
    const { task, clock, answers } = recallOf(NU);
    const shown = clock.time;
    const at = (ms: number, text: string): void => {
      clock.time = shown + ms;
      press(task, text);
    };
    at(1000, 'n');
    at(1500, '<');
    at(3000, 'n');
    at(3100, 'u');
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    // The erased `n` is gone; the Backspace breaks the intervals. A clean answer is still right.
    expect(store.inputs[0]).toMatchObject({
      ok: true,
      misses: 0,
      keystrokes: [
        { t: 1500, accepted: false },
        { t: 3000, accepted: true },
        { t: 3100, accepted: true },
      ],
    });
  });

  it('ends the keys rejected in a row: those after a Backspace name no kana (ADR 132)', () => {
    const kata = (kana: string): LearnKanaKey => `katakana:${kana}`;
    const both = viewOfEvents(['タ', 'ク', 'ケ'].map((kana) => intro(kata(kana))));
    const wrongOf = (text: string): LearnKanaKey | null | undefined => {
      const { task, answers } = recallOf(kata('タ'), both);
      press(task, text);
      const store = fakeStore('wrong');
      answers[0]?.record(store);
      return store.inputs[0]?.wrong;
    };
    expect(wrongOf('keta')).toBe(kata('ケ'));
    expect(wrongOf('k<eta')).toBeNull();
  });

  it('records a second Esc as nothing more', () => {
    const { task, answers } = recallOf(NU);
    press(task, '!');
    expect(task.run.reveal()).toEqual({ answer: 'nu', token: 0 });
    press(task, 'nu');
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    expect(store.inputs[0]).toMatchObject({ ok: false, hint: true, misses: 0 });
    expect(store.inputs[0]?.keystrokes?.filter((stroke) => !stroke.accepted)).toHaveLength(1);
  });

  it('starts over with nothing on screen after the tab was hidden', () => {
    const { task, port } = recallOf(NU);
    press(task, 'nm');
    task.run.restart();
    press(task, '<');
    expect(port.missed).toEqual(['m']);
    expect(port.calls.at(-1)).toBe('reset');
  });

  it('marks the letter due of an introduction and un-types the last letter', () => {
    const { task, port } = built({ kind: 'introduction', key: GA, via: 'plain' });
    press(task, 'gx');
    expect(port.missed).toEqual(['x']);
    press(task, '<');
    expect(port.missed).toEqual(['x', '']);
    press(task, '<');
    expect(port.calls).toEqual(['type 1', 'reject', 'type 0']);
    press(task, '<ga');
    expect(port.calls.at(-1)).toBe('finish correct');
  });
});

describe('a typo erased at once (P16 plan, D3)', () => {
  const NA = key('な');
  const NE = key('ね');
  const NU = key('ぬ');
  const ME = key('め');
  /** Types `text`: `<` is Backspace, `!` is Esc, `~` starts the task over (a notice). */
  const press = (task: BuiltTask, text: string): void => {
    for (const char of text) {
      if (char === '<') task.run.erase();
      else if (char === '!') task.run.reveal();
      else if (char === '~') task.run.restart();
      else task.run.type(char);
    }
  };
  /** The answer a recall or a build of `asked` logs when `text` is pressed, with `view`. */
  const logged = (
    kind: 'recall' | 'build',
    asked: LearnKanaKey,
    text: string,
    view: LearnView | null,
  ) => {
    const task: SessionTask =
      kind === 'recall' ? { kind, key: asked, review: false, round: false } : { kind, key: asked };
    const { task: made, answers } = built(task, {}, view);
    press(made, text);
    const store = fakeStore('wrong');
    answers[0]?.record(store);
    return store.inputs[0];
  };
  const withNe = viewOfEvents([intro(NA), intro(NE)]);

  it.each(['recall', 'build'] as const)('な typed ne, Backspace, a is a slip in a %s', (kind) => {
    expect(logged(kind, NA, 'ne<a', withNe)).toMatchObject({
      task: kind,
      ok: false,
      misses: 1,
      wrong: null,
      hint: false,
    });
    // Without the Backspace it names ね.
    expect(logged(kind, NA, 'nea', withNe)).toMatchObject({ misses: 1, wrong: NE });
  });

  it('keeps a kana that looks like the one asked: め typed n, Backspace, me names ぬ', () => {
    const onlyNu = viewOfEvents([intro(ME), intro(NU)]);
    expect(logged('recall', ME, 'n<me', onlyNu)).toMatchObject({ misses: 1, wrong: NU });
    expect(logged('build', ME, 'n<me', onlyNu)).toMatchObject({ misses: 1, wrong: NU });
  });

  it('is an error as before after two rejected keys, a reveal or a key not erased', () => {
    expect(logged('recall', NA, 'ne<ea', withNe)).toMatchObject({ misses: 2, wrong: NE });
    expect(logged('recall', NA, 'ne<!a', withNe)).toMatchObject({ hint: true, wrong: NE });
    expect(logged('recall', NA, 'nexa', withNe)).toMatchObject({ misses: 2, wrong: NE });
  });

  it('keeps its marks when the task starts over', () => {
    expect(logged('recall', NA, 'ne<~na', withNe)).toMatchObject({ misses: 1, wrong: null });
    expect(logged('recall', NA, 'ne~e<na', withNe)).toMatchObject({ misses: 2, wrong: NE });
  });

  it('is a slip of the store in a recall and a build, which a key not erased is not', async () => {
    const clock = new Clock0();
    clock.time = 1_000_000;
    const store = await readyStore(clock, new Timers());
    store.startSession();
    learnKana(store, clock, 'ね');
    store.introduce(NA);
    const verdictOf = (kind: 'recall' | 'build', text: string): Verdict | null => {
      clock.time += 60_000;
      const task: SessionTask =
        kind === 'recall' ? { kind, key: NA, review: false, round: false } : { kind, key: NA };
      const { task: made, answers } = built(task, {}, store.view.value);
      press(made, text);
      let verdict: Verdict | null = null;
      answers[0]?.record({
        ...store,
        recordAnswer: (input) => (verdict = store.recordAnswer(input)),
      });
      return verdict;
    };
    expect(verdictOf('recall', 'ne<a')).toBe('slip');
    expect(verdictOf('build', 'ne<a')).toBe('slip');
    expect(verdictOf('recall', 'nea')).toBe('wrong');
    expect(verdictOf('build', 'nea')).toBe('wrong');
  });

  it('names ふ for ひ typed f, u (D6)', () => {
    expect(logged('recall', key('ひ'), 'fuhi', null)).toMatchObject({
      misses: 2,
      wrong: key('ふ'),
    });
  });
});
