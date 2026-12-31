// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { wordEntry } from '@nekotype/model/session';
import type { WordEntry } from '@nekotype/model/session';
import { canonicalFor } from '@/entities/learn';
import type { Sentence } from '@/entities/prompt';
import { createMemoryDb, onSyncRequest, recordWrites } from '@/shared/lib';
import { MEANING_GUARD_MS, READ_WORDS } from '../lib/constants';
import type { Strictness } from '../lib/prompt';
import { clearReadIds, readIds } from '../lib/read-sentences';
import {
  Clock0,
  Timers,
  key,
  learnKana,
  noWords,
  readyStore,
  seededRng,
  fakeSound,
} from '../lib/test-util';
import { createSentenceKit } from './sentences';
import { createLearnSession } from './session';
import type { LearnSession, TaskPort, TaskView } from './session';

const KANA = Array.from('あいうえおか');

/** 30 words of two kana. */
const WORDS: readonly WordEntry[] = KANA.flatMap((a) =>
  KANA.flatMap((b) => {
    const entry = a === b ? null : wordEntry(a + b);
    return entry === null ? [] : [entry];
  }),
);

const sentence = (
  id: number,
  text: string,
  hint?: readonly [tokenIndex: number, said: string],
): Sentence => ({
  id,
  text,
  words: [],
  readingHints: hint === undefined ? [] : [{ tokenIndex: hint[0], learner: [hint[1]] }],
  forms: [],
  translation: { en: `translation ${String(id)}`, ru: `перевод ${String(id)}` },
  note: null,
  author: 'someone',
  translators: {},
});

const GOOD = sentence(1, 'いい？');
const THIS = sentence(2, 'これは いい。', [2, 'wa']);
const THERE = sentence(3, 'あっちへ いこう！', [2, 'e']);
const SURE = sentence(4, 'もちろん、 いいよ。');
const LOVE = sentence(5, 'あいを かう。', [2, 'o']);

const noPort: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};

async function setup(strictness: Strictness = 'learner') {
  const clock = new Clock0();
  const timers = new Timers();
  const db = createMemoryDb();
  const writes = recordWrites(db);
  const store = await readyStore(clock, timers, db);
  store.startSession();
  for (const kana of KANA) learnKana(store, clock, kana);
  store.endSession();
  timers.drain();
  await store.flush();
  const session = createLearnSession({
    track: 'hiragana',
    ...noWords,
    store,
    clock,
    scheduler: timers,
    rng: seededRng(5),
    ...fakeSound(),
    strictness: () => strictness,
  });
  return { clock, timers, db, writes, store, session };
}

type Env = Awaited<ReturnType<typeof setup>>;
type SentenceView = Extract<TaskView, { kind: 'sentence' }>;

/** Starts a reading and goes past the screen before its first sentence. */
const start = ({ session }: Env, sentences: readonly Sentence[], words = 0): void => {
  session.startReading(WORDS.slice(0, words), createSentenceKit(sentences));
  session.advance();
};

function shown(session: LearnSession): SentenceView {
  const task = session.task.value;
  if (task?.kind !== 'sentence') throw new Error(`a ${String(task?.kind)}, not a sentence`);
  return task;
}

function type(session: LearnSession, keys: string): void {
  for (const char of keys) session.handleIntent({ kind: 'char', char });
}

/** Attaches the line on screen and types it, after the keys of `before`; its record has run. */
function typeLine({ session, timers, clock }: Env, before = ''): void {
  const { line } = shown(session);
  session.attach(noPort);
  clock.time += 900;
  type(session, before);
  const typed = new Map(line.particles.map(({ kana, typed: keys }) => [kana, keys]));
  line.readings.forEach((reading, i) => {
    type(session, typed.get(line.tokens[i] ?? '') ?? reading);
  });
  timers.flush();
}

/** From the recall to the translation, which is on screen. */
function toAnswer({ session, clock }: Env): void {
  expect(session.word.value?.kind).toBe('recall');
  clock.time += MEANING_GUARD_MS;
  session.advance();
  expect(shown(session).step).toBe('answer');
  session.attach(noPort);
  clock.time += MEANING_GUARD_MS;
}

