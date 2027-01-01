import { originOf } from '@nekotype/engine';
import { describe, it, expect } from 'vitest';
import { signal } from '@preact/signals';
import { wordEntry } from '@nekotype/model/session';
import type { SessionTask } from '@nekotype/model/session';
import type { LearnView, Verdict } from '@nekotype/model';
import { loadDictionaryPart } from '@/shared/i18n';
import type { AnswerInput } from '@/entities/learn';
import { Clock0, intro, key, seededRng, viewOfEvents, wordsOf } from '../lib/test-util';
import { choiceTask } from './choice';
import type { Answered, BuiltTask, Judged, SessionStore, TaskContext, TaskPort } from './session';

// The strings of the lines are in the session's part of the dictionary.
await loadDictionaryPart('session');

const port: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};

/** A store that keeps the answers it is given and judges them as the model does. */
function fakeStore(verdict: Verdict): SessionStore & { readonly inputs: AnswerInput[] } {
  const inputs: AnswerInput[] = [];
  return {
    inputs,
    view: signal(null),
    liveModelState: () => null,
    stats: () => null,
    startSession: () => undefined,
    startWords: () => undefined,
    endSession: () => undefined,
    introduce: () => undefined,
    recordAnswer: (input) => {
      inputs.push(input);
      return input.ok ? 'right' : verdict;
    },
    recordTokens: () => null,
    recordMeaning: () => undefined,
  };
}

/** A task built on a clock, with the answer it gives caught: `record` plays the deferred part. */
function built(
  task: SessionTask,
  view: LearnView | null = null,
  items: TaskContext['items'] = new Map(),
): {
  readonly task: BuiltTask;
  readonly clock: Clock0;
  readonly answers: Answered[];
} {
  const clock = new Clock0();
  const answers: Answered[] = [];
  const ctx: TaskContext = {
    n: 3,
    round: null,
    clock,
    rng: seededRng(5),
    strictness: 'learner',
    view,
    items,
    origins: {},
    originOf,
    clearReveal: () => undefined,
    answered: (answer) => answers.push(answer),
  };
  const made = choiceTask(task, ctx);
  if (made === null) throw new Error('not a choice');
  made.run.attach(port);
  return { task: made, clock, answers };
}

function settle(answers: readonly Answered[], store: SessionStore): Judged {
  const [answer] = answers;
  if (answer === undefined) throw new Error('not answered');
  return answer.record(store);
}

const NU = key('ぬ');
const ME = key('め');
const SHI = key('し');
const CHI = key('ち');
const RI = key('り');
const KATA_RI = key('リ');

describe('contrast (P9 plan, D24; decision 168)', () => {
  const plan: SessionTask = {
    kind: 'contrast',
    key: NU,
    options: [NU, ME, key('ね')],
    alt: ME,
  };

  it('shows the plan’s options, shuffled with the session’s rng, and the romaji of the kana', () => {
    const { task } = built(plan);
    if (task.view.kind !== 'contrast') throw new Error('not a contrast');
    expect(task.view.romaji).toBe('nu');
    expect([...task.view.options].sort()).toEqual([NU, ME, key('ね')].sort());
    expect(task.view.n).toBe(3);
  });

  it('logs a right pick with the plan’s `alt`, in the time from the screen', () => {
    const { task, clock, answers } = built(plan);
    if (task.view.kind !== 'contrast') throw new Error('not a contrast');
    clock.time += 1200;
    task.run.choose(task.view.options.indexOf(NU));
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs).toEqual([
      {
        task: 'contrast',
        key: NU,
        ok: true,
        ms: 1200,
        hint: false,
        wrong: null,
        alt: ME,
        misses: 0,
      },
    ]);
    expect(judged).toMatchObject({ held: false, miss: false, wrong: [], error: null, mixup: null });
    expect(judged.choice).toEqual({
      index: task.view.options.indexOf(NU),
      right: task.view.options.indexOf(NU),
      correct: true,
    });
  });

  it('logs a wrong pick as the option chosen, waits, and shows the pair', () => {
    const { task, answers } = built(plan);
    if (task.view.kind !== 'contrast') throw new Error('not a contrast');
    const picked = task.view.options.indexOf(key('ね'));
    task.run.choose(picked);
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs[0]).toMatchObject({
      task: 'contrast',
      ok: false,
      wrong: key('ね'),
      alt: ME,
    });
    expect(judged).toMatchObject({
      held: true,
      miss: true,
      wrong: [NU],
      mixup: { key: NU, chosen: key('ね') },
    });
    expect(judged.error?.pair).toMatchObject({ kind: 'chosen' });
  });

  it('takes one pick, and none outside its options', () => {
    const { task, answers } = built(plan);
    task.run.choose(3);
    task.run.choose(-1);
    expect(answers).toHaveLength(0);
    task.run.choose(0);
    task.run.choose(1);
    expect(answers).toHaveLength(1);
  });
});

