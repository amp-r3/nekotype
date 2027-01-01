import { effect } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@nekotype/model';
import type { WordEntry } from '@nekotype/model/session';
import { wordEntry } from '@nekotype/model/session';
import type {
  AudioProvider,
  Clock,
  LearnKanaKey,
  Scheduler,
  TimeoutHandle,
} from '@nekotype/shared/types';
import { loadDictionaryPart } from '@/shared/i18n';
import { canonicalFor } from '@/entities/learn';
import type { LearnStore } from '@/entities/learn';
import {
  Clock0,
  Timers,
  fakeAudio,
  fakeSound,
  key,
  learnKana,
  noWords,
  readyStore,
  seededRng,
  wordsOf,
} from '../lib/test-util';
import { ANSWER_PAUSE_MS } from '../lib/constants';
import { createLearnSession } from './session';
import type { LearnSession, LearnSessionDeps, TaskPort, TaskView } from './session';

// What is heard in a session (docs/spec/learning-sound.md, "What is heard in a session"; P10,
// acceptance 2 and 8), on the real store and the real plan.

await loadDictionaryPart('session');

const noPort: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};

/** A clock and its timers on one time line, so that what comes first is what is due first. */
class TimeLine implements Clock, Scheduler {
  time = 1_700_000_000_000;
  private nextId = 1;
  private readonly tasks = new Map<number, { readonly at: number; readonly fn: () => void }>();
  now(): number {
    return this.time;
  }
  setTimeout(fn: () => void, ms: number): TimeoutHandle {
    const id = this.nextId++;
    this.tasks.set(id, { at: this.time + ms, fn });
    return { id };
  }
  clearTimeout({ id }: TimeoutHandle): void {
    if (typeof id === 'number') this.tasks.delete(id);
  }
  setInterval(fn: () => void, ms: number): TimeoutHandle {
    return this.setTimeout(fn, ms);
  }
  clearInterval(handle: TimeoutHandle): void {
    this.clearTimeout(handle);
  }
  pass(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      const [next] = [...this.tasks].filter(([, { at }]) => at <= end).sort(byTime);
      if (next === undefined) break;
      const [id, { at, fn }] = next;
      this.tasks.delete(id);
      this.time = Math.max(this.time, at);
      fn();
    }
    this.time = end;
  }
}
const byTime = (
  [a, { at: atA }]: readonly [number, { readonly at: number }],
  [b, { at: atB }]: readonly [number, { readonly at: number }],
): number => atA - atB || a - b;

type Options = {
  readonly seedLog?: (store: LearnStore, clock: Clock0) => void;
  readonly seed?: number;
  readonly on?: boolean;
  readonly audio?: AudioProvider;
  readonly words?: Pick<LearnSessionDeps, 'words' | 'items' | 'features'>;
};

async function setup({ seedLog, seed = 7, on = true, audio, words = noWords }: Options = {}) {
  const seedClock = new Clock0();
  const seedTimers = new Timers();
  const line = new TimeLine();
  // The log is seeded on the clock of the helpers; the session then runs on the time line.
  let seeding = true;
  const store = await readyStore(
    { now: () => (seeding ? seedClock.now() : line.now()) },
    seedTimers,
  );
  store.startSession();
  seedLog?.(store, seedClock);
  seeding = false;
  line.time = seedClock.time;
  const sound = fakeSound(on);
  const session = createLearnSession({
    track: 'hiragana',
    ...words,
    store,
    clock: line,
    scheduler: line,
    rng: seededRng(seed),
    ...sound,
    ...(audio === undefined ? {} : { audio }),
    strictness: () => 'learner',
  });
  return { line, store, session, sound: sound.audio, soundOn: sound.soundOn };
}

const typeRomaji = (session: LearnSession, text: string): void => {
  for (const char of text) session.handleIntent({ kind: 'char', char });
};

type How = 'right' | 'wrong' | 'revealed';

