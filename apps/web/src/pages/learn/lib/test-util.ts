import { describe, foldLog } from '@nekotype/model';
import type { LearnView, SetWord, SpareMeaning } from '@nekotype/model';
import { LEARN_GAPS, answer, intro, learnAts } from '@nekotype/model/testing';
import { signal } from '@preact/signals';
import { vi } from 'vitest';
import type {
  AudioProvider,
  Clock,
  LearnKanaKey,
  LogEvent,
  MeaningKey,
  Rng,
  Scheduler,
  TimeoutHandle,
} from '@nekotype/shared/types';
import { createLearnStore, keyOf } from '@/entities/learn';
import type { LearnStore } from '@/entities/learn';
import type { LoadedSet, SetItem, WordItem } from '@/entities/prompt';
import { wordEntry } from '@nekotype/model/session';
import type { WordEntry } from '@nekotype/model/session';
import { createMemoryDb } from '@/shared/lib';
import type { Db } from '@/shared/lib';
import type { LearnSessionDeps } from '../model/session';
import { SESSION_FEATURES } from './constants';

export { LEARN_GAPS, answer, intro, learnAts };

/** Mulberry32: a small seeded generator with good low bits, for statistical tests. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** The key of a kana, by its script. */
export const key = (kana: string): LearnKanaKey =>
  keyOf(/^[ァ-ヺ]/.test(kana) ? 'katakana' : 'hiragana', kana);

/** A session's words and features in a test: no words, and the kinds the screen draws. */
export const noWords: Pick<LearnSessionDeps, 'words' | 'items' | 'features'> = {
  words: [],
  items: new Map(),
  features: SESSION_FEATURES,
};

/** An audio provider of mocks that can play everything, with nothing playing. */
export function fakeAudio() {
  return {
    play: vi.fn<AudioProvider['play']>(),
    canPlay: vi.fn<AudioProvider['canPlay']>(() => true),
    left: vi.fn<AudioProvider['left']>(() => 0),
    stop: vi.fn<AudioProvider['stop']>(),
  };
}

/**
 * The sound of a session in a test: the provider and the switch. Off, as in the browser tests: on, a
 * listening takes the place of half the recognitions, so only a test of the sound turns it on.
 */
export function fakeSound(on = false) {
  const soundOn = signal(on);
  return {
    audio: fakeAudio(),
    soundOn,
    setSound: (next: boolean) => {
      soundOn.value = next;
    },
  };
}

/** As many copies as open the words of a session (`WORDS_START` of the model). */
const COPIES = 25;

/** The particle は inside a word, by its token, as the content has it. */
const PARTICLES: Readonly<Record<string, number>> = { こんにちは: 4, ってことは: 3 };

export function hintsOf(text: string): Pick<WordItem, 'readingHints'> {
  const tokenIndex = PARTICLES[text];
  return tokenIndex === undefined ? {} : { readingHints: [{ tokenIndex, learner: ['wa'] }] };
}

/**
 * The words of a session in a test, with a meaning each: as many copies of them as open the words.
 * `rest` is there once, as a word that is not readable yet. In こんにちは the last は is the particle.
 */
export function wordsOf(
  texts: readonly string[],
  rest: readonly string[] = [],
): Pick<LearnSessionDeps, 'words' | 'items' | 'features'> {
  const read = (text: string): WordEntry => {
    const entry = wordEntry(text);
    if (entry === null) throw new Error(`${text} is no word`);
    return entry;
  };
  const items = new Map<string, WordItem>(
    [...texts, ...rest].map((text) => [
      text,
      {
        id: `w:${read(text).track}:${text}`,
        text,
        meaning: `meaning of ${text}`,
        short: `meaning of ${text}`,
        set: null,
        ...hintsOf(text),
      },
    ]),
  );
  return {
    words: [...Array.from({ length: COPIES }, () => texts.map(read)).flat(), ...rest.map(read)],
    items,
    features: SESSION_FEATURES,
  };
}

/** A word of the set in a test: a noun without a group or a hint unless it says otherwise. */
export type SetRow = Partial<Pick<SetWord, 'cls' | 'groups'>> &
  Partial<Pick<SetItem, 'hint' | 'names'>> & { readonly text: string };

