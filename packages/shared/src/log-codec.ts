import { isObject } from './object';
import type {
  EncodedEvent,
  LearnKanaKey,
  LogEvent,
  LogPage,
  MeaningEvent,
  MeaningKey,
  RuleKey,
  SessionFacts,
  SpareKey,
  TaskKind,
  Track,
  WordKey,
} from './types';

// The log page: the unit of a sync batch, of a D1 row and of an IndexedDB record (P7 plan, D11).
// The bounds of an event live here only: the client checks every page it reads with `isLogPage`
// and the server every batch (a valibot schema calls it), so the two cannot disagree.

/** Events of a closed own page in IndexedDB. */
export const LOG_PAGE_EVENTS = 500;
/** Events of any page or batch. */
export const MAX_PAGE_EVENTS = 8_192;

const KANA_KEY_MAX = 24;
const WORD_KEY_MAX = 64;
const SPARE_KEY_MAX = 40;
const MAX_MS = 10_000;
/** The most rejected keys an answer counts. */
export const MISSES_MAX = 9;
const WORD_TEXT_MAX = 32;
const ANSWER_FIELDS = 9;
/** The fields of `SessionFacts`, at the end of a `start`, a `test` and a `words`. */
const FACT_FIELDS = 3;
const MIN_TZ = -720;
const MAX_TZ = 840;

const TASKS: ReadonlySet<string> = new Set<TaskKind>([
  'recall',
  'recognition',
  'contrast',
  'transfer',
  'build',
  'fluency',
  'listening',
  'pair',
  'word',
  'mismatch',
  'script',
  'place',
]);

