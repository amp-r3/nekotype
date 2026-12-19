import { describe, it, expect } from 'vitest';
import { vi } from 'vitest';
import { trackRows } from '@nekotype/model';
import type { RowId } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { loadDictionaryPart } from '@/shared/i18n';
import { canonicalFor } from '@/entities/learn';
import type { LearnStore } from '@/entities/learn';
import { ANSWER_PAUSE_MS } from '../lib/constants';
import { createLearnSession } from './session';
import type { LearnSession, TaskPort } from './session';
import {
  Clock0,
  Timers,
  key as hira,
  learnKana,
  noWords,
  readyStore,
  seededRng,
} from '../lib/test-util';

// The placement test on the session core (P11 plan, D6): its opening screen, its rows, the `test`
// event of its first row, Leave, and its result.

await loadDictionaryPart('session');

const port = (): TaskPort => ({
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
});

/** A store that records rows until `recording.on` is false, as one that left `ready` would. */
type Gate = { on: boolean };

async function setup(seedLog?: (store: LearnStore, clock: Clock0) => void, gate?: Gate) {
  const clock = new Clock0();
  const scheduler = new Timers();
  const store = await readyStore(clock, scheduler);
  seedLog?.(store, clock);
  const session = createLearnSession({
    track: 'hiragana',
    ...noWords,
    store:
      gate === undefined
        ? store
        : {
            ...store,
            recordTokens: (input) => (gate.on ? store.recordTokens(input) : null),
          },
    clock,
    scheduler,
    rng: seededRng(7),
    audio: { play: vi.fn() },
    strictness: () => 'learner',
  });
  return { clock, scheduler, store, session };
}

type Env = Awaited<ReturnType<typeof setup>>;

function typeRomaji(session: LearnSession, text: string): void {
  for (const char of text) session.handleIntent({ kind: 'char', char });
}

/** The row on screen, typed right, or each kana skipped with Esc and its revealed romaji typed. */
function typeRow({ session, clock }: Env, how: 'right' | 'skip'): readonly LearnKanaKey[] {
  const task = session.task.value;
  if (task?.kind !== 'place') throw new Error(`not a row: ${task?.kind ?? 'none'}`);
  session.attach(port());
  clock.time += 3000;
  for (const key of task.keys) {
    if (how === 'skip') session.reveal();
    typeRomaji(session, canonicalFor(key));
  }
  return task.keys;
}

const rowsOf = (): readonly RowId[] => trackRows('hiragana').map((row) => row.id);
const stateOf = (env: Env, key: LearnKanaKey): string | undefined =>
  env.store.view.value?.kana.get(key)?.state;
const tested = (env: Env): number => env.store.view.value?.stats.tested.hiragana ?? -1;

describe('placement test: the opening screen (decision 181)', () => {
  it.each([
    ['from the start of the track', undefined, 'hiragana:k'],
    ['from a row to continue from', 'hiragana:m', 'hiragana:m'],
  ] as const)('names the first row it asks, %s (decision 220)', async (_, from, first) => {
    const env = await setup((store, clock) => {
      for (const kana of ['あ', 'い', 'う', 'え', 'お']) learnKana(store, clock, kana);
    });
    env.session.startTest('hiragana', from);
    expect(env.session.task.value).toMatchObject({ kind: 'break', from: first });
    env.session.advance();
    expect(env.session.task.value).toMatchObject({ kind: 'place', row: first });
  });

  it('opens every test with a screen of its own that logs nothing', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    expect(env.session.task.value).toEqual({
      kind: 'break',
      n: 0,
      round: null,
      of: 'test',
      keys: [],
      from: 'hiragana:vowels',
    });
    expect(env.session.phase.value).toBe('waiting');
    expect(env.session.total).toBe(rowsOf().length);
    env.scheduler.drain();
    expect(tested(env)).toBe(0);
    expect(env.store.view.value?.stats.started).toBe(0);
  });

  it('shows the first row on start, numbered by its place in the track', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    const task = env.session.task.value;
    expect(task).toMatchObject({ kind: 'place', n: 1, row: 'hiragana:vowels' });
    expect(task?.kind === 'place' ? [...task.keys].sort() : null).toEqual(
      ['あ', 'い', 'う', 'え', 'お'].map(hira).sort(),
    );
    expect(env.session.phase.value).toBe('task');
  });
});