/** The whole sentence on screen: `got it`, or `not yet`. */
function readSentence(env: Env, clear = true, before = ''): void {
  typeLine(env, before);
  toAnswer(env);
  env.session.choose(clear ? 1 : 0);
  env.timers.flush();
}

/** The word on screen, after the keys of `before`, with its screens. */
function readWord({ session, timers, clock }: Env, before = ''): void {
  const task = session.task.value;
  if (task?.kind !== 'word') throw new Error(`a ${String(task?.kind)}, not a word`);
  session.attach(noPort);
  clock.time += 900;
  type(session, before + task.reading);
  timers.flush();
  while (session.phase.value === 'waiting' && session.task.value === task) session.advance();
}

const readNow = (): readonly number[] => [...readIds()];

beforeEach(() => {
  clearReadIds();
});

describe('the screen before the first sentence (P15 plan, D17; decision 258)', () => {
  const INTRO = { kind: 'break', of: 'sentences', n: 0, round: null, keys: [] };

  it('opens every reading with sentences, takes no task and no tick, and goes on at once', async () => {
    const env = await setup();
    const { session, timers } = env;
    for (let reading = 0; reading < 2; reading++) {
      session.startReading(WORDS.slice(0, 3), createSentenceKit([GOOD]));
      expect(session.task.value).toMatchObject(INTRO);
      expect(session.phase.value).toBe('waiting');
      expect(session.total).toBe(4);
      expect(session.misses.value).toEqual([]);
      expect(timers.tasks.size).toBe(0);
      // It is not guarded: the first press goes on.
      session.advance();
      expect(shown(session)).toMatchObject({ n: 1, step: 'type' });
    }
  });

  it('is not there in a reading of words alone', async () => {
    const env = await setup();
    env.session.startReading(WORDS.slice(0, 3));
    expect(env.session.task.value).toMatchObject({ kind: 'word', n: 1 });
  });

  it('leaves no end when the reading is left on it', async () => {
    const env = await setup();
    env.session.startReading(WORDS.slice(0, 3), createSentenceKit([GOOD]));
    env.session.leave();
    expect(env.session.phase.value).toBe('idle');
    expect(env.session.read.value).toBeNull();
  });
});

