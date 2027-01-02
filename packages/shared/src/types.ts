// Types shared by the client and the server. No runtime code.

export interface Clock {
  now(): number;
}

export interface Rng {
  next(): number;
}

export type TimeoutHandle = {
  readonly id: number | ReturnType<typeof setTimeout>;
};

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): TimeoutHandle;
  clearTimeout(handle: TimeoutHandle): void;
  setInterval(fn: () => void, ms: number): TimeoutHandle;
  clearInterval(handle: TimeoutHandle): void;
}

/** Plays the sounds of a session, one at a time (learning-sound.md, "What is heard in a session"). */
export interface AudioProvider {
  /** Never throws. A sound that cannot start now is skipped, or with `late` starts once it can. */
  play(key: SoundKey, late?: () => boolean): void;
  /** The sound is in and the page may play. */
  canPlay(key: SoundKey): boolean;
  /** The ms until the last sound is no longer heard. */
  left(): number;
  stop(): void;
}

/** `calm` is the female voice of the kana, `male` the male one (learning-sound.md). */
export type Voice = 'calm' | 'male';

export type ValidSettings = {
  readonly learn: {
    readonly strictness: 'learner' | 'ime';
    readonly track: 'hiragana' | 'katakana';
    readonly voice: Voice;
  };
  readonly updatedAt: number;
};

// Learning (spec metrics.md, "Data model")

export type Track = 'hiragana' | 'katakana';
export type LearnKanaKey = `${Track}:${string}`;

// The learning log (ADR 100, point 7; P7 plan D2). The model folds it; nothing here is a state.

export type TaskKind =
  | 'recall' // shape → romaji
  | 'recognition' // sound (romaji in P7) → one of 4 shapes
  | 'contrast' // which of a confusable pair (P9)
  | 'transfer' // か → カ (P9)
  | 'build' // か + ゛ → が (P9)
  | 'fluency' // one kana typed in a fluency run (P9)
  | 'listening' // sound → shape (P10)
  | 'pair' // "which one did you hear?": a word → one of 3 spellings (P10); it moves no memory
  | 'word' // a word (P9, ADR 116)
  | 'mismatch' // find the error: the kana shown under another kana's romaji (P9)
  | 'script' // hiragana or katakana? (P9)
  | 'place'; // one kana of a row of the placement test (P11)

/** A word of the set of P13 by its main spelling. */
export type WordKey = `word:${string}`;
/** A sentence by its number in Tatoeba. */
export type SentenceKey = `s:${number}`;
/** What a voice can say. */
export type SoundKey = LearnKanaKey | WordKey | SentenceKey;
/** A spare meaning by its `id`. */
export type SpareKey = `spare:${string}`;
export type MeaningKey = WordKey | SpareKey;
export type WordClass = 'noun' | 'verb' | 'adjective' | 'adverb' | 'pointing' | 'phrase';

/** Identity and order of an event (ADR 100, point 7). */
export type EventId = {
  /** Device clock, Unix ms, integer; never lower than the device's previous event. */
  readonly at: number;
  /** The log device id: a UUID created with the log on the device. */
  readonly dev: string;
  /** 1, 2, 3, … per `dev`. */
  readonly n: number;
};

/** A rule of P9 (ADR 117, point 3): っ doubles the next consonant, ー lengthens the vowel. */
export type RuleKey = 'rule:sokuon' | 'rule:choon';

export type IntroductionEvent = EventId & {
  readonly t: 'intro';
  /** A `WordKey`: the meaning of the word was shown at its introduction. */
  readonly k: LearnKanaKey | RuleKey | WordKey;
  /**
   * Of a kana: whether its introduction had a mnemonic (ADR 143). Absent for a rule and a word, and
   * before format 7. No rule reads it.
   */
  readonly mnemonic?: boolean;
};

