import { describe, it, expect, vi } from 'vitest';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { loadDictionaryPart } from '@/shared/i18n';
import { canonicalFor } from '@/entities/learn';
import type { Strictness } from '../lib/prompt';
import {
  Clock0,
  Timers,
  dueLong,
  key,
  learnKana,
  readyStore,
  seededRng,
  wordsOf,
} from '../lib/test-util';
import { createLearnSession } from './session';
import type { LearnSession, TaskPort, TaskView } from './session';
import { wordLine } from './stream';

// The lines of the similar pairs are in the session's part of the dictionary.
await loadDictionaryPart('session');

type Env = Awaited<ReturnType<typeof setup>>;

async function setup(options: {
  /** The kana the learner knows; each is due for review. */
  readonly kana: readonly string[];
  readonly words: readonly string[];
  /** Words that are there once. */
  readonly rest?: readonly string[];
  readonly track?: Track;
  readonly strictness?: Strictness;
  readonly tasks?: number;
  readonly introduced?: readonly ('rule:sokuon' | 'rule:choon')[];
}) {
  const clock = new Clock0();
  const scheduler = new Timers();
  const store = await readyStore(clock, scheduler);
  for (const rule of options.introduced ?? []) store.introduce(rule);
  dueLong(...options.kana)(store, clock);
  const session = createLearnSession({
    track: options.track ?? 'hiragana',
    ...wordsOf(options.words, options.rest),
    store,
    clock,
    scheduler,
    rng: seededRng(7),
    audio: { play: vi.fn() },
    strictness: () => options.strictness ?? 'learner',
    ...(options.tasks === undefined ? {} : { tasks: options.tasks }),
  });
  return { clock, scheduler, store, session };
}

/** The rejected keys each port of `show` was told to show, in order, by its calls. */
const missedOf = new WeakMap<string[], string[]>();

/** Puts the task on screen the way the view does; the port's calls in their order. */
function show(session: LearnSession): string[] {
  const calls: string[] = [];
  const missed: string[] = [];
  missedOf.set(calls, missed);
  const port: TaskPort = {
    setMissed: (keys) => missed.push(keys),
    setBuffer: (text) => calls.push(`buffer:${text}`),
    type: (count) => calls.push(`type:${String(count)}`),
    setToken: (index) => calls.push(`token:${String(index)}`),
    reject: () => calls.push('reject'),
    finish: (result) => calls.push(`finish:${result}`),
    reset: () => calls.push('reset'),
  };
  session.attach(port);
  return calls;
}

function type(session: LearnSession, text: string): void {
  for (const char of text) session.handleIntent({ kind: 'char', char });
}

/** Answers the kana tasks right until a task of `kind` is shown. */
function until<K extends TaskView['kind']>(env: Env, kind: K): Extract<TaskView, { kind: K }> {
  const { session, scheduler, clock } = env;
  for (let guard = 0; guard < 60; guard++) {
    const task = session.task.value;
    if (task === null || session.phase.value === 'summary') break;
    if (isKind(task, kind)) return task;
    clock.time += 600;
    show(session);
    if (task.kind === 'recognition' || task.kind === 'contrast') {
      session.choose(task.options.indexOf(task.key));
    } else if (task.kind === 'script') session.choose(task.key.startsWith('hiragana:') ? 0 : 1);
    else if (task.kind === 'mismatch') session.choose(task.index);
    else if (task.kind === 'rule') type(session, task.romaji);
    else if (task.kind === 'word') type(session, task.reading);
    else if (task.kind === 'run') type(session, task.keys.map(canonicalFor).join(''));
    else if (task.kind === 'break') session.advance();
    else if (task.kind === 'place' || task.kind === 'meaning' || task.kind === 'sentence') {
      throw new Error(`a ${task.kind}`);
    } else type(session, canonicalFor(task.key));
    scheduler.drain();
    if (task.kind === 'word' || task.kind === 'run') session.advance();
  }
  throw new Error(`no ${kind} task`);
}

function isKind<K extends TaskView['kind']>(
  task: TaskView,
  kind: K,
): task is Extract<TaskView, { kind: K }> {
  return task.kind === kind;
}

const ANIMAL = ['ぬ', 'い', 'ぐ', 'る', 'み'];