describe('the steps of a sentence (P15 plan, D10)', () => {
  it('types the line, recalls and answers under one number, and goes on at once', async () => {
    const env = await setup();
    const { session, clock, timers } = env;
    start(env, [THIS, GOOD], 3);
    expect(session.total).toBe(5);
    expect(shown(session)).toMatchObject({ n: 1, round: null, step: 'type', marks: {} });
    expect(shown(session).line.tokens.join('')).toBe(THIS.text);

    typeLine(env);
    expect(session.phase.value).toBe('waiting');
    expect(session.word.value).toEqual({ kind: 'recall', marks: {} });
    expect(session.feedback.value).toBeNull();
    clock.time += MEANING_GUARD_MS;
    session.advance();
    expect(shown(session)).toMatchObject({ n: 1, step: 'answer', marks: {}, sentence: THIS });
    expect(session.word.value).toBeNull();
    session.attach(noPort);
    clock.time += MEANING_GUARD_MS;
    session.choose(1);
    // The key handler writes nothing: the list waits for the deferred record.
    expect(readNow()).toEqual([]);
    timers.flush();
    expect(readNow()).toEqual([THIS.id]);
    // One flush: the record alone, with no pause after it.
    expect(shown(session)).toMatchObject({ n: 2, step: 'type', sentence: GOOD });
    expect(session.misses.value).toEqual([]);
  });

  it('holds steps 2 and 3 for their first 400 ms', async () => {
    const env = await setup();
    const { session, clock, timers } = env;
    start(env, [GOOD, THIS]);
    typeLine(env);
    clock.time += MEANING_GUARD_MS - 1;
    session.advance();
    expect(session.word.value?.kind).toBe('recall');
    clock.time += 1;
    session.advance();
    expect(shown(session).step).toBe('answer');

    session.attach(noPort);
    clock.time += MEANING_GUARD_MS - 1;
    session.choose(1);
    timers.flush();
    expect(shown(session)).toMatchObject({ n: 1, step: 'answer' });
    clock.time += 1;
    session.choose(1);
    timers.flush();
    expect(shown(session).n).toBe(2);
  });

  it('keeps an early press of the recall and acts on it once, when the 400 ms end', async () => {
    const env = await setup();
    const { session, clock, timers } = env;
    start(env, [GOOD, THIS]);
    typeLine(env);
    const delays = vi.spyOn(timers, 'setTimeout');
    clock.time += 150;
    session.advance(true);
    clock.time += 50;
    session.advance(true);
    expect(session.word.value?.kind).toBe('recall');
    // The second press takes the place of the first.
    expect(timers.tasks.size).toBe(1);
    expect(delays.mock.calls.map((call: readonly unknown[]) => call[1])).toEqual([250, 200]);
    clock.time += 200;
    timers.flush();
    expect(shown(session)).toMatchObject({ n: 1, step: 'answer' });
    expect(timers.tasks.size).toBe(0);

    // The translation keeps no press of its own first 400 ms.
    session.attach(noPort);
    session.advance(true);
    session.choose(1);
    timers.drain();
    expect(shown(session)).toMatchObject({ n: 1, step: 'answer' });
  });

  it('drops the press it keeps when the reading is left, or goes on before it', async () => {
    const env = await setup();
    const { session, clock, timers } = env;
    start(env, [GOOD]);
    typeLine(env);
    session.advance(true);
    clock.time += MEANING_GUARD_MS;
    session.advance();
    expect(shown(session).step).toBe('answer');
    expect(timers.tasks.size).toBe(0);

    start(env, [GOOD]);
    typeLine(env);
    session.advance(true);
    session.leave();
    expect(timers.tasks.size).toBe(0);
    expect(session.phase.value).toBe('idle');
  });

  it('takes nothing but the two answers at the translation', async () => {
    const env = await setup();
    const { session, timers } = env;
    start(env, [GOOD, THIS]);
    typeLine(env);
    toAnswer(env);
    const view = session.task.value;
    type(session, 'ii');
    session.handleIntent({ kind: 'reveal' });
    session.handleIntent({ kind: 'erase' });
    session.reveal();
    session.advance();
    session.second();
    session.restart();
    for (const index of [-1, 2, 3, 0.5]) session.choose(index);
    timers.drain();
    expect(session.task.value).toBe(view);
    expect(session.phase.value).toBe('task');
    expect(session.notice.value).toEqual({ kind: 'none' });
    expect(session.rejected.value).toBe(false);

    session.choose(0);
    // A second press before the record changes nothing.
    session.choose(1);
    timers.flush();
    expect(shown(session).n).toBe(2);
    expect(readNow()).toEqual([]);
  });

  it('marks a wrong kana in the line, with its promise and no comparison', async () => {
    const env = await setup();
    const { session, clock } = env;
    start(env, [GOOD, THIS]);
    typeLine(env, 'qq');
    expect(session.word.value).toEqual({ kind: 'recall', marks: { 0: 'wrong' } });
    expect(session.feedback.value).toMatchObject({ compare: null, pair: null, promise: ['い'] });
    expect(session.misses.value).toEqual([0]);
    clock.time += MEANING_GUARD_MS;
    session.advance();
    // One screen, whatever the errors.
    expect(shown(session)).toMatchObject({ step: 'answer', marks: { 0: 'wrong' } });
    expect(session.feedback.value).toBeNull();
    session.attach(noPort);
    clock.time += MEANING_GUARD_MS;
    session.choose(0);
    env.timers.flush();
    // `not yet` is no error: the tick is that of the line.
    expect(session.misses.value).toEqual([0]);
  });

  it('marks a rule broken, which brings nothing back', async () => {
    const env = await setup();
    start(env, [THERE]);
    env.session.attach(noPort);
    // `ch` where っ asks for a doubled letter.
    type(env.session, 'achchieikou');
    env.timers.flush();
    expect(env.session.word.value).toEqual({ kind: 'recall', marks: { 1: 'rule' } });
    expect(env.session.feedback.value).toMatchObject({ compare: null, promise: [] });
    expect(env.session.misses.value).toEqual([0]);
  });

  it('a slip marks nothing, and `not yet` alone turns no tick', async () => {
    const env = await setup();
    start(env, [GOOD, THIS]);
    typeLine(env, 'q');
    expect(env.session.word.value).toEqual({ kind: 'recall', marks: {} });
    expect(env.session.feedback.value).toBeNull();
    toAnswer(env);
    env.session.choose(0);
    env.timers.flush();
    expect(env.session.misses.value).toEqual([]);
  });

  it.each(['learner', 'ime'] as const)(
    'ends a line at its last kana, before a mark, and lets one n stand before one: %s',
    async (strictness) => {
      const env = await setup(strictness);
      start(env, [SURE]);
      env.session.attach(noPort);
      type(env.session, 'mochironiiy');
      expect(env.session.phase.value).toBe('task');
      type(env.session, 'o');
      expect(env.session.phase.value).toBe('answered');
      env.timers.flush();
      expect(env.session.word.value).toEqual({ kind: 'recall', marks: {} });
    },
  );
});

