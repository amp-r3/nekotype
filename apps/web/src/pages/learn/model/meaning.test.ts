import { describe, expect, it, vi } from 'vitest';
import { DAY_MS, ROUND_MAX, SESSION_TASKS, WORDS_NEW } from '@nekotype/model';
import type { RuleKey, WordKey } from '@nekotype/shared/types';
import { loadDictionaryPart } from '@/shared/i18n';
import { createMemoryDb, onSyncRequest } from '@/shared/lib';
import { canonicalFor } from '@/entities/learn';
import type { LearnStore } from '@/entities/learn';
import type { WordItem } from '@/entities/prompt';
import { ANSWER_PAUSE_MS, MEANING_GUARD_MS } from '../lib/constants';
import {
  Clock0,
  Timers,
  key,
  learnKana,
  loadedSetOf,
  noWords,
  readyStore,
  seededRng,
  fakeSound,
} from '../lib/test-util';
import type { SetRow } from '../lib/test-util';
import { createWordKit } from './meaning';
import { createLearnSession } from './session';
import type { SessionStore, TaskPort, TaskView } from './session';

// The core of a word session (P13 plan, D11), on the real store and the real plan.

await loadDictionaryPart('session');

const KANA = Array.from('あいうえおかきくけこ');
const TZ = -new Date().getTimezoneOffset();

const noPort: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};

/** What a session writes, in order, without its times. */
function logging(store: LearnStore): { readonly store: SessionStore; readonly log: string[] } {
  const log: string[] = [];
  return {
    log,
    store: {
      ...store,
      startSession: () => {
        log.push('start');
        store.startSession();
      },
      startWords: () => {
        log.push('words');
        store.startWords();
      },
      endSession: () => {
        log.push('end');
        store.endSession();
      },
      introduce: (each) => {
        log.push(`intro ${each}`);
        store.introduce(each);
      },
      recordAnswer: (input) => {
        log.push(`kana ${input.key}`);
        return store.recordAnswer(input);
      },
      recordTokens: (input) => {
        log.push(`read ${input.w ?? ''}`);
        return store.recordTokens(input);
      },
      recordMeaning: (input) => {
        log.push(`${input.q} ${input.key} ${input.a} ${input.wrong ?? ''}`.trimEnd());
        store.recordMeaning(input);
      },
    },
  };
}

type Setup = {
  readonly rows: readonly (string | SetRow)[];
  /** The words introduced a day before the session, whose checks are due. */
  readonly due?: readonly string[];
  readonly rules?: readonly RuleKey[];
  readonly seed?: number;
};

async function setup({ rows, due = [], rules = [], seed = 3 }: Setup) {
  const clock = new Clock0();
  const timers = new Timers();
  const db = createMemoryDb();
  const store = await readyStore(clock, timers, db);
  store.startSession();
  for (const kana of KANA) learnKana(store, clock, kana);
  for (const rule of rules) store.introduce(rule);
  store.endSession();
  store.startWords();
  for (const text of due) store.introduce(`word:${text}`);
  clock.time += DAY_MS;
  timers.drain();

  const loaded = loadedSetOf(rows.map((row) => (typeof row === 'string' ? { text: row } : row)));
  const items = new Map<string, WordItem>(
    [...loaded.byText].map(([text, set]) => [
      text,
      { id: `w:hiragana:${text}`, text, meaning: 'dictionary', short: 'dictionary', set },
    ]),
  );
  const { store: logged, log } = logging(store);
  const sound = fakeSound(true);
  const { play } = sound.audio;
  const session = createLearnSession({
    track: 'hiragana',
    ...noWords,
    items,
    store: logged,
    clock,
    scheduler: timers,
    rng: seededRng(seed),
    ...sound,
    strictness: () => 'learner',
  });
  const kit = createWordKit({ loaded, track: 'hiragana', rng: seededRng(seed), tz: TZ });

  const word = (text: string) => store.liveModelState()?.words.get(`word:${text}`);
  const task = <K extends TaskView['kind']>(kind: K): Extract<TaskView, { kind: K }> => {
    const shown = session.task.value;
    const is = (view: TaskView | null): view is Extract<TaskView, { kind: K }> =>
      view?.kind === kind;
    if (!is(shown)) throw new Error(`${shown?.kind ?? 'no task'} instead of ${kind}`);
    return shown;
  };
  /** Types the word on screen after the keys of `before` and lets its record run. */
  const read = (before = '', typed?: string): string => {
    const { text, reading } = task('word');
    session.attach(noPort);
    clock.time += 900;
    for (const char of before + (typed ?? reading)) session.handleIntent({ kind: 'char', char });
    timers.flush();
    return text;
  };
  /** Answers the question on screen, once it takes an answer, and lets its record run. */
  const answer = (a: 'right' | 'wrong' | 'unknown'): string => {
    const { text, right } = task('meaning');
    session.attach(noPort);
    clock.time += MEANING_GUARD_MS;
    if (a === 'unknown') session.handleIntent({ kind: 'reveal' });
    else session.choose(a === 'right' ? right : (right + 1) % 4);
    timers.flush();
    return text;
  };
  /** `advance`, with the deferred introduction of a word. */
  const next = (): void => {
    session.advance();
    if (session.phase.value === 'answered') timers.flush();
  };
  const begin = (): void => {
    session.startWords(kit);
  };
  return {
    clock,
    timers,
    db,
    store,
    session,
    kit,
    log,
    play,
    word,
    task,
    read,
    answer,
    next,
    begin,
  };
}