/** A session at its first word, which is `text`. */
async function atWord(
  text: string,
  kana: readonly string[],
  options: Partial<Parameters<typeof setup>[0]> = {},
): Promise<Env & { readonly calls: string[] }> {
  const env = await setup({ kana, words: [text], ...options });
  env.session.start();
  expect(until(env, 'word').text).toBe(text);
  env.clock.time += 600;
  return { ...env, calls: show(env.session) };
}

describe('a word in a session (P9 plan, D21, D22; decision 163)', () => {
  it('comes after 5 kana tasks, is typed token by token and recorded after the last key', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    expect(env.session.task.value).toEqual({
      kind: 'word',
      n: 6,
      round: null,
      use: 'read',
      text: 'おいしい',
      tokens: ['お', 'い', 'し', 'い'],
      reading: 'oishii',
      particles: [],
      closing: false,
      // The mnemonics part is not loaded here (P16 plan, D9).
      mnemonics: [null, null, null, null],
    });
    type(env.session, 'oishii');
    expect(env.calls).toEqual([
      'buffer:',
      'token:1',
      'buffer:',
      'token:2',
      'buffer:s',
      'buffer:sh',
      'buffer:',
      'token:3',
      'buffer:',
      'token:4',
      'finish:correct',
    ]);
    expect(recordTokens).not.toHaveBeenCalled();
    env.scheduler.drain();
    expect(recordTokens).toHaveBeenCalledOnce();
    expect(recordTokens.mock.calls[0]?.[0]).toMatchObject({
      task: 'word',
      w: 'おいしい',
      answers: ['お', 'い', 'し', 'い'].map((kana) => ({ key: key(kana), ok: true, misses: 0 })),
    });
    // The fold has the word among the recent ones.
    expect(env.store.liveModelState()?.learner.words).toEqual(['おいしい']);
  });

  it('is a word of the selected track only', async () => {
    const env = await setup({ kana: ['お', 'い', 'し', 'イ', 'カ'], words: ['イカ'] });
    env.session.start();
    expect(() => until(env, 'word')).toThrow('no word task');
    expect(env.session.phase.value).toBe('summary');
  });

  it('waits with its meaning, which is nowhere before the answer, and goes on with Enter', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    expect(JSON.stringify(env.session.task.value)).not.toContain('meaning');
    expect(env.session.word.value).toBeNull();
    type(env.session, 'oishii');
    expect(env.session.word.value).toBeNull();
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('waiting');
    expect(env.session.word.value).toEqual({
      kind: 'word',
      marks: {},
      item: {
        id: 'w:hiragana:おいしい',
        text: 'おいしい',
        meaning: 'meaning of おいしい',
        short: 'meaning of おいしい',
        set: null,
      },
    });
    expect(env.session.feedback.value).toBeNull();
    expect(env.session.misses.value).toEqual([]);
    type(env.session, 'a');
    expect(env.session.task.value?.n).toBe(6);
    env.session.advance();
    expect(env.session.task.value?.n).toBe(7);
    expect(env.session.word.value).toBeNull();
  });

  it('shows a slip as a right answer', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    type(env.session, 'oiqshii');
    expect(env.calls).toContain('reject');
    env.scheduler.drain();
    expect(env.session.word.value).toMatchObject({ kind: 'word', marks: {} });
    expect(env.session.feedback.value).toBeNull();
    expect(env.session.misses.value).toEqual([]);
  });

  it('shows a wrong letter erased at once as a slip, though it named a kana (P16 plan, D3)', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    // `su` spells す, which does not look like し.
    type(env.session, 'oisu');
    env.session.handleIntent({ kind: 'erase' });
    type(env.session, 'hii');
    env.scheduler.drain();
    expect(recordTokens.mock.calls[0]?.[0].answers[2]).toMatchObject({
      key: key('し'),
      ok: false,
      wrong: null,
      misses: 1,
    });
    expect(recordTokens.mock.results[0]?.value).toEqual(['right', 'right', 'slip', 'right']);
    expect(env.session.word.value).toMatchObject({ kind: 'word', marks: {} });
    expect(env.session.feedback.value).toBeNull();
    expect(env.session.misses.value).toEqual([]);
  });

  it('reveals the romaji of the current kana, gone when the caret goes on', async () => {
    const env = await atWord('ぬいぐるみ', ANIMAL);
    type(env.session, 'nui');
    env.session.reveal();
    expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: 'gu', token: 2 });
    type(env.session, 'g');
    expect(env.session.notice.value.kind).toBe('revealed');
    type(env.session, 'u');
    expect(env.session.notice.value.kind).toBe('none');
    type(env.session, 'rumi');
    env.scheduler.drain();
    expect(env.session.word.value).toEqual({ kind: 'kana', key: key('ぐ') });
    expect(env.session.feedback.value?.compare).toEqual({
      yours: null,
      right: { kana: 'ぐ', romaji: 'gu' },
    });
  });

  it('after ん charges a wrong key and a reveal to the kana at the caret, not to ん', async () => {
    const env = await atWord('せんたく', ['せ', 'ん', 'た', 'く', 'い']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'sen');
    expect(env.calls.at(-1)).toBe('token:2');
    env.session.reveal();
    expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: 'ta', token: 2 });
    type(env.session, 'kataku');
    env.scheduler.drain();
    expect(recordTokens.mock.calls[0]?.[0].answers).toMatchObject([
      { key: key('せ'), ok: true },
      { key: key('ん'), ok: true, misses: 0 },
      { key: key('た'), ok: false, hint: true, misses: 2 },
      { key: key('く'), ok: true },
    ]);
  });

  it('shows ん as nn where one n does not complete it, so the word can be finished', async () => {
    const env = await atWord('ぼんやり', ['ぼ', 'ん', 'や', 'り', 'い']);
    type(env.session, 'bony');
    expect(env.calls.at(-1)).toBe('reject');
    env.session.reveal();
    expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: 'nn', token: 1 });
    type(env.session, 'nyari');
    expect(env.calls.at(-1)).toBe('finish:correct');
  });

  it.each([
    ['ぼんやり', 'learner', 'bo', 'nnyari', 'nn'],
    ['こんな', 'ime', 'ko', 'nnna', 'nn'],
    ['こんな', 'learner', 'ko', 'nna', 'n'],
  ] as const)(
    'compares a revealed ん of %s (%s) with the romaji the word takes',
    async (text, strictness, before, rest, romaji) => {
      const env = await atWord(text, [...new Set([...Array.from(text), 'い', 'か', 'き'])], {
        strictness,
      });
      type(env.session, before);
      env.session.reveal();
      type(env.session, rest);
      env.scheduler.drain();
      const right = { kana: 'ん', romaji };
      expect(env.session.feedback.value).toMatchObject({
        compare: { right },
        pair: { right },
      });
    },
  );

  it.each([
    ['learner', 'konnichiwa', 'konnichiwa', null],
    ['learner', 'konnichiha', 'konnichiwa', null],
    ['ime', 'konnnichiha', 'konnnichiwa', 'ha'],
  ] as const)(
    'takes the particle は in %s mode typed as %s, a right recall of は',
    async (strictness, typed, reading, keys) => {
      const env = await atWord('こんにちは', ['こ', 'ん', 'に', 'ち', 'は'], { strictness });
      const task = env.session.task.value;
      if (task?.kind !== 'word') throw new Error('not a word');
      expect(task.reading).toBe(reading);
      expect(task.particles).toEqual([{ kana: 'は', said: 'wa', typed: keys }]);
      const recordTokens = vi.spyOn(env.store, 'recordTokens');
      type(env.session, typed);
      expect(env.calls).not.toContain('reject');
      expect(env.calls.at(-1)).toBe('finish:correct');
      env.scheduler.drain();
      expect(recordTokens.mock.calls[0]?.[0].answers.at(-1)).toMatchObject({
        key: key('は'),
        ok: true,
        misses: 0,
      });
    },
  );

  it.each([
    ['learner', 'konnichi', 'wa'],
    ['ime', 'konnnichi', 'ha'],
  ] as const)(
    'reveals the particle は in %s mode as it can be typed',
    async (strictness, before, answer) => {
      const env = await atWord('こんにちは', ['こ', 'ん', 'に', 'ち', 'は'], { strictness });
      type(env.session, before);
      env.session.reveal();
      expect(env.session.notice.value).toEqual({ kind: 'revealed', answer, token: 4 });
      type(env.session, answer);
      expect(env.calls.at(-1)).toBe('finish:correct');
      env.scheduler.drain();
      // The kana that comes back in the round is は, which alone is `ha`.
      expect(env.session.feedback.value?.compare?.right).toEqual({ kana: 'は', romaji: 'ha' });
    },
  );

  it('names a particle once however often it stands in the line, and each kana apart', () => {
    const text = 'ははへは';
    const readingHints = [1, 2, 3].map((tokenIndex) => ({
      tokenIndex,
      learner: [tokenIndex === 2 ? 'e' : 'wa'],
    }));
    const item = { id: 'w', text, meaning: '', short: '', set: null, readingHints };
    const line = (strictness: Strictness) =>
      wordLine(text, { items: new Map([[text, item]]), strictness });
    expect(line('learner')).toMatchObject({
      readings: ['ha', 'wa', 'e', 'wa'],
      reading: 'hawaewa',
      particles: [
        { kana: 'は', said: 'wa', typed: null },
        { kana: 'へ', said: 'e', typed: null },
      ],
    });
    expect(line('ime')).toMatchObject({
      reading: 'hawaewa',
      particles: [
        { kana: 'は', said: 'wa', typed: 'ha' },
        { kana: 'へ', said: 'e', typed: 'he' },
      ],
    });
  });

  it('takes a missing n after ん for a slip in strict mode, not for another kana', async () => {
    const env = await atWord('こんな', ['こ', 'ん', 'な', 'い', 'か'], { strictness: 'ime' });
    // `konna`: `nn` is ん and な still needs its own `n`.
    type(env.session, 'konna');
    expect(env.calls.at(-1)).toBe('reject');
    type(env.session, 'na');
    env.scheduler.drain();
    expect(env.session.word.value).toMatchObject({ kind: 'word', marks: {} });
    expect(env.session.feedback.value).toBeNull();
    expect(env.store.liveModelState()?.confusions.get(key('な'))?.get(key('あ')) ?? 0).toBe(0);
  });

  it('starts over when the tab was hidden, and what was missed still names its kana', async () => {
    const env = await atWord('しろい', ['し', 'ろ', 'い', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'su');
    env.session.restart();
    expect(env.calls.at(-1)).toBe('reset');
    expect(env.session.notice.value).toEqual({ kind: 'restarted' });
    type(env.session, 'shiroi');
    env.scheduler.drain();
    expect(recordTokens.mock.calls[0]?.[0].answers[0]).toMatchObject({
      key: key('し'),
      ok: false,
      misses: 1,
      wrong: key('す'),
    });
  });

  it('is recorded when the learner leaves before the timers run', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    type(env.session, 'oishii');
    env.session.leave();
    env.scheduler.drain();
    expect(env.store.liveModelState()?.learner.words).toEqual(['おいしい']);
    expect(env.session.word.value).toBeNull();
  });
});