export type AnswerEvent = EventId & {
  readonly t: 'answer';
  readonly task: TaskKind;
  /**
   * The kana asked: the composite of `build`, the katakana of `transfer`, the odd kana of
   * `mismatch`. Of a `pair` the kana or the rule in which the spellings differ. A `RuleKey` only for
   * a `pair` and a rule token of a `word`.
   */
  readonly k: LearnKanaKey | RuleKey;
  /** Typed: no rejected key and no reveal on it. A choice: the right one. */
  readonly ok: boolean;
  /** Answer time, integer ms, 0–10,000 (recall: A37; other tasks: showing the task → the answer). */
  readonly ms: number;
  /** The answer was revealed before it was typed (Esc, "show the romaji"). */
  readonly hint: boolean;
  /** The wrong answer given: the option chosen, or the kana the typed romaji matched (D18). */
  readonly wrong: LearnKanaKey | null;
  /**
   * The other option of a `contrast` or the kana whose romaji `mismatch` showed; null otherwise.
   */
  readonly alt: LearnKanaKey | null;
  /** Keys rejected on it, 0–9 (more count as 9); 0 for a choice. A rule's: its rule errors. */
  readonly misses: number;
  /** The word the event belongs to: its reading, of a `pair` its text; null outside a word task. */
  readonly w: string | null;
};

/**
 * What a session was learned with (ADR 143). No rule reads it: it is kept to tell later whether the
 * sound and the mnemonics help.
 */
export type SessionFacts = {
  /** The switch of the sound was on. */
  readonly sound: boolean;
  /** The language of the interface: two lower-case letters. */
  readonly lang: string;
  /** The main pointer was a finger (`pointer: coarse`). */
  readonly touch: boolean;
};

/**
 * `tz`: the device's UTC offset at the start, in minutes east of UTC (−720…840). `facts`: absent
 * before format 7, as in the events of a test and of a word session.
 */
export type SessionStartEvent = EventId & {
  readonly t: 'start';
  readonly tz: number;
  readonly facts?: SessionFacts;
};
export type SessionEndEvent = EventId & { readonly t: 'end' };
/**
 * A placement test of `track` (P11 plan, D1): written with the answers of its first row, at their
 * `at`. `tz` as a session start's. It is not a session.
 */
export type TestEvent = EventId & {
  readonly t: 'test';
  readonly tz: number;
  readonly track: Track;
  readonly facts?: SessionFacts;
};
/**
 * A word session (P13 plan, D2): written with its first event, at its `at`. `tz` as a session
 * start's. It is no `start` and has no end event.
 */
export type WordsEvent = EventId & {
  readonly t: 'words';
  readonly tz: number;
  readonly facts?: SessionFacts;
};
/** An answer about the meaning of a word (P13 plan, D2); the reading before it is an `answer`. */
export type MeaningEvent = EventId & {
  readonly t: 'meaning';
  readonly k: WordKey;
  /** `known`: after `I already know it`; `round`: moves nothing. */
  readonly q: 'known' | 'check' | 'round';
  readonly a: 'right' | 'wrong' | 'unknown';
  /** From the question shown to the answer, 0–10,000; no rule reads it. */
  readonly ms: number;
  /** The meaning chosen; null unless `a` is `wrong`. */
  readonly wrong: MeaningKey | null;
};

export type LogEvent =
  | IntroductionEvent
  | AnswerEvent
  | SessionStartEvent
  | SessionEndEvent
  | TestEvent
  | WordsEvent
  | MeaningEvent;

/** An event before the log gave it its identity (D16). */
export type EventDraft =
  | Omit<IntroductionEvent, 'dev' | 'n'>
  | Omit<AnswerEvent, 'dev' | 'n'>
  | Omit<SessionStartEvent, 'dev' | 'n'>
  | Omit<SessionEndEvent, 'dev' | 'n'>
  | Omit<TestEvent, 'dev' | 'n'>
  | Omit<WordsEvent, 'dev' | 'n'>
  | Omit<MeaningEvent, 'dev' | 'n'>;

// The log as it travels and is stored (P7 plan, D11): one page is a sync batch, a D1 row and an
// IndexedDB record.