describe('the particles of a line (P15 spec, "Particles")', () => {
  const PARTICLES = [
    { of: THIS, kana: 'は', said: 'wa', written: 'ha', before: 'kore', reading: 'korewaii' },
    { of: THERE, kana: 'へ', said: 'e', written: 'he', before: 'atchi', reading: 'atchieikou' },
    { of: LOVE, kana: 'を', said: 'o', written: 'wo', before: 'ai', reading: 'aiokau' },
  ];

  /** Does the line take `keys` as its particle, with no key rejected? */
  async function takes(of: Sentence, strictness: Strictness, keys: string): Promise<boolean> {
    const { session } = await setup(strictness);
    session.startReading([], createSentenceKit([of]));
    session.advance();
    let taken = true;
    session.attach({ ...noPort, reject: () => (taken = false) });
    type(session, keys);
    return taken;
  }

  it.each(PARTICLES)(
    '$kana in relaxed mode',
    async ({ of, kana, said, written, before, reading }) => {
      const env = await setup('learner');
      start(env, [of]);
      const { line } = shown(env.session);
      expect(line.readings.join('')).toBe(reading);
      expect(line.particles).toEqual([{ kana, said, typed: null }]);
      expect(await takes(of, 'learner', before + said)).toBe(true);
      expect(await takes(of, 'learner', before + written)).toBe(true);
      env.session.attach(noPort);
      type(env.session, before);
      env.session.reveal();
      expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: said, token: 2 });
    },
  );

  it.each(PARTICLES)(
    '$kana in strict mode',
    async ({ of, kana, said, written, before, reading }) => {
      const env = await setup('ime');
      start(env, [of]);
      const { line } = shown(env.session);
      expect(line.readings.join('')).toBe(reading);
      expect(line.particles).toEqual([{ kana, said, typed: written }]);
      expect(await takes(of, 'ime', before + said)).toBe(false);
      expect(await takes(of, 'ime', before + written)).toBe(true);
      env.session.attach(noPort);
      type(env.session, before);
      env.session.reveal();
      expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: written, token: 2 });
    },
  );
});