describe('hiragana or katakana? (decision 172)', () => {
  it('shows the kana, and `1` is hiragana, `2` katakana', () => {
    const { task, answers } = built({ kind: 'script', key: KATA_RI });
    expect(task.view).toMatchObject({ kind: 'script', kana: 'リ' });
    task.run.choose(1);
    const store = fakeStore('slip');
    const judged = settle(answers, store);
    expect(store.inputs).toEqual([
      {
        task: 'script',
        key: KATA_RI,
        ok: true,
        ms: 0,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
      },
    ]);
    expect(judged.choice).toEqual({ index: 1, right: 1, correct: true });
    expect(judged.held).toBe(false);
  });

  it('logs the wrong script with no kana named, holds, and says what the kana is', () => {
    const { task, answers } = built({ kind: 'script', key: KATA_RI });
    task.run.choose(0);
    const store = fakeStore('slip');
    const judged = settle(answers, store);
    expect(store.inputs[0]).toMatchObject({ task: 'script', ok: false, wrong: null, alt: null });
    // Nothing is graded: the verdict is a slip, so no tick turns `miss` and no round is owed.
    expect(judged).toMatchObject({ held: true, miss: false, wrong: [], mixup: null });
    expect(judged.choice).toEqual({ index: 0, right: 1, correct: false });
    expect(judged.error).toMatchObject({
      pair: null,
      line: { kind: 'script', script: 'katakana', kana: 'リ', twin: 'り' },
    });
  });

  it('knows hiragana’s twin the other way round', () => {
    const { task, answers } = built({ kind: 'script', key: RI });
    task.run.choose(1);
    const judged = settle(answers, fakeStore('slip'));
    expect(judged.error?.line).toEqual({
      kind: 'script',
      script: 'hiragana',
      kana: 'り',
      twin: 'リ',
    });
  });
});

describe('find the error (decision 171)', () => {
  const word = wordEntry('しんぶん');
  if (word === null) throw new Error('no word');
  const plan: SessionTask = { kind: 'mismatch', key: SHI, alt: CHI, word, index: 0 };

  it('has a card per kana, the odd one under the romaji of `alt`', () => {
    const { task } = built(plan);
    expect(task.view).toMatchObject({
      kind: 'mismatch',
      key: SHI,
      text: 'しんぶん',
      index: 0,
      romaji: ['chi', 'n', 'bu', 'n'],
    });
  });

  it('is asked as a recall in a word with a particle, whose は may be `ha` or `wa`', () => {
    const { items, words } = wordsOf(['こんにちは']);
    const [hello] = words;
    if (hello === undefined) throw new Error('no word');
    const task: SessionTask = { ...plan, key: CHI, alt: SHI, word: hello, index: 3 };
    expect(built(task, null, items).task.view).toMatchObject({ kind: 'recall', key: CHI });
  });

  it('is right at `index` only, and logs `alt` with no kana picked', () => {
    const { task, clock, answers } = built(plan);
    clock.time += 900;
    task.run.choose(0);
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs).toEqual([
      {
        task: 'mismatch',
        key: SHI,
        ok: true,
        ms: 900,
        hint: false,
        wrong: null,
        alt: CHI,
        misses: 0,
      },
    ]);
    expect(judged).toMatchObject({ held: false, miss: false, error: null });
    expect(judged.choice).toEqual({ index: 0, right: 0, correct: true });
  });

  it('logs the kana picked when it is not the odd one, holds, and states the correction', () => {
    const { task, answers } = built(plan);
    task.run.choose(2);
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs[0]).toMatchObject({
      task: 'mismatch',
      ok: false,
      wrong: key('ぶ'),
      alt: CHI,
    });
    expect(judged).toMatchObject({
      held: true,
      miss: true,
      wrong: [SHI],
      mixup: { key: SHI, chosen: key('ぶ') },
    });
    expect(judged.choice).toEqual({ index: 2, right: 0, correct: false });
    expect(judged.error).toMatchObject({
      pair: null,
      line: { kind: 'mismatch', kana: 'し', wrong: 'chi', right: 'shi' },
    });
  });

  it('names no kana when the pick is another card of the odd kana itself', () => {
    const twice = wordEntry('しんし');
    if (twice === null) throw new Error('no word');
    const { task, answers } = built({
      kind: 'mismatch',
      key: SHI,
      alt: CHI,
      word: twice,
      index: 0,
    });
    task.run.choose(2);
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs[0]).toMatchObject({ ok: false, wrong: null });
    expect(judged.mixup).toBeNull();
  });

  it('takes the numbers up to the word’s kana: five does nothing in a word of four', () => {
    const { task, answers } = built(plan);
    task.run.choose(4);
    expect(answers).toHaveLength(0);
    task.run.choose(3);
    expect(answers).toHaveLength(1);
  });
});