/**
 * An answer in 9, 10 or 11 fields: `misses` and `w` are left out at their end when they are 0 and
 * null, so a page of format 3 is a page of format 4.
 */
export type EncodedAnswer =
  | readonly [...AnswerFields]
  | readonly [...AnswerFields, misses: number]
  | readonly [...AnswerFields, misses: number, w: string];

type AnswerFields = [
  dt: number,
  t: 'a',
  task: TaskKind,
  k: LearnKanaKey | RuleKey,
  ok: 0 | 1,
  ms: number,
  hint: 0 | 1,
  wrong: LearnKanaKey | '',
  alt: LearnKanaKey | '',
];

type FactFields = [sound: 0 | 1, lang: string, touch: 0 | 1];

/**
 * `dt`: `at` minus the previous event's `at` in the page (0 for the first); '' stands for null. The
 * fields of format 7 (`mnemonic`, the facts) stand at the end and may be absent, so a page of format
 * 6 is a page of format 7.
 */
export type EncodedEvent =
  | readonly [dt: number, t: 'i', k: LearnKanaKey | RuleKey | WordKey]
  | readonly [dt: number, t: 'i', k: LearnKanaKey, mnemonic: 0 | 1]
  | EncodedAnswer
  | readonly [dt: number, t: 's', tz: number]
  | readonly [dt: number, t: 's', tz: number, ...FactFields]
  | readonly [dt: number, t: 'e']
  | readonly [dt: number, t: 't', tz: number, track: Track]
  | readonly [dt: number, t: 't', tz: number, track: Track, ...FactFields]
  | readonly [dt: number, t: 'w', tz: number]
  | readonly [dt: number, t: 'w', tz: number, ...FactFields]
  | readonly [
      dt: number,
      t: 'm',
      k: WordKey,
      q: MeaningEvent['q'],
      a: MeaningEvent['a'],
      ms: number,
      wrong: MeaningKey | '',
    ];

export type LogPage = {
  readonly dev: string;
  /** `n` of the first event; the others follow without gaps. */
  readonly n0: number;
  /** `at` of the first event. */
  readonly at0: number;
  readonly e: readonly EncodedEvent[];
};

// Sync batches (spec backend.md, "Request and response bodies")

/** Sync format 7 (ADR 143): the log as batches. */
export type SyncRequest = {
  readonly v: 7;
  readonly deviceId: string;
  readonly seq: number;
  /** The highest row id the device has pulled (`meta.pulledId`). */
  readonly after: number;
  /** The own events not acknowledged yet, or null. */
  readonly log: LogPage | null;
  readonly settings: ValidSettings | null;
};
/** `POST /api/sync`: the last applied `seq`, and whether other devices wrote rows after `after`. */
export type SyncResponse = { readonly lastSeq: number; readonly more: boolean };
export type PulledRow = { readonly id: number; readonly log: LogPage };
/** `GET /api/sync?deviceId=&after=`: rows of other devices after `after`. */
export type PullResponse = {
  /** The highest id the page examined, own rows included: the next `after`. */
  readonly last: number;
  /** Rows after `last` exist. */
  readonly more: boolean;
  readonly settings: ValidSettings | null;
  readonly rows: readonly PulledRow[];
};

export type MeResponse = {
  readonly id: string;
  readonly email: string | null;
  readonly displayName: string | null;
  readonly avatarUrl: string | null;
};

export type ReportRequest = {
  readonly itemId: string;
  readonly contentVersion: string;
  readonly reason: 'wrong_reading' | 'wrong_translation' | 'other';
  /** At most 500 characters. */
  readonly comment?: string;
  readonly turnstileToken: string;
};

/** The error table of docs/spec/backend.md ("Errors"). */
export type ApiErrorCode =
  | 'invalid_body'
  | 'unauthenticated'
  | 'bad_origin'
  | 'turnstile_failed'
  | 'not_found'
  | 'seq_gap'
  | 'too_large'
  | 'rate_limited'
  | 'internal'
  | 'conflict'
  | 'unavailable';