/** Any language, so that a new one of the interface needs no new format. */
const LANG = /^[a-z]{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isTask(value: unknown): value is TaskKind {
  return typeof value === 'string' && TASKS.has(value);
}

/** A kana key of either track: `hiragana:` or `katakana:` and a character. */
export function isLearnKanaKey(value: unknown): value is LearnKanaKey {
  return (
    typeof value === 'string' &&
    (value.startsWith('hiragana:') || value.startsWith('katakana:')) &&
    value.length > 9
  );
}

function isKanaKey(value: unknown): value is LearnKanaKey {
  return isLearnKanaKey(value) && value.length <= KANA_KEY_MAX;
}

function isWordKey(value: unknown): value is WordKey {
  return (
    typeof value === 'string' &&
    value.startsWith('word:') &&
    value.length > 5 &&
    value.length <= WORD_KEY_MAX
  );
}

function isSpareKey(value: unknown): value is SpareKey {
  return (
    typeof value === 'string' &&
    value.startsWith('spare:') &&
    value.length > 6 &&
    value.length <= SPARE_KEY_MAX
  );
}

function isMeaningKey(value: unknown): value is MeaningKey {
  return isWordKey(value) || isSpareKey(value);
}

function isQuestion(value: unknown): value is MeaningEvent['q'] {
  return value === 'known' || value === 'check' || value === 'round';
}

function isRuleKey(value: unknown): value is RuleKey {
  return value === 'rule:sokuon' || value === 'rule:choon';
}

function isTrack(value: unknown): value is Track {
  return value === 'hiragana' || value === 'katakana';
}

function isFlag(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** The `k` of an answer: a kana; for `word` and `pair` also a rule. */
function isAnswerKey(task: TaskKind, value: unknown): boolean {
  return isKanaKey(value) || ((task === 'word' || task === 'pair') && isRuleKey(value));
}

/** The end of an event from the field `from` on: nothing, or the three facts of a session. */
function isFactsTail(event: readonly unknown[], from: number): boolean {
  if (event.length === from) return true;
  const lang = event[from + 1];
  return (
    event.length === from + FACT_FIELDS &&
    isFlag(event[from]) &&
    typeof lang === 'string' &&
    LANG.test(lang) &&
    isFlag(event[from + 2])
  );
}

/** The fields after `alt`, each of them optional: `misses`, then `w`. */
function isAnswerTail(event: readonly unknown[]): boolean {
  const { length } = event;
  if (length < ANSWER_FIELDS || length > ANSWER_FIELDS + 2) return false;
  if (length > ANSWER_FIELDS && !isInt(event[9], 0, MISSES_MAX)) return false;
  if (length < ANSWER_FIELDS + 2) return true;
  const w = event[10];
  return typeof w === 'string' && w.length > 0 && w.length <= WORD_TEXT_MAX;
}

/** The fields after `q`: a meaning chosen goes with a wrong answer only, and is not the word's own. */
function isMeaningAnswer(k: unknown, a: unknown, ms: unknown, wrong: unknown): boolean {
  if (!isInt(ms, 0, MAX_MS)) return false;
  if (a === 'wrong') return isMeaningKey(wrong) && wrong !== k;
  return (a === 'right' || a === 'unknown') && wrong === '';
}

function isEncodedEvent(value: unknown): value is EncodedEvent {
  if (!Array.isArray(value)) return false;
  const event: readonly unknown[] = value;
  if (!isInt(event[0], 0, Number.MAX_SAFE_INTEGER)) return false;
  switch (event[1]) {
    case 'i':
      if (event.length === 4) return isKanaKey(event[2]) && isFlag(event[3]);
      return (
        event.length === 3 && (isKanaKey(event[2]) || isRuleKey(event[2]) || isWordKey(event[2]))
      );
    case 'a':
      return (
        isAnswerTail(event) &&
        isTask(event[2]) &&
        isAnswerKey(event[2], event[3]) &&
        isFlag(event[4]) &&
        isInt(event[5], 0, MAX_MS) &&
        isFlag(event[6]) &&
        (event[7] === '' || isKanaKey(event[7])) &&
        (event[8] === '' || isKanaKey(event[8]))
      );
    case 's':
    case 'w':
      return isInt(event[2], MIN_TZ, MAX_TZ) && isFactsTail(event, 3);
    case 'e':
      return event.length === 2;
    case 't':
      return isInt(event[2], MIN_TZ, MAX_TZ) && isTrack(event[3]) && isFactsTail(event, 4);
    case 'm':
      return (
        event.length === 7 &&
        isWordKey(event[2]) &&
        isQuestion(event[3]) &&
        isMeaningAnswer(event[2], event[4], event[5], event[6])
      );
    default:
      return false;
  }
}

export function isLogPage(value: unknown): value is LogPage {
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 4) return false;
  const { dev, n0, at0, e } = value;
  if (typeof dev !== 'string' || !UUID.test(dev)) return false;
  if (!isInt(n0, 1, Number.MAX_SAFE_INTEGER) || !isInt(at0, 0, Number.MAX_SAFE_INTEGER)) {
    return false;
  }
  if (!Array.isArray(e) || e.length < 1 || e.length > MAX_PAGE_EVENTS) return false;
  const events: readonly unknown[] = e;
  if (!events.every(isEncodedEvent)) return false;
  // `n` and every `at` stay safe integers, so decoding never rounds.
  let at = at0;
  for (const event of events) {
    const dt = isEncodedEvent(event) ? event[0] : 0;
    at += dt;
    if (!Number.isSafeInteger(at)) return false;
  }
  return Number.isSafeInteger(n0 + events.length);
}

function factsOf(sound: 0 | 1, lang: string, touch: 0 | 1): { readonly facts: SessionFacts } {
  return { facts: { sound: sound === 1, lang, touch: touch === 1 } };
}

/** The events of a page; null when it is not a valid page. */
export function decodePage(value: unknown): readonly LogEvent[] | null {
  if (!isLogPage(value)) return null;
  const events: LogEvent[] = [];
  let at = value.at0;
  value.e.forEach((event, index) => {
    at += event[0];
    const id = { at, dev: value.dev, n: value.n0 + index };
    switch (event[1]) {
      case 'i':
        events.push(
          event.length === 4
            ? { ...id, t: 'intro', k: event[2], mnemonic: event[3] === 1 }
            : { ...id, t: 'intro', k: event[2] },
        );
        break;
      case 'a':
        events.push({
          ...id,
          t: 'answer',
          task: event[2],
          k: event[3],
          ok: event[4] === 1,
          ms: event[5],
          hint: event[6] === 1,
          wrong: event[7] === '' ? null : event[7],
          alt: event[8] === '' ? null : event[8],
          misses: event[9] ?? 0,
          w: event[10] ?? null,
        });
        break;
      case 's':
        events.push({
          ...id,
          t: 'start',
          tz: event[2],
          ...(event.length === 6 && factsOf(event[3], event[4], event[5])),
        });
        break;
      case 'e':
        events.push({ ...id, t: 'end' });
        break;
      case 't':
        events.push({
          ...id,
          t: 'test',
          tz: event[2],
          track: event[3],
          ...(event.length === 7 && factsOf(event[4], event[5], event[6])),
        });
        break;
      case 'w':
        events.push({
          ...id,
          t: 'words',
          tz: event[2],
          ...(event.length === 6 && factsOf(event[3], event[4], event[5])),
        });
        break;
      case 'm':
        events.push({
          ...id,
          t: 'meaning',
          k: event[2],
          q: event[3],
          a: event[4],
          ms: event[5],
          wrong: event[6] === '' ? null : event[6],
        });
        break;
    }
  });
  return events;
}

function factFields({ sound, lang, touch }: SessionFacts): [0 | 1, string, 0 | 1] {
  return [sound ? 1 : 0, lang, touch ? 1 : 0];
}

function encodeEvent(event: LogEvent, dt: number): EncodedEvent {
  switch (event.t) {
    case 'intro':
      // The store gives the field to a kana alone; the guard refuses it on any other key.
      if (event.mnemonic === undefined || !isLearnKanaKey(event.k)) return [dt, 'i', event.k];
      return [dt, 'i', event.k, event.mnemonic ? 1 : 0];
    case 'answer': {
      const fields = [
        dt,
        'a',
        event.task,
        event.k,
        event.ok ? 1 : 0,
        event.ms,
        event.hint ? 1 : 0,
        event.wrong ?? '',
        event.alt ?? '',
      ] as const;
      // The shortest form, so an event of format 3 keeps its bytes.
      if (event.w !== null) return [...fields, event.misses, event.w];
      return event.misses === 0 ? fields : [...fields, event.misses];
    }
    case 'start':
      if (event.facts === undefined) return [dt, 's', event.tz];
      return [dt, 's', event.tz, ...factFields(event.facts)];
    case 'end':
      return [dt, 'e'];
    case 'test':
      if (event.facts === undefined) return [dt, 't', event.tz, event.track];
      return [dt, 't', event.tz, event.track, ...factFields(event.facts)];
    case 'words':
      if (event.facts === undefined) return [dt, 'w', event.tz];
      return [dt, 'w', event.tz, ...factFields(event.facts)];
    case 'meaning':
      return [dt, 'm', event.k, event.q, event.a, event.ms, event.wrong ?? ''];
  }
}

/** Events of one `dev`, `n` without gaps, `at` not decreasing; throws otherwise (a bug, not data). */
export function encodePage(events: readonly LogEvent[]): LogPage {
  const first = events[0];
  if (first === undefined) throw new Error('a log page needs at least one event');
  let previous = first.at;
  const encoded = events.map((event, index) => {
    if (event.dev !== first.dev) throw new Error('a log page holds the events of one device');
    if (event.n !== first.n + index)
      throw new Error('the events of a log page follow without gaps');
    if (event.at < previous) throw new Error('the times of a log page do not decrease');
    const dt = event.at - previous;
    previous = event.at;
    return encodeEvent(event, dt);
  });
  return { dev: first.dev, n0: first.n, at0: first.at, e: encoded };
}