/** Answers the task on screen, which is attached; a break, a word and a run right. */
function answer(session: LearnSession, task: TaskView, how: How): void {
  switch (task.kind) {
    case 'introduction':
    case 'rule':
      typeRomaji(session, task.romaji);
      return;
    case 'recall':
    case 'build':
      if (how === 'wrong') typeRomaji(session, 'qq');
      if (how === 'revealed') session.reveal();
      typeRomaji(session, canonicalFor(task.key));
      return;
    case 'recognition':
    case 'contrast':
    case 'transfer':
      session.choose(
        how === 'right'
          ? task.options.indexOf(task.key)
          : task.options.findIndex((each) => each !== task.key),
      );
      return;
    case 'script': {
      const right = task.key.startsWith('hiragana:') ? 0 : 1;
      session.choose(how === 'right' ? right : 1 - right);
      return;
    }
    case 'mismatch':
      session.choose(how === 'right' ? task.index : task.index === 0 ? 1 : 0);
      return;
    case 'word':
      typeRomaji(session, task.reading);
      return;
    case 'run':
    case 'place':
      typeRomaji(session, task.keys.map(canonicalFor).join(''));
      return;
    case 'break':
    case 'meaning':
    case 'sentence':
      throw new Error(`nothing to answer in ${task.kind}`);
  }
}

const ENDED: readonly string[] = ['summary', 'result', 'read', 'words', 'idle'];

/** Plays the session on; `each` hears of every task once it is attached and once it is answered. */
function play(
  { line, session }: Pick<Awaited<ReturnType<typeof setup>>, 'line' | 'session'>,
  each: (task: TaskView, how: How, step: 'shown' | 'answered') => void = () => undefined,
): void {
  const hows: readonly How[] = ['right', 'wrong', 'revealed'];
  for (let n = 0; !ENDED.includes(session.phase.value); n++) {
    if (n > 400) throw new Error('the session does not end');
    const task = session.task.value;
    if (task === null) throw new Error('no task');
    if (session.phase.value === 'waiting') {
      session.advance();
      continue;
    }
    const how = hows[n % 3] ?? 'right';
    session.attach(noPort);
    line.pass(300);
    each(task, how, 'shown');
    answer(session, task, how);
    line.pass(0);
    each(task, how, 'answered');
    line.pass(ANSWER_PAUSE_MS);
  }
}

const VOWELS = ['あ', 'い', 'う', 'え', 'お'];
const HIRAGANA = Array.from('あいうえおかきくけこさしすせそたちつてとなにぬねの');
const learned =
  (...kana: string[]) =>
  (store: LearnStore, clock: Clock0): void => {
    for (const each of kana) learnKana(store, clock, each);
    clock.time += 30 * DAY_MS;
  };

describe('what is heard in a learning session', () => {
  it('is the kana of each task: of an introduction as it is shown, of any other as its answer ends', async () => {
    const heard = new Map<string, Set<How>>();
    const plays: Options[] = [
      ...[1, 2, 3].map((seed) => ({
        seed,
        seedLog: learned(...HIRAGANA),
        words: wordsOf(['あい', 'ねこ', 'いぬ', 'さけ', 'たこ']),
      })),
      { seedLog: learned(...HIRAGANA, 'が', 'ぎ') },
      // From zero: introductions.
      {},
    ];
    for (const options of plays) {
      const env = await setup(options);
      env.session.start();
      play(env, (task, how, step) => {
        const played = env.sound.play.mock.calls.map(([each, late]) => [each, late !== undefined]);
        env.sound.play.mockClear();
        const own = 'key' in task ? task.key : null;
        const silent = ['word', 'run', 'rule'].includes(task.kind);
        const now = task.kind === 'introduction' ? 'shown' : 'answered';
        expect(played, `${task.kind}, ${how}, ${step}`).toEqual(
          silent || step !== now ? [] : [[own, step === 'shown']],
        );
        heard.set(task.kind, (heard.get(task.kind) ?? new Set()).add(how));
      });
    }
    expect([...heard.keys()].sort()).toEqual(
      expect.arrayContaining(['build', 'introduction', 'recall', 'recognition', 'run', 'word']),
    );
    for (const kind of ['recall', 'recognition']) expect(heard.get(kind)?.size, kind).toBe(3);
  });

  it('is nothing by itself while the switch is off', async () => {
    const env = await setup({ seedLog: learned(...VOWELS), on: false });
    env.session.start();
    play(env);
    expect(env.session.phase.value).toBe('summary');
    expect(env.sound.play).not.toHaveBeenCalled();
  });
});