describe('an error in a word (decision 164, D23, Q5)', () => {
  it('compares its first wrong kana, then marks each one and promises them all', async () => {
    const env = await atWord('ぬいぐるみ', ANIMAL);
    // い typed `a` names あ; る typed `re` names れ.
    type(env.session, 'nuaiguremi');
    type(env.session, 'rumi');
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('waiting');
    expect(env.session.word.value).toEqual({ kind: 'kana', key: key('い') });
    expect(env.session.feedback.value).toMatchObject({
      compare: { yours: { kana: 'あ', romaji: 'a' }, right: { kana: 'い', romaji: 'i' } },
      pair: { kind: 'typed' },
      promise: ['い'],
    });
    expect(env.session.misses.value).toEqual([5]);

    env.session.advance();
    expect(env.session.task.value?.n).toBe(6);
    expect(env.session.word.value).toMatchObject({
      kind: 'word',
      marks: { 1: 'wrong', 3: 'wrong' },
      item: { meaning: 'meaning of ぬいぐるみ' },
    });
    expect(env.session.feedback.value).toEqual({
      compare: null,
      pair: null,
      difference: null,
      mnemonic: null,
      promise: ['い', 'る'],
    });
    env.session.advance();
    expect(env.session.task.value?.n).toBe(7);
    expect(env.session.feedback.value).toBeNull();
  });

  it('brings each wrong kana back in the round and lists them in the summary', async () => {
    const env = await atWord('ぬいぐるみ', ANIMAL, { tasks: 6 });
    type(env.session, 'nuaiguremirumi');
    env.scheduler.drain();
    env.session.advance();
    env.session.advance();
    expect(env.session.task.value).toMatchObject({
      kind: 'break',
      of: 'round',
      keys: [key('い'), key('る')],
    });
    while (env.session.phase.value !== 'summary') {
      const task = env.session.task.value;
      if (task?.kind === 'recall') {
        show(env.session);
        type(env.session, canonicalFor(task.key));
        env.scheduler.drain();
      } else env.session.advance();
    }
    expect(env.session.summary.value?.errors).toEqual([key('い'), key('る')]);
  });

  it('shows the rule of a rule error on the word, then its meaning; no kana comes back', async () => {
    const env = await atWord('もっと', ['も', 'と', 'い', 'か', 'き'], {
      introduced: ['rule:sokuon'],
    });
    // `moto`: the `o` is rejected, the second t is missing.
    type(env.session, 'mototo');
    env.scheduler.drain();
    expect(env.session.word.value).toEqual({
      kind: 'rule',
      rules: ['rule:sokuon'],
      marks: { 1: 'rule' },
    });
    expect(env.session.feedback.value?.promise).toEqual([]);
    expect(env.session.misses.value).toEqual([5]);
    env.session.advance();
    expect(env.session.word.value).toMatchObject({ kind: 'word', marks: { 1: 'rule' } });
    expect(env.session.feedback.value?.promise).toEqual([]);
    expect(env.store.liveModelState()?.rules.get('rule:sokuon')).toEqual({ errors: 1 });
    expect(env.store.liveModelState()?.items.get(key('と'))?.phase).toBe('learned');
  });

  it('shows a wrong kana, then the rule, then the word when a word has both', async () => {
    const env = await atWord('きって', ['き', 'て', 'い', 'か', 'も'], {
      introduced: ['rule:sokuon'],
    });
    // き typed `ka` names か; って without its doubling is a rule error.
    type(env.session, 'kaitette');
    env.scheduler.drain();
    const screens: unknown[] = [];
    for (let i = 0; i < 3; i++) {
      screens.push(env.session.word.value);
      env.session.advance();
    }
    expect(screens).toMatchObject([
      { kind: 'kana', key: key('き') },
      { kind: 'rule', rules: ['rule:sokuon'], marks: { 1: 'rule' } },
      { kind: 'word', marks: { 0: 'wrong', 1: 'rule' } },
    ]);
    expect(env.session.task.value?.n).toBe(7);
  });
});