/** A set of words for a word session, each with a meaning, and 4 spare nouns of each track. */
export function loadedSetOf(rows: readonly SetRow[]): LoadedSet {
  const words: SetWord[] = [];
  const spares: SpareMeaning[] = [];
  const byKey = new Map<MeaningKey, SetItem>();
  const item = (key: MeaningKey, name: string, text: string | null): SetItem => ({
    key,
    text,
    also: null,
    meaning: { en: `meaning of ${name}`, ru: `значение ${name}` },
    hint: {},
    names: {},
  });
  for (const { text, cls = 'noun', groups = [], hint = {}, names = {} } of rows) {
    const entry = wordEntry(text);
    if (entry === null) throw new Error(`${text} is no word`);
    const key = `word:${text}` as const;
    words.push({ key, entry, also: null, cls, groups });
    byKey.set(key, { ...item(key, text, text), hint, names });
  }
  for (const track of ['hiragana', 'katakana'] as const) {
    for (let i = 1; i <= 4; i++) {
      const key = `spare:${track}-${i}` as const;
      spares.push({ key, track, cls: 'noun', groups: [] });
      byKey.set(key, item(key, `${track} ${i}`, null));
    }
  }
  const byText = new Map(
    [...byKey.values()].flatMap((each) => (each.text === null ? [] : [[each.text, each] as const])),
  );
  return { set: { words, spares }, byText, byKey };
}

/** Tests only: numbers the events of one device and folds them into a view. */
export function viewOfEvents(events: readonly LogEvent[]): LearnView {
  const numbered = events.map((event, index) => ({ ...event, dev: 'd1', n: index + 1 }));
  const snapshot = foldLog(numbered, { stats: true }).snapshot();
  if (snapshot.stats === null) throw new Error('the fold has no statistics');
  return describe(snapshot.state, snapshot.stats);
}

/** An introduction and five fast, correct recalls, each after its step: learned at the end. */
export function learnedEvents(kana: string, at: number): LogEvent[] {
  return [
    intro(key(kana), { at }),
    ...learnAts(at).map((t) => answer(key(kana), { at: t, ms: 900 })),
  ];
}

export class Clock0 implements Clock {
  time = 1_700_000_000_000;
  now(): number {
    return this.time;
  }
}

export class Timers implements Scheduler {
  private nextId = 1;
  readonly tasks = new Map<number, () => void>();
  setTimeout(fn: () => void): TimeoutHandle {
    const id = this.nextId++;
    this.tasks.set(id, fn);
    return { id };
  }
  clearTimeout(handle: TimeoutHandle): void {
    if (typeof handle.id === 'number') this.tasks.delete(handle.id);
  }
  setInterval(fn: () => void): TimeoutHandle {
    return this.setTimeout(fn);
  }
  clearInterval(handle: TimeoutHandle): void {
    this.clearTimeout(handle);
  }
  /** Runs the timers that are pending now, once. */
  flush(): void {
    const due = [...this.tasks.values()];
    this.tasks.clear();
    for (const fn of due) fn();
  }
  /** Runs timers until none is pending: an answer's record, then its pause, then the next task. */
  drain(): void {
    for (let round = 0; this.tasks.size > 0; round++) {
      if (round > 100) throw new Error('the timers never settle');
      this.flush();
    }
  }
}

let ids = 0;

/** A learn store on a memory database with the real model, loaded; the clock and timers are the test's. */
export async function readyStore(
  clock: Clock,
  scheduler: Scheduler,
  db: Db = createMemoryDb(),
): Promise<LearnStore> {
  const store = createLearnStore({
    db: () => Promise.resolve(db),
    clock,
    scheduler,
    loadModel: () => import('@nekotype/model'),
    newId: () => `018f0000-0000-7000-8000-${String(ids++).padStart(12, '0')}`,
    tz: () => -new Date().getTimezoneOffset(),
    facts: () => ({ sound: false, lang: 'en', touch: false }),
  });
  await store.init();
  return store;
}

/** Kana learned a month ago, so that their reviews are due: the session starts with them. */
export const dueLong =
  (...kana: string[]) =>
  (store: LearnStore, clock: Clock0): void => {
    for (const k of kana) learnKana(store, clock, k);
    clock.time += 30 * 86_400_000;
  };

/** Introduces a kana and answers it five times, fast and right, each after its step: it is learned. */
export function learnKana(store: LearnStore, clock: Clock0, kana: string): void {
  learnKey(store, clock, key(kana));
}

/** `learnKana` for a kana of either track, by its key. */
export function learnKey(store: LearnStore, clock: Clock0, k: LearnKanaKey): void {
  store.introduce(k);
  for (const gap of LEARN_GAPS) {
    clock.time += gap;
    store.recordAnswer({
      task: 'recall',
      key: k,
      ok: true,
      keystrokes: [{ t: 700, accepted: true }],
      hint: false,
      wrong: null,
      alt: null,
      misses: 0,
    });
  }
}

/**
 * Writes a log into `db` through a store of its own, the way the app would have, for a page test
 * that then renders the page on the same database. `build` plays the history on a clock it moves.
 */
export async function seedLog(
  db: Db,
  from: number,
  build: (store: LearnStore, clock: Clock0) => void,
): Promise<void> {
  const clock = new Clock0();
  clock.time = from;
  const timers = new Timers();
  const store = await readyStore(clock, timers, db);
  store.startSession();
  build(store, clock);
  timers.flush();
  await store.flush();
}