describe('the round of a reading with sentences', () => {
  /** What the end says of each sentence: its id, and whether it is unclear. */
  const ended = ({ session }: Env): unknown =>
    session.read.value?.sentences.map(({ sentence: { id }, unclear }) => [id, unclear]);

  it('does not come without an error or a `not yet`', async () => {
    const env = await setup();
    start(env, [GOOD, THIS], 2);
    readSentence(env);
    readSentence(env);
    readWord(env);
    readWord(env);
    expect(env.session.phase.value).toBe('read');
    expect(ended(env)).toEqual([
      [1, false],
      [2, false],
    ]);
    expect(env.session.read.value?.words).toHaveLength(2);
    expect(readNow()).toEqual([1, 2]);
  });

  it('brings back the kana of a line read wrong, without the sentence', async () => {
    const env = await setup();
    const { session } = env;
    start(env, [GOOD]);
    readSentence(env, true, 'qq');
    expect(session.task.value).toMatchObject({
      kind: 'break',
      of: 'round',
      keys: [key('い')],
      round: { n: 0, size: 1 },
    });
    session.advance();
    expect(session.task.value).toMatchObject({ kind: 'recall', round: { n: 1, size: 1 } });
    session.attach(noPort);
    type(session, 'i');
    env.timers.drain();
    expect(session.phase.value).toBe('read');
    expect(ended(env)).toEqual([[1, false]]);
  });

  it('brings back a sentence answered `not yet` once, and it is read whatever the answer', async () => {
    const env = await setup();
    const { session } = env;
    start(env, [GOOD, THIS, SURE]);
    readSentence(env, false);
    readSentence(env);
    readSentence(env, false);
    expect(readNow()).toEqual([2]);
    expect(session.task.value).toMatchObject({
      kind: 'break',
      of: 'round',
      keys: [],
      round: { n: 0, size: 2 },
    });
    session.advance();
    expect(shown(session)).toMatchObject({
      sentence: GOOD,
      step: 'type',
      n: 3,
      round: { n: 1, size: 2 },
    });
    // An error in the round turns its tick, promises nothing and brings nothing back.
    typeLine(env, 'qq');
    expect(session.feedback.value?.promise).toEqual([]);
    expect(session.roundMisses.value).toEqual([0]);
    toAnswer(env);
    session.choose(0);
    env.timers.flush();
    expect(readNow()).toEqual([2, 1]);
    expect(shown(session)).toMatchObject({ sentence: SURE, round: { n: 2, size: 2 } });
    readSentence(env);
    expect(session.phase.value).toBe('read');
    expect(ended(env)).toEqual([
      [1, true],
      [2, false],
      [4, false],
    ]);
    expect(readNow()).toEqual([2, 1, 4]);
  });

  it('gives the kana first, those of the words too, then the sentences', async () => {
    const env = await setup();
    const { session } = env;
    start(env, [GOOD, THIS], 2);
    readSentence(env, false, 'qq');
    readSentence(env);
    readWord(env);
    readWord(env, 'qq');
    const wrong = session.read.value;
    expect(wrong).toBeNull();
    const opening = session.task.value;
    if (opening?.kind !== 'break' || opening.of === 'words') throw new Error('no break');
    expect(opening.keys[0]).toBe(key('い'));
    const kana = opening.keys.length;
    expect(opening.round).toEqual({ n: 0, size: kana + 1 });
    session.advance();
    for (let i = 0; i < kana; i++) {
      const task = session.task.value;
      if (task?.kind !== 'recall') throw new Error('no recall');
      expect(task.round).toEqual({ n: i + 1, size: kana + 1 });
      session.attach(noPort);
      type(session, canonicalFor(task.key));
      env.timers.drain();
    }
    expect(shown(session)).toMatchObject({
      sentence: GOOD,
      round: { n: kana + 1, size: kana + 1 },
    });
    readSentence(env);
    expect(session.phase.value).toBe('read');
    expect(session.read.value?.words.map(({ wrong: missed }) => missed)).toEqual([false, true]);
  });
});

