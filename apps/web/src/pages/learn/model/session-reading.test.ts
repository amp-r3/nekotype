import { describe, expect, it, vi } from 'vitest';
import { WORDS_START, verdictOf } from '@nekotype/model';
import type { WordEntry } from '@nekotype/model/session';
import { wordEntry } from '@nekotype/model/session';
import { canonicalFor } from '@/entities/learn';
import type { AnswerInput, LearnStore, TokenAnswer, TokensInput } from '@/entities/learn';
import type { WordItem } from '@/entities/prompt';
import { createMemoryDb, onSyncRequest, recordWrites } from '@/shared/lib';
import { READ_WORDS } from '../lib/constants';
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
import { sandboxStore } from './sandbox';
import { createLearnSession } from './session';
import type { LearnSession, TaskPort } from './session';

const KANA = Array.from('あいうえおか');

/** 30 words of two kana: more than the offer asks for. */
const TEXTS = KANA.flatMap((a) => KANA.flatMap((b) => (a === b ? [] : [a + b])));

const noPort: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};

function entry(text: string): WordEntry {
  const found = wordEntry(text);
  if (found === null) throw new Error(`${text} is no word`);
  return found;
}

async function setup() {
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
  const items = new Map<string, WordItem>(
    TEXTS.map((text) => [
      text,
      { id: `w:hiragana:${text}`, text, meaning: `meaning of ${text}`, short: text, set: null },
    ]),
  );
  const session = createLearnSession({
    track: 'hiragana',
    ...noWords,
    items,
    store,
    clock,
    scheduler: timers,
    rng: seededRng(5),
    ...fakeSound(),
    strictness: () => 'learner',
  });
  return { clock, timers, db, writes, store, session, words: TEXTS.map(entry) };
}

type Env = Awaited<ReturnType<typeof setup>>;

function type(session: LearnSession, text: string): void {
  session.attach(noPort);
  for (const char of text) session.handleIntent({ kind: 'char', char });
}

/** Types the word on screen, after the keys of `before`; returns it. Its screens are left. */
function readWord({ session, timers, clock }: Env, before = ''): string {
  const task = session.task.value;
  if (task?.kind !== 'word') throw new Error('no word');
  clock.time += 900;
  type(session, before + task.reading);
  timers.drain();
  const { n, text } = task;
  for (let i = 0; i < 4 && session.phase.value === 'waiting'; i++) {
    const now = session.task.value;
    if (now?.kind !== 'word' || now.n !== n) break;
    session.advance();
  }
  return text;
}

/** What a reading session must leave as it was: the learning state in memory. */
function learningOf(store: LearnStore): unknown {
  const state = store.liveModelState();
  const view = store.view.value;
  return structuredClone({
    items: state?.items,
    rules: state?.rules,
    confusions: state?.confusions,
    learner: state?.learner,
    stats: store.stats(),
    days: view?.stats.days,
    counters: [view?.stats.started, view?.stats.finished],
  });
}