describe('the closing word (decision 165)', () => {
  it('is the last task, behind a screen with the kana of the session', async () => {
    const env = await setup({ kana: ['お', 'い', 'し'], words: ['おいしい'], tasks: 4 });
    env.session.start();
    const seen: LearnKanaKey[] = [];
    for (let n = 1; n <= 3; n++) {
      const task = env.session.task.value;
      if (
        task === null ||
        task.kind === 'break' ||
        task.kind === 'word' ||
        task.kind === 'rule' ||
        task.kind === 'run' ||
        task.kind === 'meaning' ||
        task.kind === 'sentence' ||
        task.kind === 'place'
      )
        throw new Error('no kana task');
      if (!seen.includes(task.key)) seen.push(task.key);
      show(env.session);
      env.clock.time += 600;
      if (task.kind === 'recognition') env.session.choose(task.options.indexOf(task.key));
      else type(env.session, canonicalFor(task.key));
      env.scheduler.drain();
    }
    expect(env.session.task.value).toEqual({
      kind: 'break',
      n: 4,
      round: null,
      of: 'closing',
      keys: seen,
      from: null,
    });
    expect(env.session.phase.value).toBe('waiting');
    env.session.advance();
    expect(env.session.task.value).toMatchObject({ kind: 'word', n: 4, closing: true });
    show(env.session);
    type(env.session, 'oishii');
    env.scheduler.drain();
    env.session.advance();
    expect(env.session.phase.value).toBe('summary');
    expect(env.store.view.value?.stats.finished).toBe(1);
  });
});