type Env = Awaited<ReturnType<typeof setup>>;

/** Plays the task on screen, and its steps, without an error. */
function playRight(env: Env): void {
  const { session, timers, clock } = env;
  const shown = session.task.value;
  if (shown === null) throw new Error('no task');
  if (shown.kind === 'break') env.next();
  else if (shown.kind === 'word') {
    env.read();
    if (session.word.value?.kind === 'new') {
      env.next();
      env.next();
    }
  } else if (shown.kind === 'meaning') {
    env.answer('right');
    timers.flush();
  } else if (shown.kind === 'recall') {
    session.attach(noPort);
    clock.time += 600;
    for (const char of canonicalFor(shown.key)) session.handleIntent({ kind: 'char', char });
    timers.drain();
  } else throw new Error(`a ${shown.kind}`);
}

function playToEnd(env: Env): void {
  for (let i = 0; env.session.phase.value !== 'words'; i++) {
    if (i > 200) throw new Error('the session does not end');
    playRight(env);
  }
}

describe('a new word (P13 plan, D11; decision 230)', () => {
  it('is read, waits, and shows its meaning once its introduction is written', async () => {
    const env = await setup({ rows: ['あお', 'いえ'] });
    const { session } = env;
    env.begin();
    expect(env.task('word')).toMatchObject({ use: 'new', text: 'あお', n: 1, round: null });
    expect(session.total).toBe(2);
    env.read();
    expect(session.word.value).toEqual({ kind: 'new' });
    expect(session.phase.value).toBe('waiting');
    expect(session.feedback.value).toBeNull();
    expect(env.word('あお')).toBeUndefined();

    session.advance();
    // The handler writes nothing, and a second Enter in between skips nothing.
    expect(env.word('あお')).toBeUndefined();
    session.advance();
    expect(session.word.value).toEqual({ kind: 'new' });
    env.timers.flush();
    expect(session.word.value).toMatchObject({
      kind: 'meaning',
      word: { meaning: { en: 'meaning of あお' } },
      chosen: null,
      marks: {},
      item: { id: 'w:hiragana:あお' },
    });
    expect(session.phase.value).toBe('waiting');
    expect(env.word('あお')).toMatchObject({ phase: 'learning', right: 0 });
    expect(env.log).toEqual(['words', 'read あお', 'intro word:あお']);
    env.next();
    expect(env.task('word')).toMatchObject({ text: 'いえ', n: 2 });
    expect(session.misses.value).toEqual([]);
  });

  it('stays new when the session is left before its meaning', async () => {
    const waiting = await setup({ rows: ['あお'] });
    waiting.begin();
    waiting.read();
    waiting.session.leave();
    waiting.timers.drain();
    expect(waiting.word('あお')).toBeUndefined();

    const deferred = await setup({ rows: ['あお'] });
    deferred.begin();
    deferred.read();
    deferred.session.advance();
    deferred.session.leave();
    deferred.timers.drain();
    expect(deferred.word('あお')).toBeUndefined();
    expect(deferred.session.phase.value).toBe('idle');
    expect(deferred.log).toEqual(['words', 'read あお']);
  });

  it('said to be known is asked at once, and right it goes on without the round', async () => {
    const env = await setup({ rows: ['あお', 'いえ'] });
    const { session } = env;
    env.begin();
    env.read();
    session.second();
    expect(env.task('meaning')).toMatchObject({ n: 1, round: null, text: 'あお', reading: 'ao' });
    expect(session.word.value).toBeNull();
    env.answer('right');
    expect(env.log).toEqual(['words', 'read あお', 'known word:あお right']);
    expect(env.word('あお')?.phase).toBe('known');
    expect(session.choice.value).toMatchObject({ correct: true });
    expect(session.phase.value).toBe('answered');
    env.timers.flush();
    expect(env.task('word').text).toBe('いえ');
    playRight(env);
    expect(env.task('break')).toMatchObject({
      of: 'words',
      items: [{ kind: 'new', word: { key: 'word:いえ' } }],
    });
  });

  it.each(['wrong', 'unknown'] as const)('said to be known, %s, is introduced', async (a) => {
    const env = await setup({ rows: ['あお', 'いえ'] });
    env.begin();
    env.read();
    env.session.second();
    env.answer(a);
    expect(env.word('あお')).toMatchObject({ phase: 'learning', right: 0 });
    expect(env.word('あお')?.newDay).not.toBeNull();
    const shown = env.session.word.value;
    if (shown?.kind !== 'meaning') throw new Error('no meaning');
    expect(shown.chosen === null).toBe(a === 'unknown');
    expect(env.session.misses.value).toEqual(a === 'wrong' ? [0] : []);
    // Every new word comes back: only a check gets the promise.
    expect(env.session.feedback.value?.promise).toEqual([]);
    expect(env.log).not.toContain('intro word:あお');
    env.next();
    playRight(env);
    expect(env.task('break')).toMatchObject({ items: [{ kind: 'new' }, { kind: 'new' }] });
  });

  it('read with a wrong kana shows the error, then the meaning, and is not asked', async () => {
    const env = await setup({ rows: ['あお'] });
    const { session } = env;
    env.begin();
    env.read('qq');
    expect(session.word.value).toEqual({ kind: 'kana', key: key('あ') });
    session.second();
    expect(session.word.value).toEqual({ kind: 'kana', key: key('あ') });
    env.next();
    expect(session.word.value).toMatchObject({ kind: 'meaning', marks: { 0: 'wrong' } });
    expect(session.feedback.value?.promise).toEqual(['あ']);
    expect(env.log).toEqual(['words', 'read あお', 'intro word:あお']);
    expect(session.misses.value).toEqual([0]);
    env.next();
    expect(env.task('break')).toMatchObject({
      items: [{ kind: 'kana', key: key('あ') }, { kind: 'new' }],
    });
  });

  it('read with a slip offers both actions; with a rule broken, the rule and the meaning', async () => {
    const slip = await setup({ rows: ['あお'] });
    slip.begin();
    slip.read('q');
    expect(slip.session.word.value).toEqual({ kind: 'new' });

    const rule = await setup({ rows: ['いっき'], rules: ['rule:sokuon'] });
    rule.begin();
    // The second k is missed: the i after the first one is rejected.
    rule.read('', 'ikiki');
    expect(rule.session.word.value).toMatchObject({ kind: 'rule', rules: ['rule:sokuon'] });
    rule.next();
    expect(rule.session.word.value).toMatchObject({ kind: 'meaning', marks: { 1: 'rule' } });
  });
});