describe('leaving a reading with sentences', () => {
  it('goes home with no translation shown and no word read', async () => {
    const env = await setup();
    const { session, clock } = env;
    start(env, [GOOD, THIS], 2);
    session.leave();
    expect(session.phase.value).toBe('idle');

    start(env, [GOOD, THIS], 2);
    typeLine(env);
    clock.time += MEANING_GUARD_MS;
    // At the recall: the translation was not shown.
    session.leave();
    expect(session.phase.value).toBe('idle');
    expect(session.read.value).toBeNull();
  });

  it('while the line is judged waits for it, and does not list the sentence', async () => {
    const env = await setup();
    const { session } = env;
    start(env, [GOOD]);
    session.attach(noPort);
    type(session, 'ii');
    session.leave();
    expect(session.phase.value).toBe('answered');
    env.timers.drain();
    expect(session.phase.value).toBe('idle');
  });

  it('lists the sentence at its translation without a bar, and it is not read', async () => {
    const env = await setup();
    start(env, [GOOD, THIS]);
    typeLine(env);
    toAnswer(env);
    env.session.leave();
    expect(env.session.phase.value).toBe('read');
    expect(env.session.read.value).toEqual({
      words: [],
      sentences: [{ sentence: GOOD, unclear: false }],
    });
    env.timers.drain();
    expect(readNow()).toEqual([]);
  });

  it('keeps an answer that is being recorded', async () => {
    const env = await setup();
    start(env, [GOOD, THIS]);
    typeLine(env);
    toAnswer(env);
    env.session.choose(1);
    env.session.leave();
    env.timers.drain();
    expect(env.session.phase.value).toBe('read');
    expect(readNow()).toEqual([1]);
  });

  it('before its second time leaves a sentence unclear and not read', async () => {
    const env = await setup();
    start(env, [GOOD]);
    readSentence(env, false);
    env.session.advance();
    typeLine(env);
    toAnswer(env);
    env.session.leave();
    expect(env.session.read.value?.sentences).toEqual([{ sentence: GOOD, unclear: true }]);
    expect(readNow()).toEqual([]);
  });

  it('leaves nothing to the next session on the same core', async () => {
    const env = await setup();
    start(env, [GOOD, THIS]);
    typeLine(env);
    toAnswer(env);
    env.session.leave();
    env.session.startReading(WORDS.slice(0, 1));
    expect(env.session.total).toBe(1);
    readWord(env);
    expect(env.session.read.value?.sentences).toEqual([]);
  });
});

it.each([1, 2, 3, 4])(
  'a random reading ends, writes nothing and asks for no sync (acceptance 4): seed %i',
  async (seed) => {
    const env = await setup(seed % 2 === 0 ? 'ime' : 'learner');
    const { session, store, clock, timers } = env;
    const rng = seededRng(seed);
    const sync = vi.fn();
    const stop = onSyncRequest(sync);
    const view = store.view.value;
    const version = store.version.value;
    const state = structuredClone(store.liveModelState());
    const stats = structuredClone(store.stats());
    const log = structuredClone(await env.db.getAll('log'));
    const meta = structuredClone(await env.db.getAll('meta'));
    const written = env.writes.length;

    start(env, [GOOD, THIS, THERE, SURE, LOVE], WORDS.length);
    expect(session.total).toBe(READ_WORDS);
    let ticks = 0;
    while (session.phase.value !== 'read') {
      ticks += 1;
      if (ticks > 1000) throw new Error('the reading does not end');
      clock.time += Math.round(rng.next() * 600);
      const before = rng.next() < 0.3 ? 'qq' : '';
      const task = session.task.value;
      if (session.phase.value === 'waiting') session.advance();
      else if (task?.kind === 'sentence' && task.step === 'answer') {
        session.attach(noPort);
        clock.time += Math.round(rng.next() * 600);
        session.choose(rng.next() < 0.5 ? 0 : 1);
        timers.drain();
      } else if (task?.kind === 'sentence') typeLine(env, before);
      else if (task?.kind === 'word') readWord(env, before);
      else if (task?.kind === 'recall') {
        session.attach(noPort);
        type(session, before + canonicalFor(task.key));
        timers.drain();
      } else throw new Error(`a ${String(task?.kind)}`);
    }
    timers.drain();
    await store.flush();
    stop();

    // Every one was answered: at its first time, or in the round.
    expect(new Set(readNow())).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(session.read.value?.sentences.map(({ sentence: { id } }) => id)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(session.read.value?.words).toHaveLength(READ_WORDS - 5);
    expect(session.summary.value).toBeNull();
    expect(store.view.value).toBe(view);
    expect(store.version.value).toBe(version);
    expect(store.liveModelState()).toEqual(state);
    expect(store.stats()).toEqual(stats);
    expect(await env.db.getAll('log')).toEqual(log);
    expect(await env.db.getAll('meta')).toEqual(meta);
    expect(env.writes.length).toBe(written);
    expect(sync).not.toHaveBeenCalled();
  },
);