describe('the sound of an introduction', () => {
  it('waits for the end of the last one', async () => {
    const env = await setup();
    env.session.start();
    env.sound.left.mockReturnValue(120);
    env.session.attach(noPort);
    env.line.pass(119);
    expect(env.sound.play).not.toHaveBeenCalled();
    env.line.pass(1);
    expect(env.sound.play.mock.calls.map(([each]) => each)).toEqual([key('あ')]);
  });

  it('is played once, though the task comes on screen again', async () => {
    const env = await setup();
    env.session.start();
    env.session.attach(noPort);
    env.session.attach(noPort);
    env.line.pass(500);
    expect(env.sound.play).toHaveBeenCalledTimes(1);
  });

  it('may come late until the answer, and no longer', async () => {
    const env = await setup();
    env.session.start();
    env.session.attach(noPort);
    env.line.pass(0);
    const late = env.sound.play.mock.calls[0]?.[1];
    expect(late?.()).toBe(true);
    typeRomaji(env.session, 'a');
    expect(late?.()).toBe(false);
    env.line.pass(ANSWER_PAUSE_MS);
    // The next introduction has a sound of its own.
    expect(env.session.task.value).toMatchObject({ kind: 'introduction', key: key('い') });
    expect(late?.()).toBe(false);
  });

  it('is dropped by an answer that comes before it', async () => {
    const env = await setup();
    env.session.start();
    env.sound.left.mockReturnValue(120);
    env.session.attach(noPort);
    typeRomaji(env.session, 'a');
    env.line.pass(ANSWER_PAUSE_MS);
    expect(env.sound.play).not.toHaveBeenCalled();
  });
});

describe('`listen again` (acceptance 6)', () => {
  const heard = (env: Awaited<ReturnType<typeof setup>>): readonly LearnKanaKey[] =>
    env.sound.play.mock.calls.map(([each]) => each);

  it('plays the sound of an introduction again, until its answer', async () => {
    const env = await setup();
    env.session.start();
    env.session.attach(noPort);
    env.line.pass(0);
    expect(env.session.hears.value).toBe(true);
    env.session.listen();
    expect(heard(env)).toEqual([key('あ'), key('あ')]);
    // As the first time, it may come late.
    const late = env.sound.play.mock.calls[1]?.[1];
    expect(late?.()).toBe(true);
    typeRomaji(env.session, 'a');
    expect(late?.()).toBe(false);
    expect(env.session.hears.value).toBe(false);
    env.session.listen();
    expect(heard(env)).toHaveLength(2);
  });

  it('takes the place of the sound that still waits for the last one', async () => {
    const env = await setup();
    env.session.start();
    env.sound.left.mockReturnValue(120);
    env.session.attach(noPort);
    env.session.listen();
    env.line.pass(500);
    expect(heard(env)).toEqual([key('あ')]);
  });

  it('is nothing while the switch is off, and is back with it', async () => {
    const env = await setup({ on: false });
    env.session.start();
    env.session.attach(noPort);
    expect(env.session.hears.value).toBe(false);
    env.session.listen();
    expect(env.sound.play).not.toHaveBeenCalled();
    env.session.toggleSound();
    expect(env.session.hears.value).toBe(true);
    env.session.listen();
    expect(heard(env)).toEqual([key('あ')]);
  });

  it('is nothing on a task that is not heard before its answer', async () => {
    const env = await setup({ seedLog: learned(...VOWELS) });
    env.session.start();
    env.session.attach(noPort);
    expect(env.session.task.value?.kind).not.toBe('introduction');
    expect(env.session.hears.value).toBe(false);
    env.session.listen();
    expect(env.sound.play).not.toHaveBeenCalled();
  });
});