describe('a check (P13 plan, D11; decisions 226–229)', () => {
  it('asks the meaning under the same number, right after the reading', async () => {
    const env = await setup({ rows: ['あお', 'いえ', 'うえ', 'えき'], due: ['あお'] });
    const { session } = env;
    env.begin();
    expect(env.task('word')).toMatchObject({ use: 'check', text: 'あお', n: 1 });
    env.read();
    const question = env.task('meaning');
    expect(question).toMatchObject({ n: 1, tokens: ['あ', 'お'] });
    expect(question.options).toHaveLength(4);
    expect(question.options[question.right]?.key).toBe('word:あお');
    expect(session.phase.value).toBe('task');
    env.answer('right');
    expect(env.log).toEqual(['words', 'read あお', 'check word:あお right']);
    expect(env.word('あお')?.right).toBe(1);
    // It holds for the pause and goes on by itself.
    expect(session.phase.value).toBe('answered');
    env.timers.flush();
    expect(env.task('word').n).toBe(2);
  });

  it('takes no answer in the first 0.4 s of its question', async () => {
    const env = await setup({ rows: ['あお'], due: ['あお'] });
    const { session, clock } = env;
    const recorded = vi.spyOn(env.store, 'recordMeaning');
    env.begin();
    env.read();
    const { right } = env.task('meaning');
    session.attach(noPort);
    clock.time += MEANING_GUARD_MS - 1;
    session.choose(right);
    session.handleIntent({ kind: 'reveal' });
    expect(session.phase.value).toBe('task');
    clock.time += 1;
    session.choose(right);
    expect(session.phase.value).toBe('answered');
    env.timers.flush();
    expect(recorded).toHaveBeenCalledWith({
      key: 'word:あお',
      q: 'check',
      a: 'right',
      ms: MEANING_GUARD_MS,
      wrong: null,
    });
    expect(ANSWER_PAUSE_MS).toBe(400);
  });

  it('answered wrong shows the chosen and the right meaning, and promises the word', async () => {
    const env = await setup({ rows: ['あお', 'いえ'], due: ['あお'] });
    const { session } = env;
    env.begin();
    env.read();
    const { options, right } = env.task('meaning');
    env.answer('wrong');
    const chosen = options[(right + 1) % 4];
    expect(session.choice.value).toEqual({ index: (right + 1) % 4, right, correct: false });
    expect(session.word.value).toMatchObject({ kind: 'meaning', chosen, word: { text: 'あお' } });
    expect(session.feedback.value?.promise).toEqual(['あお']);
    expect(session.misses.value).toEqual([0]);
    expect(session.phase.value).toBe('waiting');
    expect(env.log.at(-1)).toBe(`check word:あお wrong ${chosen?.key ?? ''}`);
    expect(env.word('あお')?.confused).toEqual([chosen?.key]);
  });

  it('answered with `I don’t know` shows the right meaning alone, and the tick stays', async () => {
    const env = await setup({ rows: ['あお'], due: ['あお'] });
    env.begin();
    env.read();
    env.answer('unknown');
    expect(env.session.word.value).toMatchObject({ kind: 'meaning', chosen: null });
    expect(env.session.choice.value).toBeNull();
    expect(env.session.misses.value).toEqual([]);
    expect(env.session.feedback.value?.promise).toEqual(['あお']);
    expect(env.log.at(-1)).toBe('check word:あお unknown');
  });

  it('with a rule broken shows the rule, then asks, and has one tick for both errors', async () => {
    const env = await setup({ rows: ['いっき'], due: ['いっき'], rules: ['rule:sokuon'] });
    env.begin();
    env.read('', 'ikiki');
    expect(env.session.word.value).toMatchObject({ kind: 'rule' });
    env.next();
    expect(env.task('meaning').n).toBe(1);
    env.answer('wrong');
    expect(env.session.misses.value).toEqual([0]);
  });

  it('read with a wrong kana asks nothing and comes back once, at the end', async () => {
    const env = await setup({ rows: ['あお', 'いえ'], due: ['あお', 'いえ'] });
    const { session } = env;
    env.begin();
    expect(session.total).toBe(2);
    env.read('qq');
    expect(session.word.value).toMatchObject({ kind: 'kana' });
    env.next();
    expect(session.word.value).toEqual({ kind: 'later', marks: { 0: 'wrong' } });
    expect(session.feedback.value?.promise).toEqual(['あ']);
    expect(session.total).toBe(3);
    expect(env.log).toEqual(['words', 'read あお']);
    env.next();
    expect(env.task('word').text).toBe('いえ');
    playRight(env);
    playRight(env);
    expect(env.task('word')).toMatchObject({ text: 'あお', n: 3, use: 'check' });
    // Wrong again: it waits for the next session.
    env.read('qq');
    env.next();
    expect(session.total).toBe(3);
    env.next();
    expect(env.task('break')).toMatchObject({ items: [{ kind: 'kana', key: key('あ') }] });
    expect(env.word('あお')?.right).toBe(0);
  });
});