describe('a rule introduction (D15, decision 166)', () => {
  it('shows an example before the first word that needs the rule and logs its intro', async () => {
    const env = await setup({
      kana: ['も', 'と', 'い', 'か', 'き'],
      words: ['いか'],
      rest: ['もっと'],
    });
    env.session.start();
    const task = until(env, 'rule');
    expect(task).toEqual({
      kind: 'rule',
      n: 6,
      round: null,
      key: 'rule:sokuon',
      again: false,
      text: 'もっと',
      tokens: ['も', 'っと'],
      marks: { 1: 'eye' },
      romaji: 'motto',
      letters: [2, 3],
    });
    const introduce = vi.spyOn(env.store, 'introduce');
    const calls = show(env.session);
    type(env.session, 'moxtto');
    expect(calls).toEqual([
      'type:1',
      'type:2',
      'reject',
      'type:3',
      'type:4',
      'type:5',
      'finish:correct',
    ]);
    expect(introduce).not.toHaveBeenCalled();
    env.scheduler.flush();
    expect(introduce).toHaveBeenCalledExactlyOnceWith('rule:sokuon');
    expect(env.store.liveModelState()?.rules.get('rule:sokuon')).toEqual({ errors: 0 });
    // It is an introduction: it moves on by itself.
    env.scheduler.flush();
    expect(env.session.task.value?.n).toBe(7);
  });

  it('has the romaji its keys take, not the reading of a particle (learning-sentences.md, "Particles")', async () => {
    const env = await setup({
      kana: ['て', 'こ', 'と', 'は', 'い', 'か', 'き'],
      words: ['いか'],
      rest: ['ってことは'],
      strictness: 'ime',
    });
    env.session.start();
    expect(until(env, 'rule')).toMatchObject({ text: 'ってことは', romaji: 'ttekotoha' });
    const calls = show(env.session);
    type(env.session, 'ttekotoha');
    expect(calls).not.toContain('reject');
    expect(calls.at(-1)).toBe('finish:correct');
  });

  it('marks each ー and the letter it gives', async () => {
    const env = await setup({
      track: 'katakana',
      kana: ['コ', 'ヒ', 'イ', 'カ', 'キ'],
      words: ['イカ'],
      rest: ['コーヒー'],
    });
    env.session.start();
    expect(until(env, 'rule')).toMatchObject({
      key: 'rule:choon',
      tokens: ['コ', 'ー', 'ヒ', 'ー'],
      marks: { 1: 'eye', 3: 'eye' },
      romaji: 'ko-hi-',
      letters: [2, 5],
    });
  });

  it('comes again after two errors in a row', async () => {
    const clock = new Clock0();
    const scheduler = new Timers();
    const store = await readyStore(clock, scheduler);
    store.introduce('rule:sokuon');
    for (const kana of ['も', 'と', 'い', 'か', 'き']) learnKana(store, clock, kana);
    for (let i = 0; i < 2; i++) {
      clock.time += 1000;
      store.recordTokens({
        task: 'word',
        w: 'いっか',
        answers: [
          { key: 'rule:sokuon', ok: false, hint: false, wrong: null, misses: 1, keystrokes: [] },
        ],
      });
    }
    clock.time += 30 * 86_400_000;
    const session = createLearnSession({
      track: 'hiragana',
      ...wordsOf(['いか'], ['もっと']),
      store,
      clock,
      scheduler,
      rng: seededRng(7),
      audio: { play: vi.fn() },
      strictness: () => 'learner',
    });
    session.start();
    expect(until({ clock, scheduler, store, session }, 'rule')).toMatchObject({ again: true });
  });
});