describe('the switch and the end of a session', () => {
  it('turned off stops the sound and what waits; turned on the next task is heard', async () => {
    const env = await setup();
    env.session.start();
    env.sound.left.mockReturnValue(120);
    env.session.attach(noPort);
    env.session.toggleSound();
    expect(env.soundOn.value).toBe(false);
    expect(env.sound.stop).toHaveBeenCalledTimes(1);
    env.line.pass(500);
    expect(env.sound.play).not.toHaveBeenCalled();
    env.session.toggleSound();
    expect(env.soundOn.value).toBe(true);
    expect(env.sound.stop).toHaveBeenCalledTimes(1);
    typeRomaji(env.session, 'a');
    env.line.pass(ANSWER_PAUSE_MS);
    env.session.attach(noPort);
    env.line.pass(120);
    expect(env.sound.play.mock.calls.map(([each]) => each)).toEqual([key('い')]);
  });

  it('leaving stops the sound and what waits', async () => {
    const env = await setup();
    env.session.start();
    env.session.attach(noPort);
    env.session.leave();
    expect(env.sound.stop).toHaveBeenCalledTimes(1);
    env.line.pass(500);
    expect(env.sound.play).not.toHaveBeenCalled();
  });

  it('the sound of the last answer goes on over the summary', async () => {
    const env = await setup({ seedLog: learned(...VOWELS) });
    env.session.start();
    play(env);
    // The screen of the session goes with the summary, and leaves it.
    env.session.leave();
    expect(env.sound.stop).not.toHaveBeenCalled();
  });
});

describe('the other sessions', () => {
  it('a reading has the kana of its round', async () => {
    const env = await setup({ seedLog: learned(...VOWELS) });
    const words = ['あい', 'うえ', 'いえ', 'おい'].flatMap((text): WordEntry[] => {
      const entry = wordEntry(text);
      return entry === null ? [] : [entry];
    });
    env.session.startReading(words);
    const kinds: string[] = [];
    let missed = false;
    for (let n = 0; env.session.phase.value !== 'read'; n++) {
      if (n > 100) throw new Error('the reading does not end');
      const task = env.session.task.value;
      if (env.session.phase.value === 'waiting' || task === null) {
        env.session.advance();
        continue;
      }
      env.session.attach(noPort);
      if (!missed) typeRomaji(env.session, 'qq');
      missed = true;
      answer(env.session, task, 'right');
      env.line.pass(ANSWER_PAUSE_MS);
      kinds.push(...env.sound.play.mock.calls.map(() => task.kind));
      env.sound.play.mockClear();
    }
    expect(kinds).toEqual(['recall']);
  });

  it('a row of the placement test is silent', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    const task = env.session.task.value;
    if (task?.kind !== 'place') throw new Error('no row');
    env.session.attach(noPort);
    answer(env.session, task, 'right');
    env.line.pass(ANSWER_PAUSE_MS);
    expect(env.sound.play).not.toHaveBeenCalled();
  });
});

describe('nothing waits for a sound (acceptance 8)', () => {
  /** When each phase began, from the start of the session, and with which task. */
  async function phases(options: Options): Promise<readonly string[]> {
    const env = await setup({ seedLog: learned(...VOWELS), ...options });
    const start = env.line.time;
    const seen: string[] = [];
    const stop = effect(() => {
      const { kind, n } = env.session.task.value ?? { kind: '', n: 0 };
      seen.push(`${String(env.line.time - start)} ${env.session.phase.value} ${kind} ${String(n)}`);
    });
    env.session.start();
    play(env);
    stop();
    return seen;
  }

  it.each<[string, () => AudioProvider]>([
    ['is missing or fails', () => ({ ...fakeAudio(), canPlay: () => false })],
    ['is late', () => ({ ...fakeAudio(), canPlay: () => false, left: () => 520 })],
    ['plays', fakeAudio],
  ])('with one that %s the phases are those of a silent session', async (_, audio) => {
    const silent = await phases({ on: false });
    expect(silent.length).toBeGreaterThan(60);
    expect(await phases({ audio: audio() })).toEqual(silent);
  });
});