describe('the sound of a choice (learning-sound.md, "What is heard in a session")', () => {
  const katakana = ['カ', 'キ', 'ク', 'ケ', 'コ'].map((kana) => key(kana));
  const view = viewOfEvents(
    [...katakana, NU, ME, SHI, CHI].map((each, i) => intro(each, { at: 1000 * (i + 1) })),
  );
  const word = wordEntry('しち');
  if (word === null) throw new Error('no word');

  it.each<[SessionTask]>([
    [{ kind: 'recognition', key: NU }],
    [{ kind: 'contrast', key: NU, options: [NU, ME, SHI], alt: ME }],
    [{ kind: 'transfer', key: key('カ'), from: key('か') }],
    [{ kind: 'script', key: KATA_RI }],
    [{ kind: 'mismatch', key: SHI, alt: CHI, word, index: 0 }],
  ])('is the kana asked, whichever card is chosen: $kind', (plan) => {
    for (const index of [0, 1]) {
      const { task, answers } = built(plan, view);
      expect(task.view.kind).toBe(plan.kind);
      expect(task.sound).toBeUndefined();
      task.run.choose(index);
      expect(answers[0]?.key).toBe('key' in plan ? plan.key : null);
    }
  });

  it.each([
    [1500, 1380],
    // Answered before its sound started.
    [100, 0],
  ])('that starts 120 ms later is timed from its start: after %i ms it took %i', (after, took) => {
    const { task, answers, clock } = built({ kind: 'recognition', key: NU }, view);
    task.run.attach(port, 120);
    clock.time += after;
    task.run.choose(0);
    const store = fakeStore('right');
    settle(answers, store);
    expect(store.inputs[0]).toMatchObject({ ms: took });
  });
});

describe('the kinds that are not choices', () => {
  it('are left to the other mechanics', () => {
    const clock = new Clock0();
    const ctx: TaskContext = {
      n: 1,
      round: null,
      clock,
      rng: seededRng(1),
      strictness: 'learner',
      view: null,
      items: new Map(),
      origins: {},
      originOf,
      clearReveal: () => undefined,
      answered: () => undefined,
    };
    expect(choiceTask({ kind: 'recall', key: NU, review: false, round: false }, ctx)).toBeNull();
    expect(choiceTask({ kind: 'build', key: NU }, ctx)).toBeNull();
  });
});

describe('a choice the view cannot fill', () => {
  it('asks a recognition as a recall when fewer than three introduced kana can stand beside it', () => {
    const { task } = built({ kind: 'recognition', key: NU });
    expect(task.view).toMatchObject({ kind: 'recall', key: NU });
  });

  it('asks a transfer as a recall of the katakana when fewer than three katakana are introduced', () => {
    const katakana = ['カ', 'キ', 'ク'].map((kana) => key(kana));
    const view = viewOfEvents(katakana.map((each, i) => intro(each, { at: 1000 * (i + 1) })));
    const { task } = built({ kind: 'transfer', key: key('カ'), from: key('か') }, view);
    expect(task.view).toMatchObject({ kind: 'recall', key: key('カ') });
  });
});