describe('the fluency run (D16, D25, decision 173)', () => {
  const KANA = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ'];

  /** A session whose learner knows 10 accurate kana, at its run. */
  async function atRun() {
    const clock = new Clock0();
    const scheduler = new Timers();
    const store = await readyStore(clock, scheduler);
    KANA.forEach((kana) => {
      learnKana(store, clock, kana);
    });
    const session = createLearnSession({
      track: 'hiragana',
      ...wordsOf([]),
      store,
      clock,
      scheduler,
      rng: seededRng(7),
      audio: { play: vi.fn() },
      strictness: () => 'learner',
    });
    const env = { clock, scheduler, store, session };
    session.start();
    const task = until(env, 'run');
    clock.time += 600;
    return { ...env, task, calls: show(session) };
  }

  it('takes a rejected key of a run away on a reveal, which is for the kana at the caret (D7, D8)', async () => {
    const env = await atRun();
    const [first, second] = env.task.keys;
    if (first === undefined || second === undefined) throw new Error('a short run');
    type(env.session, `${canonicalFor(first)}q`);
    expect(env.session.rejected.value).toBe(true);
    env.session.reveal();
    expect(env.session.rejected.value).toBe(false);
    expect(env.session.notice.value).toEqual({
      kind: 'revealed',
      answer: canonicalFor(second),
      token: 1,
    });
    expect(env.task.mnemonics).toHaveLength(env.task.tokens.length);
  });

  it('comes at the 15th task as the slowest accurate kana, one token each', async () => {
    const { task } = await atRun();
    expect(task.n).toBe(15);
    expect(task.keys.length).toBe(task.tokens.length);
    expect(task.keys.length).toBeLessThanOrEqual(12);
    expect(task.keys.length).toBeGreaterThanOrEqual(8);
    expect(task.tokens).toEqual(task.keys.map((each) => each.slice(each.indexOf(':') + 1)));
  });

  it('is recorded as one fluency event per kana after the last key, and ends with Enter', async () => {
    const env = await atRun();
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, env.task.keys.map(canonicalFor).join(''));
    expect(env.calls.at(-1)).toBe('finish:correct');
    expect(recordTokens).not.toHaveBeenCalled();
    env.scheduler.drain();
    expect(recordTokens).toHaveBeenCalledOnce();
    expect(recordTokens.mock.calls[0]?.[0]).toMatchObject({ task: 'fluency', w: null });
    expect(recordTokens.mock.calls[0]?.[0].answers.map((answer) => answer.key)).toEqual(
      env.task.keys,
    );
    // The end waits for Enter: `done`, no error, nothing to promise.
    expect(env.session.phase.value).toBe('waiting');
    expect(env.session.word.value).toEqual({ kind: 'run', marks: {} });
    expect(env.session.feedback.value).toEqual({
      compare: null,
      pair: null,
      difference: null,
      mnemonic: null,
      line: { kind: 'run', miss: null },
      promise: [],
    });
    expect(env.session.misses.value).toEqual([]);
    const n = env.session.task.value?.n;
    env.session.advance();
    expect(env.session.task.value?.n).toBe((n ?? 0) + 1);
  });

  it('marks a wrong kana, shows its pair and promises it for the round', async () => {
    const env = await atRun();
    const [first] = env.task.keys;
    if (first === undefined) throw new Error('empty run');
    // Two keys no kana is spelled with (one would be a slip), then the run goes on right.
    type(env.session, 'zz');
    type(env.session, env.task.keys.map(canonicalFor).join(''));
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('waiting');
    expect(env.session.misses.value).toContain(14);
    const feedback = env.session.feedback.value;
    expect(feedback?.promise).toEqual([first.slice(first.indexOf(':') + 1)]);
    expect(feedback?.line).toMatchObject({
      kind: 'run',
      miss: { yours: null, right: { kana: first.slice(first.indexOf(':') + 1) } },
    });
    expect(env.session.word.value).toMatchObject({ kind: 'run', marks: { 0: 'wrong' } });
  });
});