describe('placement test: the rows (D5, D6)', () => {
  it('goes on to the next row after the pause, with no held screen and no tick marked', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    expect(env.session.phase.value).toBe('answered');
    // The record, then the pause: no screen waits for Enter.
    env.scheduler.flush();
    expect(env.session.phase.value).toBe('answered');
    expect(env.session.feedback.value).toBeNull();
    expect(env.session.misses.value).toEqual([]);
    env.scheduler.flush();
    expect(env.session.task.value).toMatchObject({ kind: 'place', n: 2, row: 'hiragana:k' });
    expect(ANSWER_PAUSE_MS).toBe(400);
  });

  it('introduces a right kana as learned and writes `test` with the first row only', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    const vowels = typeRow(env, 'right');
    env.scheduler.drain();
    expect(tested(env)).toBe(1);
    for (const key of vowels) expect(stateOf(env, key)).toBe('learned');
    const k = typeRow(env, 'right');
    env.scheduler.drain();
    expect(tested(env)).toBe(1);
    for (const key of k) expect(stateOf(env, key)).toBe('learned');
    // A test is no session.
    expect(env.store.view.value?.stats.started).toBe(0);
  });

  it('starts from the row `from`, numbered by its place in the track', async () => {
    const env = await setup();
    env.session.startTest('hiragana', 'hiragana:m');
    env.session.advance();
    expect(env.session.task.value).toMatchObject({
      kind: 'place',
      row: 'hiragana:m',
      n: rowsOf().indexOf('hiragana:m') + 1,
    });
  });

  it('skips the kana already introduced and a row with none left', async () => {
    const env = await setup((store, clock) => {
      for (const kana of ['あ', 'い', 'う', 'え', 'お', 'か']) learnKana(store, clock, kana);
    });
    env.session.startTest('hiragana');
    env.session.advance();
    const task = env.session.task.value;
    expect(task).toMatchObject({ kind: 'place', n: 2, row: 'hiragana:k' });
    expect(task?.kind === 'place' ? task.keys.length : 0).toBe(4);
  });

  it('ends after two rows in a row not known, with the result', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'skip');
    env.scheduler.drain();
    expect(env.session.task.value).toMatchObject({ kind: 'place', row: 'hiragana:k' });
    typeRow(env, 'skip');
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('result');
    expect(env.session.result.value).toEqual({
      track: 'hiragana',
      placed: [],
      total: 0,
      missed: ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ'].map(hira),
      next: 'hiragana:vowels',
      // Nothing introduced: a beginner is not offered to continue.
      continueFrom: null,
      left: false,
    });
    // Skipped kana stay new; the test still counts.
    expect(stateOf(env, hira('あ'))).toBe('locked');
    expect(tested(env)).toBe(1);
  });

  it('counts only the kana it asked, not those a sync brings in during the test', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    // The opening screen waits; meanwhile another device's kana arrive.
    learnKana(env.store, env.clock, 'さ');
    env.session.advance();
    typeRow(env, 'right');
    env.scheduler.drain();
    learnKana(env.store, env.clock, 'し');
    env.session.leave();
    expect(env.session.result.value?.left).toBe(true);
    expect(env.session.result.value?.placed).toEqual(['あ', 'い', 'う', 'え', 'お'].map(hira));
  });

  it('lists the placed kana in track order and the row learning starts from', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.scheduler.drain();
    typeRow(env, 'right');
    env.scheduler.drain();
    typeRow(env, 'skip');
    env.scheduler.drain();
    typeRow(env, 'skip');
    env.scheduler.drain();
    expect(env.session.result.value).toEqual({
      track: 'hiragana',
      placed: ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ'].map(hira),
      total: 10,
      missed: ['さ', 'し', 'す', 'せ', 'そ', 'た', 'ち', 'つ', 'て', 'と'].map(hira),
      next: 'hiragana:s',
      continueFrom: 'hiragana:n',
      left: false,
    });
  });
});

