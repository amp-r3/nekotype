import type {
  IntroductionEvent,
  MeaningEvent,
  MeaningKey,
  SpareKey,
  Track,
  WordClass,
  WordKey,
} from '@nekotype/shared/types';
import {
  DAY_MS,
  MASTERED_STABILITY_DAYS,
  RETENTION,
  WORD_GAP_MS,
  WORD_GRADE,
  WORD_KNOWN_DAYS,
  WORD_RIGHT,
} from './constants';
import type { ModelState } from './fold';
import { firstMemory, intervalFactor, nextMemory } from './fsrs';
import type { Memory } from './fsrs';
import { horizonMs } from './learner';
import { localDay } from './order';
import type { WordEntry } from './words';

// The state of a word of P13 (docs/spec/learning-words.md): how an event moves it, and what is due.

/** A word of the set that is not new; it is never changed in place. */
export type WordState = {
  /** `known`: said to be known, and answered right once. A new word has no entry. */
  readonly phase: 'known' | 'learning' | 'learned';
  /** Right checks, 0–4; 4 when learned. */
  readonly right: number;
  /** Null until the first check. */
  readonly memory: Memory | null;
  /** The introduction or the last check that counted, and its local day. */
  readonly lastAt: number;
  readonly lastDay: number;
  /** The local day it was introduced and took a place; null when it was said to be known, rightly. */
  readonly newDay: number | null;
  /** The meanings chosen instead of its own, each once. */
  readonly confused: readonly MeaningKey[];
};

function noted(confused: readonly MeaningKey[], wrong: MeaningKey | null): readonly MeaningKey[] {
  return wrong === null || confused.includes(wrong) ? confused : [...confused, wrong];
}

/** The phase and the right checks of a word in the state after a check that counts. */
function moved(word: WordState, a: MeaningEvent['a']): Pick<WordState, 'phase' | 'right'> {
  if (a === 'right') {
    const right = word.phase === 'learning' ? word.right + 1 : WORD_RIGHT;
    return right >= WORD_RIGHT
      ? { phase: 'learned', right: WORD_RIGHT }
      : { phase: 'learning', right };
  }
  // An error starts again, from 1 for a learned word; "I don't know" takes one step back.
  if (a === 'wrong') return { phase: 'learning', right: word.phase === 'learned' ? 1 : 0 };
  return { phase: 'learning', right: Math.max(0, word.right - 1) };
}

/**
 * The word after an event of it on the local `day` of its device: `word` itself when the event
 * changes nothing, undefined while the word is new.
 */
export function nextWord(
  word: WordState | undefined,
  event: IntroductionEvent | MeaningEvent,
  day: number,
): WordState | undefined {
  // A question of the round moves nothing.
  if (event.t === 'meaning' && event.q === 'round') return word;
  const { at } = event;
  if (word === undefined) {
    const known = event.t === 'meaning' && event.q === 'known' && event.a === 'right';
    return {
      phase: known ? 'known' : 'learning',
      right: 0,
      // An introduction leaves the memory to the first check.
      memory: known ? firstMemory(WORD_GRADE) : null,
      lastAt: at,
      lastDay: day,
      newDay: known ? null : day,
      confused: event.t === 'meaning' ? noted([], event.wrong) : [],
    };
  }
  if (event.t === 'intro') return word;
  // One check a day, and not within hours: two devices that checked it offline move it once.
  if (day <= word.lastDay || at - word.lastAt < WORD_GAP_MS) return word;
  // A word said to be known waits its 3 days: a second device that had not heard of it may answer
  // sooner, and a right answer is no confirmation yet. An error counts: it showed the meaning.
  if (word.phase === 'known' && event.a === 'right' && day < word.lastDay + WORD_KNOWN_DAYS) {
    return word;
  }
  const grade = event.a === 'right' ? WORD_GRADE : 1;
  return {
    ...moved(word, event.a),
    memory:
      word.memory === null
        ? firstMemory(grade)
        : nextMemory(word.memory, grade, (at - word.lastAt) / DAY_MS, false),
    lastAt: at,
    lastDay: day,
    newDay: word.newDay,
    confused: noted(word.confused, event.wrong),
  };
}

/** `tz`: minutes east of UTC of this device. */
export type WordClock = { readonly now: number; readonly tz: number };

export type SetWord = {
  readonly key: WordKey;
  readonly entry: WordEntry;
  /** The other spelling, or null. */
  readonly also: string | null;
  readonly cls: WordClass;
  readonly groups: readonly string[];
};
export type SpareMeaning = {
  readonly key: SpareKey;
  readonly track: Track;
  readonly cls: WordClass;
  readonly groups: readonly string[];
};
/** The words in table order. The model never sees a meaning. */
export type WordSet = {
  readonly words: readonly SetWord[];
  readonly spares: readonly SpareMeaning[];
};

/** Fixed: the pressure of the kana reviews does not raise the retention of the words. */
const INTERVAL_FACTOR = intervalFactor(RETENTION);

/** The moment from which a check of the word is due; null for a new word. */
export function wordDueAt(state: ModelState, key: WordKey, tz: number): number | null {
  const word = state.words.get(key);
  if (word === undefined) return null;
  const day = word.lastDay + (word.phase === 'known' ? WORD_KNOWN_DAYS : 1);
  const due = Math.max(word.lastAt + WORD_GAP_MS, day * DAY_MS - tz * 60_000);
  if (word.phase !== 'learned' || word.memory === null) return due;
  const days = word.memory.stability * INTERVAL_FACTOR;
  return Math.max(due, word.lastAt + days * DAY_MS - horizonMs(state));
}

export function isWordDue(state: ModelState, key: WordKey, clock: WordClock): boolean {
  const due = wordDueAt(state, key, clock.tz);
  return due !== null && due <= clock.now;
}

/** The local day of `wordDueAt`; null for a new word. */
export function nextCheckDay(state: ModelState, key: WordKey, tz: number): number | null {
  const due = wordDueAt(state, key, tz);
  return due === null ? null : localDay(due, tz);
}

/** Every kana of the word learned and every rule it needs introduced: it can be introduced. */
export function isAvailable(state: ModelState, { entry }: SetWord): boolean {
  return (
    entry.keys.every((key) => state.items.get(key)?.phase === 'learned') &&
    entry.rules.every((rule) => state.rules.has(rule))
  );
}

/** Learned, with a memory as stable as that of a mastered kana. */
export function isMastered(word: WordState): boolean {
  return word.phase === 'learned' && (word.memory?.stability ?? 0) >= MASTERED_STABILITY_DAYS;
}

/**
 * Both spellings of every word being learned, said to be known or due: a kana session leaves them
 * alone, because either spelling would show the meaning before its check.
 */
export function heldTexts(state: ModelState, set: WordSet, clock: WordClock): ReadonlySet<string> {
  const held = new Set<string>();
  for (const { key, entry, also } of set.words) {
    const word = state.words.get(key);
    if (word === undefined) continue;
    if (word.phase === 'learned' && !isWordDue(state, key, clock)) continue;
    held.add(entry.text);
    if (also !== null) held.add(also);
  }
  return held;
}