describe('a reading session (P12 plan, D10)', () => {
  it('reads 20 words, brings back the kana read wrong and ends with the words, never a summary', async () => {
    const env = await setup();
    const { session } = env;
    expect(env.words.length).toBeGreaterThanOrEqual(WORDS_START);
    session.startReading(env.words);
    expect(session.reading).toBe(true);
    expect(session.total).toBe(READ_WORDS);

    const read: string[] = [];
    const wrong = new Set<string>();
    for (let i = 0; i < READ_WORDS; i++) {
      expect(session.task.value).toMatchObject({ kind: 'word', n: i + 1, round: null });
      // Two keys that begin no kana: the first kana of the word is wrong.
      const miss = i === 2 || i === 9;
      const text = readWord(env, miss ? 'qq' : '');
      read.push(text);
      if (miss) wrong.add(text);
    }
    expect(new Set(read).size).toBe(READ_WORDS);
    expect(session.misses.value).toEqual([2, 9]);

    const kana = [...new Set([...wrong].map((text) => key(text.charAt(0))))];
    expect(session.task.value).toMatchObject({ kind: 'break', of: 'round', keys: kana });
    session.advance();
    for (const each of kana) {
      expect(session.task.value).toMatchObject({ kind: 'recall', key: each });
      type(session, canonicalFor(each));
      env.timers.drain();
    }

    expect(session.phase.value).toBe('read');
    expect(session.read.value?.words.map(({ word }) => word.text)).toEqual(read);
    expect(session.read.value?.words.filter((w) => w.wrong).map(({ word }) => word.text)).toEqual([
      ...wrong,
    ]);
    expect(session.read.value?.words[0]?.item?.id).toBe(`w:hiragana:${read[0] ?? ''}`);
    expect(session.summary.value).toBeNull();
    expect(session.result.value).toBeNull();
    // Leaving after the end keeps it.
    session.leave();
    expect(session.phase.value).toBe('read');
  });

  it('writes nothing: the log, the view, the model, the streak and the counters stay, and no sync is asked for', async () => {
    const env = await setup();
    const { session, store } = env;
    const sync = vi.fn();
    const stop = onSyncRequest(sync);
    const view = store.view.value;
    const version = store.version.value;
    const before = learningOf(store);
    const log = structuredClone(await env.db.getAll('log'));
    const meta = structuredClone(await env.db.getAll('meta'));
    const written = env.writes.length;

    session.startReading(env.words);
    for (let i = 0; i < READ_WORDS; i++) readWord(env, i % 3 === 0 ? 'qq' : '');
    while (session.phase.value !== 'read') {
      const task = session.task.value;
      if (task?.kind === 'recall') {
        // Wrong in the round too, and held.
        type(session, `qq${canonicalFor(task.key)}`);
        env.timers.drain();
      }
      session.advance();
    }
    env.timers.drain();
    await store.flush();
    stop();

    expect(store.view.value).toBe(view);
    expect(store.version.value).toBe(version);
    expect(learningOf(store)).toEqual(before);
    expect(await env.db.getAll('log')).toEqual(log);
    expect(await env.db.getAll('meta')).toEqual(meta);
    expect(env.writes.length).toBe(written);
    expect(sync).not.toHaveBeenCalled();
  });

  it('a slip is not read wrong', async () => {
    const env = await setup();
    env.session.startReading(env.words);
    readWord(env, 'q');
    env.session.leave();
    expect(env.session.read.value?.words).toHaveLength(1);
    expect(env.session.read.value?.words[0]?.wrong).toBe(false);
  });

  describe('Leave', () => {
    it('before the first word goes back to idle, with no end', async () => {
      const env = await setup();
      env.session.startReading(env.words);
      type(env.session, 'q');
      env.session.leave();
      expect(env.session.phase.value).toBe('idle');
      expect(env.session.read.value).toBeNull();
    });

    it('after words ends with those read', async () => {
      const env = await setup();
      env.session.startReading(env.words);
      const read = [readWord(env), readWord(env, 'qq'), readWord(env)];
      env.session.leave();
      expect(env.session.phase.value).toBe('read');
      expect(env.session.read.value?.words.map(({ word, wrong }) => [word.text, wrong])).toEqual([
        [read[0], false],
        [read[1], true],
        [read[2], false],
      ]);
    });

    it('while a word is being judged waits for it, and counts it', async () => {
      const env = await setup();
      env.session.startReading(env.words);
      const task = env.session.task.value;
      if (task?.kind !== 'word') throw new Error('no word');
      type(env.session, task.reading);
      env.session.leave();
      expect(env.session.phase.value).toBe('answered');
      env.timers.drain();
      expect(env.session.phase.value).toBe('read');
      expect(env.session.read.value?.words.map(({ word }) => word.text)).toEqual([task.text]);
    });
  });

  it('takes fewer words when fewer are given, and their number is the total', async () => {
    const env = await setup();
    env.session.startReading(env.words.slice(0, 3));
    expect(env.session.total).toBe(3);
    for (let i = 0; i < 3; i++) readWord(env);
    expect(env.session.phase.value).toBe('read');
  });
});

describe('the sandbox store', () => {
  const answerOf = (over: Partial<AnswerInput>): AnswerInput => ({
    task: 'recall',
    key: key('あ'),
    ok: true,
    keystrokes: [{ t: 500, accepted: true }],
    hint: false,
    wrong: null,
    alt: null,
    misses: 0,
    ...over,
  });
  const tokenOf = (over: Partial<TokenAnswer>): TokenAnswer => ({
    key: key('あ'),
    ok: true,
    hint: false,
    wrong: null,
    misses: 0,
    keystrokes: [{ t: 500, accepted: true }],
    ...over,
  });

  it('gives the verdicts the store gives', async () => {
    const { store } = await setup();
    const sandbox = sandboxStore(store, verdictOf);
    const answers = [
      answerOf({}),
      answerOf({ ok: false, misses: 1 }),
      answerOf({ ok: false, misses: 2 }),
      answerOf({ ok: false, misses: 1, wrong: key('お') }),
      answerOf({ ok: false, hint: true }),
    ];
    const word: TokensInput = {
      task: 'word',
      w: 'あっいー',
      answers: [
        tokenOf({ ok: false, misses: 2 }),
        tokenOf({ key: 'rule:sokuon', ok: false, misses: 1, keystrokes: [] }),
        tokenOf({ key: key('い'), ok: false, misses: 1 }),
        tokenOf({ key: 'rule:choon', keystrokes: [] }),
      ],
    };
    // The sandbox first: the store's own answers change its state.
    const mine = [...answers.map(sandbox.recordAnswer), sandbox.recordTokens(word)];
    expect(mine).toEqual(['right', 'slip', 'wrong', 'wrong', 'wrong', ['wrong', 'slip']]);
    expect([...answers.map(store.recordAnswer), store.recordTokens(word)]).toEqual(mine);
  });
});