describe('transfer (P9 plan, D24; decision 169)', () => {
  const KA = key('か');
  const KATA_KA = key('カ');
  const plan: SessionTask = { kind: 'transfer', key: KATA_KA, from: KA };
  // The options are introduced katakana: the plan gives a transfer only with three besides カ.
  const katakana = ['カ', 'キ', 'ク', 'ケ', 'コ'].map((kana) => key(kana));
  const view = viewOfEvents(katakana.map((each, i) => intro(each, { at: 1000 * (i + 1) })));

  it('shows the hiragana as the prompt and four katakana with the answer among them', () => {
    const { task } = built(plan, view);
    if (task.view.kind !== 'transfer') throw new Error('not a transfer');
    expect(task.view.from).toBe(KA);
    expect(task.view.options).toHaveLength(4);
    expect(task.view.options).toContain(KATA_KA);
    expect(task.view.options.every((option) => katakana.includes(option))).toBe(true);
  });

  it('logs a right pick as a transfer, timed from the screen', () => {
    const { task, clock, answers } = built(plan, view);
    if (task.view.kind !== 'transfer') throw new Error('not a transfer');
    clock.time += 900;
    task.run.choose(task.view.options.indexOf(KATA_KA));
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs).toEqual([
      {
        task: 'transfer',
        key: KATA_KA,
        ok: true,
        ms: 900,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
      },
    ]);
    expect(judged).toMatchObject({ held: false, miss: false, wrong: [], error: null });
  });

  it('logs a wrong pick, keeps the marks and says what the hiragana is in katakana', () => {
    const { task, answers } = built(plan, view);
    if (task.view.kind !== 'transfer') throw new Error('not a transfer');
    const other = task.view.options.find((option) => option !== KATA_KA);
    if (other === undefined) throw new Error('one option only');
    task.run.choose(task.view.options.indexOf(other));
    const store = fakeStore('wrong');
    const judged = settle(answers, store);
    expect(store.inputs[0]).toMatchObject({ task: 'transfer', ok: false, wrong: other });
    expect(judged).toMatchObject({ held: true, miss: true, wrong: [KATA_KA] });
    expect(judged.choice?.correct).toBe(false);
    expect(judged.error?.line).toMatchObject({
      kind: 'transfer',
      yours: { kana: other.slice('katakana:'.length) },
      from: { kana: 'か', romaji: 'ka' },
      right: 'カ',
    });
    expect(judged.error?.pair).toBeNull();
    expect(judged.mixup).toEqual({ key: KATA_KA, chosen: other });
  });
});

describe('a task by ear (learning-sound.md, "Listening")', () => {
  const plan: SessionTask = { kind: 'listening', key: SHI };
  const introduced = (...kana: string[]): LearnView =>
    viewOfEvents(kana.map((each, at) => intro(key(each), { at: at + 1 })));

  it('is heard when it is shown, and holds four kana and no romaji', () => {
    const { task } = built(plan, introduced('あ', 'い', 'し', 'ち', 'ぬ'));
    expect(task.sound).toBe(SHI);
    expect(Object.keys(task.view).sort()).toEqual(['key', 'kind', 'n', 'options', 'round']);
    expect(task.view).toMatchObject({ kind: 'listening', key: SHI, n: 3 });
  });

  it('plays nothing more after a right pick, and the right kana after a wrong one', () => {
    for (const right of [true, false]) {
      const { task, answers } = built(plan, introduced('あ', 'い', 'し', 'ち', 'ぬ'));
      if (task.view.kind !== 'listening') throw new Error('not by ear');
      const { options } = task.view;
      task.run.choose(right ? options.indexOf(SHI) : options.findIndex((each) => each !== SHI));
      expect(answers[0]?.key).toBe(right ? null : SHI);
      expect(settle(answers, fakeStore('wrong'))).toMatchObject({ held: !right, miss: !right });
    }
  });

  it('names the difference of a similar pair after a wrong pick', () => {
    const { task, answers } = built(
      { kind: 'listening', key: NU },
      introduced('あ', 'い', 'ぬ', 'め'),
    );
    if (task.view.kind !== 'listening') throw new Error('not by ear');
    task.run.choose(task.view.options.indexOf(ME));
    const judged = settle(answers, fakeStore('wrong'));
    expect(judged.error?.difference).not.toBeNull();
    expect(judged.mixup).toEqual({ key: NU, chosen: ME });
  });

  it('is a recall when too few sounds are introduced', () => {
    const { task } = built(
      { kind: 'listening', key: key('お') },
      introduced('お', 'を', 'あ', 'い'),
    );
    expect(task.view.kind).toBe('recall');
    expect(task.sound).toBeUndefined();
  });
});