describe('the hints of a word (docs/spec/learning-words.md, "Hints")', () => {
  const rows: readonly SetRow[] = [
    {
      text: 'あお',
      hint: { en: 'blue; いえ is a house', ru: 'синий' },
      names: { en: ['いえ'] },
    },
    { text: 'いえ' },
  ];
  const hintOf = (env: Env): unknown => {
    const shown = env.session.word.value;
    return shown?.kind === 'meaning' ? shown.hint : null;
  };

  it('wait for the word they name to be introduced, each language by itself', async () => {
    const env = await setup({ rows });
    env.begin();
    env.read();
    env.next();
    expect(hintOf(env)).toEqual({ ru: 'синий' });
  });

  it('wait for its check of the session, and stand after it', async () => {
    const before = await setup({ rows, due: ['あお', 'いえ'] });
    before.begin();
    before.read();
    before.answer('unknown');
    expect(hintOf(before)).toEqual({ ru: 'синий' });
    // In the round the check of いえ is over.
    before.next();
    playRight(before);
    playRight(before);
    before.next();
    expect(before.task('meaning').text).toBe('あお');
    before.answer('unknown');
    expect(hintOf(before)).toEqual({ en: 'blue; いえ is a house', ru: 'синий' });
  });
});

describe('the round and the end of a word session', () => {
  it('brings back the kana, the new words and the missed ones, and moves no word', async () => {
    const env = await setup({ rows: ['あお', 'いえ', 'うえ'], due: ['あお', 'いえ'] });
    const { session } = env;
    const asked = vi.fn();
    const off = onSyncRequest(asked);
    env.begin();
    env.read();
    env.answer('wrong');
    env.next();
    for (let n = 0; n < 2; n++) {
      const { use } = env.task('word');
      if (use === 'new') {
        env.read('qq');
        env.next();
        env.next();
      } else {
        playRight(env);
        playRight(env);
      }
    }
    expect(env.task('break')).toMatchObject({
      n: 3,
      round: { n: 0, size: 3 },
      items: [
        { kind: 'kana', key: key('う') },
        { kind: 'new', word: { key: 'word:うえ' } },
        { kind: 'missed', word: { key: 'word:あお' } },
      ],
    });
    env.next();
    expect(env.task('recall')).toMatchObject({ n: 3, round: { n: 1, size: 3 } });
    playRight(env);
    const before = env.word('うえ');
    expect(env.task('meaning')).toMatchObject({ text: 'うえ', round: { n: 2, size: 3 } });
    env.answer('unknown');
    env.next();
    env.answer('wrong');
    expect(session.feedback.value?.promise).toEqual([]);
    expect(session.roundMisses.value).toEqual([2]);
    expect(env.word('うえ')).toEqual(before);
    expect(env.log.filter((line) => line.startsWith('round'))).toHaveLength(2);
    expect(asked).not.toHaveBeenCalled();
    const last = session.word.value;
    env.next();
    off();

    expect(session.phase.value).toBe('words');
    expect(asked).toHaveBeenCalledOnce();
    expect(session.summary.value).toBeNull();
    expect(session.words.value).toMatchObject({
      checked: 2,
      errors: [
        { word: { text: 'あお' }, chosen: last?.kind === 'meaning' ? last.chosen : undefined },
        { word: { text: 'うえ' }, chosen: null },
      ],
      introduced: [{ text: 'うえ' }],
      learned: [],
      waiting: 0,
      clean: false,
      milestone: null,
    });
    // The end is kept, and the session is none of the kana.
    session.leave();
    expect(session.phase.value).toBe('words');
    env.timers.drain();
    expect(env.store.view.value?.stats).toMatchObject({ started: 1, finished: 1 });
  });

  it('promises only the words the round has a place for', async () => {
    const rows = ['あお', 'いえ', 'うえ', 'えき', 'おけ', 'かお', 'きく'];
    const env = await setup({ rows, due: rows });
    env.begin();
    const promises: number[] = [];
    for (let n = 0; n < rows.length; n++) {
      env.read();
      env.answer('unknown');
      promises.push(env.session.feedback.value?.promise.length ?? -1);
      env.next();
    }
    expect(promises).toEqual(rows.map((_, i) => (i < ROUND_MAX ? 1 : 0)));
    expect(env.task('break')).toMatchObject({ round: { size: ROUND_MAX } });
  });

  it('with nothing wrong is clean, and introduces what the day allows', async () => {
    const env = await setup({ rows: ['あお', 'いえ', 'うえ', 'えき', 'おけ'], due: ['あお'] });
    env.begin();
    expect(env.session.total).toBe(1 + WORDS_NEW[0]);
    playToEnd(env);
    expect(env.session.words.value).toMatchObject({ checked: 1, errors: [], clean: true });
    expect(env.session.words.value?.introduced).toHaveLength(WORDS_NEW[0]);
  });

  it('with nothing to ask stays idle and writes nothing', async () => {
    const env = await setup({ rows: ['さけ'] });
    env.begin();
    expect(env.session.phase.value).toBe('idle');
    expect(env.session.task.value).toBeNull();
    expect(env.log).toEqual(['words']);
  });

  it('plays 30 tasks of a random learner to the end, and its log folds to the same words', async () => {
    const texts = KANA.flatMap((a) => KANA.flatMap((b) => (a === b ? [] : [a + b]))).slice(0, 50);
    const env = await setup({ rows: texts, due: texts.slice(0, 40), seed: 11 });
    const { session, timers, clock } = env;
    const rng = seededRng(21);
    env.begin();
    const given = new Set<number>();
    for (let step = 0; session.phase.value !== 'words'; step++) {
      if (step > 1000) throw new Error('the session does not end');
      const task = session.task.value;
      if (task === null) throw new Error('no task');
      if (session.phase.value === 'waiting') {
        if (session.word.value?.kind === 'new' && rng.next() < 0.4) session.second();
        else env.next();
        continue;
      }
      if (task.round === null) given.add(task.n);
      expect(task.n).toBeLessThanOrEqual(session.total);
      const luck = rng.next();
      if (task.kind === 'word') env.read(luck < 0.2 ? 'qq' : '');
      else if (task.kind === 'meaning') {
        env.answer(luck < 0.6 ? 'right' : luck < 0.8 ? 'wrong' : 'unknown');
        if (session.phase.value === 'answered') timers.flush();
      } else playRight(env);
      clock.time += 2000;
    }
    expect(given.size).toBe(SESSION_TASKS);
    expect(session.total).toBe(SESSION_TASKS);

    timers.drain();
    await env.store.flush();
    const state = env.store.liveModelState();
    const folded = await readyStore(clock, timers, env.db);
    expect(folded.liveModelState()?.words).toEqual(state?.words);
    expect(folded.liveModelState()?.items).toEqual(state?.items);
    const end = session.words.value;
    const names = (list: readonly { readonly key: string }[] | undefined): readonly string[] =>
      (list ?? []).map((item) => item.key).sort();
    const held = [...(state?.words.keys() ?? [])];
    const due = new Set<WordKey>(texts.slice(0, 40).map((text) => `word:${text}` as const));
    expect(names(end?.introduced)).toEqual(held.filter((each) => !due.has(each)).sort());
    expect(end?.waiting).toBeGreaterThanOrEqual(10);
  });
});