describe('the rejected keys on screen and Backspace in a word (decision 205)', () => {
  const erase = (session: LearnSession, times = 1): void => {
    for (let i = 0; i < times; i++) session.handleIntent({ kind: 'erase' });
  };

  it('takes the rejected keys away, then the letters the kana at the caret has not made', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'oishx');
    expect(missedOf.get(env.calls)).toEqual(['x']);
    erase(env.session);
    expect(missedOf.get(env.calls)).toEqual(['x', '']);
    erase(env.session);
    expect(env.calls.at(-1)).toBe('buffer:s');
    erase(env.session);
    expect(env.calls.at(-1)).toBe('buffer:');
    // い is typed in full: Backspace stops at it.
    const before = env.calls.length;
    erase(env.session, 2);
    expect(env.calls).toHaveLength(before);
    type(env.session, 'shii');
    expect(env.calls.at(-1)).toBe('finish:correct');
    env.scheduler.drain();
    const answers = recordTokens.mock.calls[0]?.[0].answers ?? [];
    expect(answers).toMatchObject([
      { key: key('お'), ok: true },
      { key: key('い'), ok: true },
      // The rejected `x` stays an error; the Backspaces are none.
      { key: key('し'), ok: false, misses: 1 },
      { key: key('い'), ok: true },
    ]);
    // The erased `s` and `h` are gone; each Backspace stays as a break of the intervals.
    expect(answers[2]?.keystrokes.map((stroke) => stroke.accepted)).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  it('takes one rejected key a press; erased one by one, two keys are still no typo (P16 plan, D8)', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'oixq');
    erase(env.session);
    expect(missedOf.get(env.calls)?.slice(-1)).toEqual(['x']);
    // One key back on screen: Enter still shows the answer (D7).
    expect(env.session.rejected.value).toBe(true);
    erase(env.session);
    expect(missedOf.get(env.calls)?.slice(-1)).toEqual(['']);
    expect(env.session.rejected.value).toBe(false);
    type(env.session, 'shii');
    env.scheduler.drain();
    expect(recordTokens.mock.calls[0]?.[0].answers[2]).toMatchObject({
      key: key('し'),
      ok: false,
      misses: 2,
    });
  });

  it('takes every rejected key away on a reveal; they stay errors (D8)', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'oixq');
    expect(env.session.rejected.value).toBe(true);
    env.session.reveal();
    expect(missedOf.get(env.calls)?.at(-1)).toBe('');
    expect(env.session.rejected.value).toBe(false);
    expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: 'shi', token: 2 });
    type(env.session, 'shii');
    env.scheduler.drain();
    expect(recordTokens.mock.calls[0]?.[0].answers[2]).toMatchObject({
      ok: false,
      hint: true,
      misses: 2,
    });
  });

  it('names the kana a miss named when it was typed, though its letters were erased after', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    // `su` is す, as a recall of し typed `su` names it. Two rejected keys are no typo (P16 plan, D3),
    // and Backspace takes them one a press before the `s` (D8).
    type(env.session, 'oisuu');
    erase(env.session, 2);
    expect(missedOf.get(env.calls)?.slice(-2)).toEqual(['u', '']);
    erase(env.session, 1);
    expect(env.calls.at(-1)).toBe('buffer:');
    type(env.session, 'shii');
    env.scheduler.drain();
    expect(recordTokens.mock.calls[0]?.[0].answers[2]).toMatchObject({
      key: key('し'),
      ok: false,
      wrong: key('す'),
      misses: 2,
    });
  });

  it('keeps a ん that is shown, and erases only the letter after it', async () => {
    const env = await atWord('せんたく', ['せ', 'ん', 'た', 'く', 'い']);
    type(env.session, 'sent');
    expect(env.calls.at(-1)).toBe('buffer:t');
    erase(env.session, 3);
    expect(env.calls.at(-1)).toBe('buffer:');
    expect(env.calls.filter((call) => call.startsWith('token:')).at(-1)).toBe('token:2');
    type(env.session, 'taku');
    expect(env.calls.at(-1)).toBe('finish:correct');
  });

  it('records a second Esc on the same kana as nothing more', async () => {
    const env = await atWord('ぬいぐるみ', ANIMAL);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'nui');
    env.session.reveal();
    env.session.reveal();
    expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: 'gu', token: 2 });
    type(env.session, 'gurumi');
    env.scheduler.drain();
    const gu = recordTokens.mock.calls[0]?.[0].answers[2];
    expect(gu).toMatchObject({ key: key('ぐ'), ok: false, hint: true, misses: 0 });
    expect(gu?.keystrokes.filter((stroke) => !stroke.accepted)).toHaveLength(1);
  });

  it('counts Esc on a ー once, also after the tab was hidden', async () => {
    // A ー is a token of its own, whose every reveal is an error of the rule.
    const env = await atWord('コーヒー', ['コ', 'ヒ', 'イ', 'カ', 'キ'], {
      track: 'katakana',
      introduced: ['rule:choon'],
    });
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'ko');
    env.session.reveal();
    env.session.restart();
    type(env.session, 'ko');
    env.session.reveal();
    type(env.session, '-hi-');
    env.scheduler.drain();
    const answers = recordTokens.mock.calls[0]?.[0].answers ?? [];
    expect(answers.filter((answer) => answer.key === 'rule:choon')).toMatchObject([
      { ok: false, misses: 1 },
      { ok: true, misses: 0 },
    ]);
  });

  it('starts over without the Backspaces when the tab was hidden', async () => {
    const env = await atWord('おいしい', ['お', 'い', 'し', 'か', 'き']);
    const recordTokens = vi.spyOn(env.store, 'recordTokens');
    type(env.session, 'oix');
    erase(env.session);
    env.session.restart();
    expect(env.calls.at(-1)).toBe('reset');
    type(env.session, 'oishii');
    env.scheduler.drain();
    const shi = recordTokens.mock.calls[0]?.[0].answers[2];
    expect(shi).toMatchObject({ key: key('し'), ok: false, misses: 1 });
    expect(shi?.keystrokes.filter((stroke) => !stroke.accepted)).toHaveLength(1);
  });
});
