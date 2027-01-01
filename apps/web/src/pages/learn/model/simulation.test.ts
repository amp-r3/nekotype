import { describe, it, expect } from 'vitest';
import { trackItems } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { dependenciesOf } from '@/entities/learn';
import { canonicalFor } from '@/entities/learn';
import { createLearnSession } from './session';
import type { LearnSession, TaskPort } from './session';
import { Clock0, Timers, noWords, readyStore, seededRng, fakeSound } from '../lib/test-util';

const KEY_MS = 250;
/**
 * The time a task takes before its keys: since ADR 131 a kana counts a recall only once its step
 * has passed, so the sessions must last as long as real ones (some 2–3 minutes) for steps to pass.
 */
const THINK_MS = 4000;
const SESSIONS = 40;
/** Two sittings a day. */
const BETWEEN_SESSIONS_MS = 12 * 3_600_000;

const noPort: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};

const kanaOf = (key: LearnKanaKey): string => key.slice(key.indexOf(':') + 1);

/**
 * A learner who gets better with practice: the chance of a mistake on a kana falls from 30 % with
 * every answer to 2 %, each task takes 4 s and every key 250 ms. Forty sessions of hiragana from zero, two a
 * day, show that the planner neither introduces a kana before its parts are learned nor stalls.
 */
async function simulate(sound: boolean) {
  const clock = new Clock0();
  const timers = new Timers();
  const store = await readyStore(clock, timers);
  const rng = seededRng(1);
  const answered = new Map<LearnKanaKey, number>();
  const seen = new Set<LearnKanaKey>();
  const violations: string[] = [];
  const introducedAfter: number[] = [];

  const checkIntroductions = (): void => {
    const view = store.view.value;
    if (view === null) return;
    for (const [key, kana] of view.kana) {
      if (kana.state === 'locked' || seen.has(key)) continue;
      seen.add(key);
      for (const dep of dependenciesOf('hiragana', kanaOf(key))) {
        const state = view.kana.get(dep)?.state;
        if (state !== 'learned' && state !== 'mastered') {
          violations.push(`${key} introduced before ${dep} was learned`);
        }
      }
    }
  };

  const type = (session: LearnSession, text: string): void => {
    for (const char of text) {
      clock.time += KEY_MS;
      session.handleIntent({ kind: 'char', char });
    }
  };

  for (let n = 0; n < SESSIONS; n++) {
    const session = createLearnSession({
      track: 'hiragana',
      ...noWords,
      store,
      clock,
      scheduler: timers,
      rng,
      ...fakeSound(sound),
      strictness: () => 'learner',
    });
    session.start();
    while (session.phase.value !== 'summary') {
      const task = session.task.value;
      if (task === null) throw new Error('no task');
      clock.time += THINK_MS;
      // The round opens with a screen of its own.
      if (task.kind === 'break') {
        session.advance();
        continue;
      }
      // The session has no words.
      if (task.kind === 'word' || task.kind === 'rule' || task.kind === 'meaning') {
        throw new Error('a word');
      }
      session.attach(noPort);
      if (task.kind === 'place' || task.kind === 'sentence') {
        throw new Error(`a learning session gives no ${task.kind}`);
      }
      if (task.kind === 'run') {
        // A fluency run, typed right; its kana are in the plan once each.
        type(session, task.keys.map(canonicalFor).join(''));
        for (const key of task.keys) answered.set(key, (answered.get(key) ?? 0) + 1);
        timers.drain();
        if (session.phase.value === 'waiting') session.advance();
        timers.drain();
        continue;
      }
      const done = answered.get(task.key) ?? 0;
      const mistake = rng.next() < Math.max(0.02, 0.3 * 0.7 ** done);
      if (task.kind === 'introduction') {
        type(session, task.romaji);
      } else if (task.kind === 'recall' || task.kind === 'build') {
        if (mistake) type(session, 'q');
        type(session, canonicalFor(task.key));
        answered.set(task.key, done + 1);
      } else {
        // A recognition, a contrast and a transfer pick among kana; hiragana or katakana? picks a script
        // (hiragana first); find the error picks a card of the word.
        const [right, wrong] =
          task.kind === 'script'
            ? [task.key.startsWith('hiragana:') ? 0 : 1, task.key.startsWith('hiragana:') ? 1 : 0]
            : task.kind === 'mismatch'
              ? [task.index, task.index === 0 ? 1 : 0]
              : [task.options.indexOf(task.key), task.options.findIndex((key) => key !== task.key)];
        session.choose(mistake ? wrong : right);
        answered.set(task.key, done + 1);
      }
      timers.drain();
      // A wrong answer is held until the learner goes on.
      if (session.phase.value === 'waiting') session.advance();
      timers.drain();
      checkIntroductions();
    }
    clock.time += BETWEEN_SESSIONS_MS;
    introducedAfter.push(store.view.value?.introduced.hiragana ?? 0);
  }
  return { violations, introduced: introducedAfter, view: store.view.value };
}

describe('simulation: 40 learning sessions of hiragana from zero', () => {
  // With the sound on, tasks by ear take the place of half the choices. Measured with 60 seeds in two
  // time zones, whose days cut the sittings differently: 52.1 kana on average in place of 52.6, and a
  // run of three sessions without a new kana is rare in both (12 of 120 and 7 of 120).
  it.each([
    ['without sound', false, 2],
    ['with tasks by ear', true, 3],
  ])(
    'never introduces a kana before its parts are learned, and does not stall: %s',
    async (_, sound, stall) => {
      const result = await simulate(sound);
      // Measured with seededRng(1) and no sound: 53 kana introduced after 40 sessions (all 104 after 37 before
      // ADR 131, when quick recalls within one session learned a kana; 95 after 40 before ADR 127,
      // when a slip slower than the pace sent its kana back), none of them early, and at most two
      // sessions in a row without a new kana.
      expect(result.violations).toEqual([]);
      expect(result.introduced.at(-1)).toBeGreaterThanOrEqual(45);
      // A stall: a run of sessions that introduce nothing while the track has a kana to introduce.
      const all = trackItems('hiragana').length;
      let stalled = 0;
      let longest = 0;
      for (let i = 1; i < result.introduced.length; i++) {
        if (result.introduced[i - 1] === all) break;
        const grew = (result.introduced[i] ?? 0) > (result.introduced[i - 1] ?? 0);
        stalled = grew ? 0 : stalled + 1;
        longest = Math.max(longest, stalled);
      }
      expect(longest).toBeLessThanOrEqual(stall);
    },
  );
});