describe('placement test: a typo and the keys after the first (P16 plan, D3, D6)', () => {
  /** Starts the test at `row` and types it right, but `asked` as `text` (`<` is Backspace). */
  async function rowWith(row: RowId, asked: LearnKanaKey, text: string) {
    const env = await setup();
    env.session.startTest('hiragana', row);
    env.session.advance();
    const task = env.session.task.value;
    if (task?.kind !== 'place') throw new Error(`not a row: ${task?.kind ?? 'none'}`);
    env.session.attach(port());
    env.clock.time += 3000;
    for (const key of task.keys) {
      if (key !== asked) typeRomaji(env.session, canonicalFor(key));
      else
        for (const char of text) {
          if (char === '<') env.session.handleIntent({ kind: 'erase' });
          else typeRomaji(env.session, char);
        }
    }
    env.scheduler.drain();
    return env;
  }

  it('counts a kana with a wrong letter erased at once as known', async () => {
    const env = await rowWith('hiragana:n', hira('な'), 'ne<a');
    expect(stateOf(env, hira('な'))).toBe('learned');
  });

  it('takes a rejected key away on a reveal, and counts the kana as not known (D7, D8)', async () => {
    const env = await setup();
    env.session.startTest('hiragana', 'hiragana:n');
    env.session.advance();
    const task = env.session.task.value;
    if (task?.kind !== 'place') throw new Error('not a row');
    const missed: string[] = [];
    env.session.attach({ ...port(), setMissed: (keys) => missed.push(keys) });
    const [first, ...rest] = task.keys;
    if (first === undefined) throw new Error('an empty row');
    typeRomaji(env.session, 'q');
    expect(env.session.rejected.value).toBe(true);
    env.session.reveal();
    expect(missed.at(-1)).toBe('');
    expect(env.session.rejected.value).toBe(false);
    for (const key of [first, ...rest]) typeRomaji(env.session, canonicalFor(key));
    env.scheduler.drain();
    expect(stateOf(env, first)).not.toBe('learned');
  });

  it('counts ひ typed `f`, `u` as not known: it named ふ', async () => {
    const env = await rowWith('hiragana:h', hira('ひ'), 'fuhi');
    expect(stateOf(env, hira('ひ'))).not.toBe('learned');
    expect(stateOf(env, hira('は'))).toBe('learned');
  });
});

describe('placement test: leaving (D6)', () => {
  it('returns with nothing in the log when left before a row is recorded', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.leave();
    expect(env.session.phase.value).toBe('idle');
    env.session.startTest('hiragana');
    env.session.advance();
    env.session.attach(port());
    typeRomaji(env.session, 'a');
    env.session.leave();
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('idle');
    expect(env.session.result.value).toBeNull();
    expect(tested(env)).toBe(0);
  });

  it('shows the result when left once a row is recorded', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.scheduler.drain();
    env.session.leave();
    expect(env.session.phase.value).toBe('result');
    expect(env.session.result.value).toMatchObject({ next: 'hiragana:k' });
    expect(env.session.result.value?.placed).toHaveLength(5);
    // The screen going away keeps the result.
    env.session.leave();
    expect(env.session.phase.value).toBe('result');
  });

  it('shows the result at once when left during the pause after a recorded row', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.scheduler.flush();
    expect(env.session.phase.value).toBe('answered');
    env.session.leave();
    expect(env.session.phase.value).toBe('result');
    expect(env.session.result.value?.placed).toHaveLength(5);
    // The pause is over and no row follows.
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('result');
  });

  it('records a row typed just before Leave, then shows the result', async () => {
    const env = await setup();
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.session.leave();
    expect(env.session.phase.value).toBe('answered');
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('result');
    expect(env.session.result.value?.placed).toHaveLength(5);
    expect(tested(env)).toBe(1);
  });
});

describe('placement test: a row the store cannot record', () => {
  it('stops the test before any row is recorded, as Leave would', async () => {
    const gate = { on: false };
    const env = await setup(undefined, gate);
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('idle');
    expect(env.session.result.value).toBeNull();
    expect(tested(env)).toBe(0);
  });

  it('ends with the result of the rows recorded, the lost row counting as not known', async () => {
    const gate = { on: true };
    const env = await setup(undefined, gate);
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.scheduler.drain();
    gate.on = false;
    const k = typeRow(env, 'right');
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('result');
    expect(env.session.result.value).toEqual({
      track: 'hiragana',
      placed: ['あ', 'い', 'う', 'え', 'お'].map(hira),
      total: 5,
      missed: [],
      next: 'hiragana:k',
      continueFrom: 'hiragana:k',
      left: true,
    });
    for (const key of k) expect(stateOf(env, key)).toBe('locked');
  });

  it('returns with nothing when left while a row that cannot be recorded settles', async () => {
    const gate = { on: false };
    const env = await setup(undefined, gate);
    env.session.startTest('hiragana');
    env.session.advance();
    typeRow(env, 'right');
    env.session.leave();
    expect(env.session.phase.value).toBe('answered');
    env.scheduler.drain();
    expect(env.session.phase.value).toBe('idle');
    expect(env.session.result.value).toBeNull();
  });
});

describe('placement test: the track', () => {
  it('runs the test of the track it was started on, whatever the session track', async () => {
    const env = await setup();
    env.session.startTest('katakana');
    expect(env.session.track).toBe('katakana');
    expect(env.session.total).toBe(trackRows('katakana').length);
    env.session.advance();
    expect(env.session.task.value).toMatchObject({ kind: 'place', row: 'katakana:vowels' });
  });
});
