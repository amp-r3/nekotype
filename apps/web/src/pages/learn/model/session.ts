import { batch, computed, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { trackRows, verdictOf } from '@nekotype/model';
import { createPlacementPlan, createSessionPlan } from '@nekotype/model/session';
import type {
  PlanFeature,
  PlanInput,
  SessionPlan,
  SessionTask,
  WordEntry,
  WordOutcome,
  WordPlan,
  WordPlanTask,
  WordRoundItem,
} from '@nekotype/model/session';
import type { LearnView, LogStats, ModelState, Verdict, WordState } from '@nekotype/model';
import type {
  AudioProvider,
  Clock,
  LearnKanaKey,
  Rng,
  RuleKey,
  Scheduler,
  TimeoutHandle,
  Track,
  WordKey,
} from '@nekotype/shared/types';
import type { KeyIntent } from '@/shared/lib';
import { requestSync } from '@/shared/lib';
import type { Sentence, SetItem, Texts, WordItem } from '@/entities/prompt';
import type {
  AnswerInput,
  MeaningInput,
  RowId,
  ShownForecast,
  TokensInput,
} from '@/entities/learn';
import type { KanaWordMark } from '@/shared/ui/kana-word';
import type { StrokeChunk, StrokeGlyph } from '@/shared/ui/strokes';
import type { Strictness } from '../lib/prompt';
import {
  ANSWER_PAUSE_MS,
  REFUSAL_GUARD_MS,
  MEANING_GUARD_MS,
  SESSION_TASKS,
} from '../lib/constants';
import { promised } from '../lib/feedback';
import type { Feedback, TaskError } from '../lib/feedback';
import { summarize } from '../lib/summary';
import { firstRowToAsk, testResultOf } from '../lib/test-result';
import type { TestResult } from '../lib/test-result';
import type { Mixup, SessionSummary } from '../lib/summary';
import type { WordsEnd } from '../lib/words-end';
import { choiceTask } from './choice';
import { createReadingPlan } from './reading-plan';
import { sandboxStore } from './sandbox';
import { streamTask } from './stream';
import { typedTask } from './typed';

// The core of a learning session (P9 plan, D21): the plan, the phases, the held answer, the
// deferred recording, the ticks, the screens of the round and of the closing word, the summary; and
// the placement test on the same core (P11 plan, D6), with its opening screen and its result; and the
// reading session (P12 plan, D10), which records nothing; and the word session (P13 plan, D11), whose
// plan, tasks and end come in a kit of its own chunk; and the sentences of a reading session (P15
// plan, D9), with a kit of the same kind. How a task takes its answer is its mechanic's:
// `typed.ts` (one kana typed), `stream.ts` (a word typed token by token), `choice.ts` (an option
// picked) and `meaning.ts` (a word of the set, read and asked for its meaning). The types between the two are below and in
// docs/architecture/learn-session.md; a mechanic imports only types from this file.

/** The part of the controller of a task that the session drives. */
export type TaskPort = {
  readonly setBuffer: (text: string) => void;
  readonly type: (count: number) => void;
  /** A word: the caret and the buffer stand before token `index`. */
  readonly setToken: (index: number) => void;
  readonly reject: () => void;
  /** The keys rejected since the last accepted one, shown after the buffer; '' clears them. */
  readonly setMissed: (keys: string) => void;
  readonly finish: (result: 'correct' | 'miss') => void;
  readonly reset: () => void;
};

/** The row of a new kana as its introduction shows it. */
export type IntroductionRow = {
  readonly id: RowId;
  /** The kana of the row in table order. */
  readonly kana: readonly string[];
  /** Those of them the learner has already met. */
  readonly known: readonly string[];
};

/**
 * What an introduction shows besides its kana (decisions 169, 170): the parts a kana is built from,
 * or the hiragana a katakana comes from, with the kanji both come from when the origins have it.
 */
export type IntroductionVia =
  | { readonly kind: 'build'; readonly parts: readonly string[] }
  | {
      readonly kind: 'transfer';
      readonly from: string;
      readonly origin: { readonly kanji: string; readonly glyph: StrokeGlyph } | null;
    };

/** A task of the round: the session line reads `round · n of size` (decision 162). */
export type RoundPlace = { readonly n: number; readonly size: number };

/** A kana read otherwise than it is written; `typed` is null where the keys of the mode are the same. */
export type Particle = {
  readonly kana: string;
  readonly said: string;
  readonly typed: string | null;
};

/** A line to type: its kana and their readings by token, a particle as it is said. */
export type ReadLine = {
  readonly tokens: readonly string[];
  readonly readings: readonly string[];
  /** Each kana read as a particle once, in the order of the line. */
  readonly particles: readonly Particle[];
};

/** The marks of a word's tokens, by token index. */
export type TokenMarks = Readonly<Record<number, KanaWordMark>>;

/** A word read as practice of its kana, a new word of the set, or one whose check it is. */
export type WordUse = 'read' | 'new' | 'check';

/**
 * What the screen shows of a task. `n` is the task's number in the session line; in the round it
 * stays the session's last, and `round` says where the round is.
 */
export type TaskView =
  | {
      readonly kind: 'introduction';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly kana: string;
      readonly romaji: string;
      readonly row: IntroductionRow;
      /** A build's or a transfer's introduction; null for a plain one. */
      readonly via: IntroductionVia | null;
      /** The kana's mnemonic as it was when the task was shown (P11 plan, D9); null for none. */
      readonly mnemonic: string | null;
    }
  | {
      readonly kind: 'recall';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly kana: string;
      /** What a reveal shows in the notice line, taken when the task is shown (P16 plan, D9). */
      readonly mnemonic: string | null;
    }
  | {
      readonly kind: 'recognition';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly romaji: string;
      readonly options: readonly LearnKanaKey[];
    }
  | {
      /** A recognition of a kana with similar ones among its options (decision 168). */
      readonly kind: 'contrast';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly romaji: string;
      readonly options: readonly LearnKanaKey[];
    }
  | {
      /** The hiragana as the prompt and four katakana (decision 169). */
      readonly kind: 'transfer';
      readonly n: number;
      readonly round: RoundPlace | null;
      /** The katakana that is the answer. */
      readonly key: LearnKanaKey;
      /** The hiragana shown, as the prompt. */
      readonly from: LearnKanaKey;
      readonly options: readonly LearnKanaKey[];
    }
  | {
      /** The kana is played and picked from four (learning-sound.md, "Listening"). */
      readonly kind: 'listening';
      readonly n: number;
      readonly round: RoundPlace | null;
      /** The kana asked, which the page must not name before the answer. */
      readonly key: LearnKanaKey;
      readonly options: readonly LearnKanaKey[];
    }
  | {
      /** A kana typed from the parts it is made of (decision 170). */
      readonly kind: 'build';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly kana: string;
      /** The parts in order: か and ゛, or き and ゃ. */
      readonly parts: readonly string[];
      /** What a reveal shows in the notice line (P16 plan, D9). */
      readonly mnemonic: string | null;
    }
  | {
      /** Hiragana or katakana? (decision 172): two options, hiragana first. */
      readonly kind: 'script';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: LearnKanaKey;
      readonly kana: string;
    }
  | {
      /** Find the error (decision 171): a word whose kana wears the romaji of another. */
      readonly kind: 'mismatch';
      readonly n: number;
      readonly round: RoundPlace | null;
      /** The kana that wears another's romaji. */
      readonly key: LearnKanaKey;
      readonly text: string;
      /** The word's kana, a card each. */
      readonly keys: readonly LearnKanaKey[];
      /** The romaji each card shows: `keys[index]` wears the one of another kana. */
      readonly romaji: readonly string[];
      /** The card of the odd kana. */
      readonly index: number;
    }
  | {
      /** A word to type; its meaning comes with the screens of its answer. */
      readonly kind: 'word';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly use: WordUse;
      /** The word as written. */
      readonly text: string;
      /** Its kana by token: a merged っX is one. */
      readonly tokens: readonly string[];
      readonly reading: string;
      /** The particles inside it, each kana once: the line under its meaning. */
      readonly particles: readonly Particle[];
      /** The last word of the session, made of its kana (decision 165). */
      readonly closing: boolean;
      /** What a reveal shows for each token (P16 plan, D9); a merged っX has that of X. */
      readonly mnemonics: readonly (string | null)[];
    }
  | {
      /**
       * What a word of the set means (decision 226): four meanings, under the number of the word just
       * read; in the round it is a task of its own.
       */
      readonly kind: 'meaning';
      readonly n: number;
      readonly round: RoundPlace | null;
      /** The word as written, its kana by token and its romaji, hidden until the answer (228). */
      readonly text: string;
      readonly tokens: readonly string[];
      readonly reading: string;
      /** As those of a word. */
      readonly particles: readonly Particle[];
      readonly options: readonly SetItem[];
      /** The position of the word's own meaning. */
      readonly right: number;
    }
  | {
      /** The fluency run (decision 173): the kana typed in a row, no timer, count or score. */
      readonly kind: 'run';
      readonly n: number;
      readonly round: RoundPlace | null;
      /** The run's kana, one token each, in the order typed. */
      readonly tokens: readonly string[];
      readonly keys: readonly LearnKanaKey[];
      /** What a reveal shows for each token (P16 plan, D9). */
      readonly mnemonics: readonly (string | null)[];
    }
  | {
      /**
       * A sentence of a reading (P15 plan, D10): its line to type, then, under the same number, its
       * translation with the two answers. Between them stands the screen `recall`.
       */
      readonly kind: 'sentence';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly step: 'type' | 'answer';
      readonly sentence: Sentence;
      readonly line: ReadLine;
      /** The errors of the line; none before it is typed. */
      readonly marks: TokenMarks;
      /** What a reveal shows for each token (P16 plan, D9). */
      readonly mnemonics: readonly (string | null)[];
    }
  | {
      /** The introduction of っ or ー on an example word (decision 166). */
      readonly kind: 'rule';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly key: RuleKey;
      /** Shown again after its errors. */
      readonly again: boolean;
      readonly text: string;
      readonly tokens: readonly string[];
      /** The tokens that hold the rule. */
      readonly marks: TokenMarks;
      /** The romaji to type, and the letters of it that the rule gives. */
      readonly romaji: string;
      readonly letters: readonly number[];
    }
  | {
      /**
       * A row of the placement test (decision 183): its new kana, shuffled, typed as one stream.
       * `n` is the row's number in the track, from 1: the session line reads `row 3 of 26`.
       */
      readonly kind: 'place';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly row: RowId;
      /** The row's kana, one token each, in the order typed. */
      readonly tokens: readonly string[];
      readonly keys: readonly LearnKanaKey[];
    }
  | {
      /**
       * A screen of its own before the round (decision 162), before the closing word (165), before
       * the first row of a test (181) or before the first sentence of a reading (258): it waits for
       * Enter or `start`.
       */
      readonly kind: 'break';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly of: 'round' | 'closing' | 'test' | 'sentences';
      /** The round's kana in their order (`plan.roundKana`); the session's so far (`plan.seen`). */
      readonly keys: readonly LearnKanaKey[];
      /** The first row a test asks, on its opening screen; null on the other breaks. */
      readonly from: RowId | null;
    }
  | {
      /** The screen before the round of a word session (decision 232). */
      readonly kind: 'break';
      readonly n: number;
      readonly round: RoundPlace | null;
      readonly of: 'words';
      /** What comes back, in its order: the kana, the new words, the missed ones. */
      readonly items: readonly WordRoundItem[];
    };

/** One screen of an answered word (decisions 163, 164); Enter goes from one to the next. */
export type WordScreen =
  /** Its first wrong kana, compared as a recall's error. */
  | { readonly kind: 'kana'; readonly key: LearnKanaKey }
  /** The rules it broke, each with its mark in the word. */
  | { readonly kind: 'rule'; readonly rules: readonly RuleKey[]; readonly marks: TokenMarks }
  /** The word with its errors, its reading and its meaning; `item` is what a report names. */
  | { readonly kind: 'word'; readonly marks: TokenMarks; readonly item: WordItem | null }
  /** The end of a fluency run: its kana with the wrong ones marked (decision 173). */
  | { readonly kind: 'run'; readonly marks: TokenMarks }
  /** A sentence typed: its reading with every error marked, to recall what it means (P15). */
  | { readonly kind: 'recall'; readonly marks: TokenMarks }
  /** A new word read without an error: `advance` shows its meaning, `second` asks it (230). */
  | { readonly kind: 'new' }
  /** A check with a kana read wrong: the word with its reading, and no question (227). */
  | { readonly kind: 'later'; readonly marks: TokenMarks }
  /** A word of the set with its meaning: a new one, or after a question without the right answer. */
  | {
      readonly kind: 'meaning';
      readonly marks: TokenMarks;
      readonly word: SetItem;
      /** The wrong meaning picked; null at an introduction and after `I don't know`. */
      readonly chosen: SetItem | null;
      /** The hints that may be shown now, by language: one can name a word still to be checked. */
      readonly hint: Partial<Texts>;
      /** What a report names. */
      readonly item: WordItem | null;
    };

/** The option picked and the right one, by position; a choice's cards take their marks from it. */
export type Choice = {
  readonly index: number;
  readonly right: number;
  readonly correct: boolean;
};

/** What the notice line says; the screen words it. */
export type Notice =
  | { readonly kind: 'none' }
  /** The romaji a reveal showed, and the token it was for: 0 for a recall and a build. */
  | { readonly kind: 'revealed'; readonly answer: string; readonly token: number }
  | { readonly kind: 'restarted' };

/**
 * `task`: waiting for the answer; `answered`: the answer is in, its record and the pause run;
 * `waiting`: a held answer or the round's screen, until Enter, Space or a click; `summary`,
 * `result`, `read` and `words`: the end of a session, of a test, of a reading session and of a word
 * session.
 */
export type Phase =
  'idle' | 'task' | 'answered' | 'waiting' | 'summary' | 'result' | 'read' | 'words';

/** A word of a reading session (P12 plan, D10). */
export type ReadWord = {
  readonly word: WordEntry;
  /** Its item of the word chunk: the id of its card and its short meaning. */
  readonly item: WordItem | null;
  /** A kana of it was read wrong. */
  readonly wrong: boolean;
};

/** A sentence of a reading session (P15 plan, D9). */
export type ReadSentence = {
  readonly sentence: Sentence;
  /** Its last answer was `once more`, or `not yet` in the round; one left without an answer is not `unclear`. */
  readonly unclear: boolean;
};

/** What a reading session read, each kind in the order given. */
export type Read = {
  readonly words: readonly ReadWord[];
  /** The sentences whose translation was shown. */
  readonly sentences: readonly ReadSentence[];
};

/** What the session needs of the learn store (`entities/learn`). */
export type SessionStore = {
  readonly view: ReadonlySignal<LearnView | null>;
  /** Changed in place by the next event: read it synchronously and keep nothing from it. */
  readonly liveModelState: () => ModelState | null;
  /** The fold's live statistics, valid until the next event. */
  readonly stats: () => LogStats | null;
  readonly startSession: () => void;
  /** A word session: `words` is written with its first event, and it has no end event. */
  readonly startWords: () => void;
  readonly endSession: () => void;
  /** `mnemonic`: of a kana, whether its introduction had one. */
  readonly introduce: (key: LearnKanaKey | RuleKey | WordKey, mnemonic?: boolean) => void;
  /** The verdict of the answer, computed before it is applied; null when the store is not ready. */
  readonly recordAnswer: (input: AnswerInput) => Verdict | null;
  /** The verdicts of the kana of a word, in order; null when the store is not ready. */
  readonly recordTokens: (input: TokensInput) => readonly Verdict[] | null;
  /** An answer about the meaning of a word (P13). */
  readonly recordMeaning: (input: MeaningInput) => void;
};

// ---- Between the core and a mechanic ------------------------------------------------------------

/** A task on screen as its mechanic runs it; the core hands it the keys once it is attached. */
export interface TaskRun {
  /**
   * The task is on screen: keys are taken, and its time runs from now, or from `wait` ms later, when
   * its sound starts.
   */
  attach(port: TaskPort, wait?: number): void;
  /** A letter typed (a typed task; a choice ignores it). */
  type(char: string): void;
  /**
   * Esc, "I don't know" or Enter after a rejected key: the romaji the notice shows and the token it
   * is for (0 for one kana), or null when there is none. It takes the rejected keys away (P16 plan, D8).
   */
  reveal(): { readonly answer: string; readonly token: number } | null;
  /**
   * Backspace (design decision 205): the rejected keys on screen go, else the last letter that is
   * not yet a kana. An error already made stays recorded; a choice ignores it.
   */
  erase(): void;
  /** The option at `index` (a choice; a typed task ignores it). */
  choose(index: number): void;
  /** The tab was hidden: the task starts over; false when it cannot (a choice). */
  restart(): boolean;
}

/** A screen of a held answer, as its mechanic gives it: the core adds the promise (D23). */
export type HeldScreen = {
  readonly word: WordScreen;
  /** What its feedback shows; null when the answer had no error. */
  readonly error: TaskError | null;
  /** The kana its promise may name. */
  readonly promise: readonly LearnKanaKey[];
  /** The word the round brings back: the promise names it. */
  readonly comesBack?: string;
  /**
   * A new word whose meaning this screen shows for the first time: the core writes its introduction
   * and tells the plan before it shows the screen, so a word left before that stays new.
   */
  readonly introduces?: WordKey;
  /**
   * It stays its first `MEANING_GUARD_MS`: a double tap or a held key belongs to the screen before
   * it. An `advance(true)` of that time acts when it ends.
   */
  readonly guarded?: true;
};

/** What a recorded answer did, as its mechanic tells the core. */
export type Judged = {
  /** The kana its verdicts judged `wrong`, in the order they were answered: `plan.record`. */
  readonly wrong: readonly LearnKanaKey[];
  /** The task's tick turns `miss`. */
  readonly miss: boolean;
  /** It waits for Enter, Space or a click; otherwise it is held `ANSWER_PAUSE_MS`. */
  readonly held: boolean;
  /** What the held error shows; the core adds the promise. */
  readonly error: TaskError | null;
  /** A choice's marks, drawn in the answer's one render. */
  readonly choice: Choice | null;
  /** A wrong choice, for the summary. */
  readonly mixup: Mixup | null;
  /** A word, always held: its screens in their order, in place of `error`. */
  readonly screens?: readonly HeldScreen[];
  /** A build: its parts show the kana they make and its reading (decision 170). */
  readonly built?: boolean;
  /** The next step under the same number: after `screens`, or at once when there are none. */
  readonly then?: BuiltTask;
  /** What `second` shows while the first of `screens` stands. */
  readonly second?: BuiltTask;
  /** What a word session tells its plan, with the kana read wrong under this number. */
  readonly outcome?: WordOutcome;
  /** Not held, and the next task comes at once, without `ANSWER_PAUSE_MS`. */
  readonly now?: true;
};

/** An answer the mechanic is done with. */
export type Answered = {
  /** The kana played now; null for a word, a rule and what was heard when it was shown. */
  readonly key: LearnKanaKey | null;
  /**
   * Writes the task's events: the core calls it in its deferred callback (D21), never in a key
   * handler, even when the learner has left the session.
   */
  readonly record: (store: SessionStore) => Judged;
};

/** What the core gives a mechanic to build the task the plan gave. */
export type TaskContext = {
  readonly n: number;
  readonly round: RoundPlace | null;
  readonly clock: Clock;
  readonly rng: Rng;
  /** The strictness when the task is shown. */
  readonly strictness: Strictness;
  /** The learn view when the task is shown: rows and options are read from it. */
  readonly view: LearnView | null;
  /** The items of the track's words by text. */
  readonly items: ReadonlyMap<string, WordItem>;
  /** The origin kanji of the transfers, keyed by kanji; empty when the chunk is not loaded. */
  readonly origins: StrokeChunk;
  /** The kanji of a kana, from the table that comes with them; null without it. */
  readonly originOf: (kana: string) => string | null;
  /** The caret of a word went on: the romaji that a reveal showed is not the next token's. */
  readonly clearReveal: () => void;
  /** The answer is complete; called once, in a key handler. */
  readonly answered: (answer: Answered) => void;
};

/** A task a mechanic built: what the screen shows and how it takes its answer. */
export type BuiltTask = {
  readonly view: TaskView;
  readonly run: TaskRun;
  /** The kana played when the task is shown. */
  readonly sound?: LearnKanaKey;
};

/** What the end of a word session is made from, besides the answers its kit has seen. */
export type WordsEndInput = {
  /** The words of the state when the session started. */
  readonly before: ReadonlyMap<WordKey, WordState>;
  readonly state: ModelState;
  readonly now: number;
  /** A kana was read wrong, in the round too. */
  readonly missedKana: boolean;
};

/** What only a word session needs (P13 plan, D11), from a chunk of its own; good for one session. */
export type WordKit = {
  readonly plan: WordPlan;
  readonly build: (task: WordPlanTask, ctx: TaskContext) => BuiltTask;
  readonly end: (input: WordsEndInput) => WordsEnd;
};

/** A sentence as the plan of a reading gives it. */
export type SentenceTask = {
  readonly kind: 'sentence';
  readonly sentence: Sentence;
  /** It comes back after `once more`. */
  readonly round: boolean;
};

/** The plan of a reading session: words and the kana of the round, and sentences with their kit. */
export type ReadingPlan = Omit<SessionPlan, 'next'> & {
  readonly next: (input: PlanInput, now: number) => SessionTask | SentenceTask | null;
  /** The tasks before the round. */
  readonly size: number;
};

/** What only the sentences of a reading need (P15 plan, D9), from a chunk of its own; good for one reading. */
export type SentenceKit = {
  readonly plan: (words: readonly WordEntry[], rng: Rng) => ReadingPlan;
  readonly build: (task: SentenceTask, ctx: TaskContext) => BuiltTask;
  /** The sentences whose translation was shown, in the order given. */
  readonly end: () => readonly ReadSentence[];
};

// --------------------------------------------------------------------------------------------------

export type LearnSessionDeps = {
  /** `settings.learn.track`: where the plan takes new kana and words from. */
  readonly track: Track;
  /** The words of that track read by `wordEntry` (D20); empty when its chunk did not load. */
  readonly words: readonly WordEntry[];
  /** Those of them left to the word session, by text (P13 plan, D9): none is given. Default: none. */
  readonly held?: ReadonlySet<string>;
  /** The items of those words by text: a word's meaning and the id of a report. */
  readonly items: ReadonlyMap<string, WordItem>;
  /** The origin kanji of a katakana track's transfers (D27); none without the chunk. */
  readonly origins?: StrokeChunk;
  readonly originOf?: (kana: string) => string | null;
  /** The kinds the screen draws (`SESSION_FEATURES`). */
  readonly features: ReadonlySet<PlanFeature>;
  readonly store: SessionStore;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly rng: Rng;
  readonly audio: AudioProvider;
  /** The switch of the sound: while it is off nothing plays by itself. */
  readonly soundOn: ReadonlySignal<boolean>;
  /** Turns it, inside the press. */
  readonly setSound: (on: boolean) => void;
  /** Read at each task, so a change of the setting applies to the next one. */
  readonly strictness: () => Strictness;
  readonly tasks?: number;
  /**
   * The forecast shown for the session's track when it starts, or null when none was ready: the
   * summary compares it with the one after the session (P8 plan, D9). Read once, in `start()`.
   */
  readonly forecastBefore?: () => ShownForecast | null;
};

export interface LearnSession {
  readonly task: ReadonlySignal<TaskView | null>;
  /** The answer to a choice; changes once, on the answer. */
  readonly choice: ReadonlySignal<Choice | null>;
  /** What a task answered wrong shows while it is held (D23); null otherwise. */
  readonly feedback: ReadonlySignal<Feedback | null>;
  /** The screen of an answered word; null otherwise. */
  readonly word: ReadonlySignal<WordScreen | null>;
  /** A build is answered: the kana it makes and its reading are shown. Changes once, on the answer. */
  readonly built: ReadonlySignal<boolean>;
  readonly notice: ReadonlySignal<Notice>;
  /**
   * Rejected keys stand after the buffer of a task that has an answer to show (P16 plan, D7): Enter
   * shows it. It changes on a keystroke, so the screen binds it to the DOM and never renders for it.
   */
  readonly rejected: ReadonlySignal<boolean>;
  readonly phase: ReadonlySignal<Phase>;
  readonly summary: ReadonlySignal<SessionSummary | null>;
  /** The result of a test, once it has ended; null otherwise. */
  readonly result: ReadonlySignal<TestResult | null>;
  /** What a reading session read, once it has ended; null otherwise. */
  readonly read: ReadonlySignal<Read | null>;
  /** What a word session did, once it has ended; null otherwise. It is kept in memory only. */
  readonly words: ReadonlySignal<WordsEnd | null>;
  /** A reading session runs, or has ended. */
  readonly reading: boolean;
  /** A word session runs, or has ended. */
  readonly ofWords: boolean;
  /**
   * The 0-based numbers of the session's tasks with a `wrong` verdict: their ticks are `miss`
   * (design 149). It grows when the answer is recorded, never in a key handler.
   */
  readonly misses: ReadonlySignal<readonly number[]>;
  /** The same for the round's tasks, numbered within the round. */
  readonly roundMisses: ReadonlySignal<readonly number[]>;
  /** The track the session plans from. */
  readonly track: Track;
  /** The forecast of the session's track when it started; null when none was ready. */
  readonly forecastBefore: ShownForecast | null;
  /**
   * The ticks: the session's tasks, the rows of the track in a test, the sentences and words of a
   * reading session.
   * In a word session it changes with a task shown and an answer recorded: a word read wrong comes
   * back, and a failed one may take the place of a new one.
   */
  readonly total: number;
  /** Shows the first task. */
  start: () => void;
  /**
   * Starts a placement test of `track` (P11 plan, D6), from the row `from` when it is given: its
   * opening screen first. No `start` event, forecast, round or summary; the test writes its `test`
   * event with its first recorded row.
   */
  startTest: (track: Track, from?: RowId) => void;
  /**
   * Starts a reading session on `words`, those the learner can read (P12 plan, D10): a sandbox. It
   * writes no event, asks for no sync and has no forecast or summary; it ends in the phase `read`.
   * With `sentences` (P15 plan, D9) those come first, behind a screen of their own, and take the
   * place of as many words.
   */
  startReading: (words: readonly WordEntry[], sentences?: SentenceKit | null) => void;
  /**
   * Starts a word session on `kit` (P13 plan, D11). It ends in the phase `words`; with no first task
   * the phase stays `idle`, and the page goes home.
   */
  startWords: (kit: WordKit) => void;
  /** The task is on screen: its answer time runs from now, and keys are taken. */
  attach: (port: TaskPort) => void;
  handleIntent: (intent: KeyIntent) => void;
  /**
   * Esc, or the button on a touch screen. A typed task, by Enter after a rejected key too: shows the
   * romaji; counts as an error. A task by ear: `can't listen now`, the same kana asked without sound
   * in its place, nothing recorded and no other by ear until the session ends.
   */
  reveal: () => void;
  /**
   * A choice: the option at `index`. After a wrong one of a task by ear: plays the kana of the card
   * chosen or of the right one, also with the switch off.
   */
  choose: (index: number) => void;
  /**
   * A held answer or a screen of its own: on to the word's next screen or to the next task. A screen
   * that is `guarded` ignores it at first; with `keep` it acts when the guard ends.
   */
  advance: (keep?: boolean) => void;
  /** `I already know it`, on the screen `new` of a word: its question comes at once (230). */
  second: () => void;
  /** The switch is on and the task on screen has a sound and no answer yet: Space plays it again. */
  readonly hears: ReadonlySignal<boolean>;
  /** The sound of the task on screen again (`listen again`); nothing while `hears` is false. */
  listen: () => void;
  /** Turns the switch of the sound; off, it stops the sound, and is `can't listen now` of a task by ear. */
  toggleSound: () => void;
  /** The tab was hidden during a task: it starts over. */
  restart: () => void;
  /**
   * Stops without a summary or an end; every answer is already recorded or will be. A test with a
   * recorded row shows its result instead (phase `result`), a reading session with a word read or a
   * translation shown its end (phase `read`).
   */
  leave: () => void;
}

/** A task of the round: a kana typed again, or a sentence that was not clear. */
const ofRound = (task: SessionTask | SentenceTask): boolean => 'round' in task && task.round;

/**
 * A learning session (docs/spec/learning-session.md): the tasks of the session plan
 * of the model, each planned when it is shown, then the round. It holds no DOM: the screen hands it
 * a `TaskPort` once a task is on display and calls `handleIntent`, `choose` and `advance`. The
 * signals change once per task (`task`) and once per answer that the screen shows (`choice`,
 * `feedback`, the ticks), in one batch; a keystroke changes none of them.
 */
export function createLearnSession(deps: LearnSessionDeps): LearnSession {
  const { track, store, clock, scheduler, rng, audio, soundOn } = deps;
  const total = deps.tasks ?? SESSION_TASKS;

  const task = signal<TaskView | null>(null);
  const choice = signal<Choice | null>(null);
  const feedback = signal<Feedback | null>(null);
  const word = signal<WordScreen | null>(null);
  const built = signal(false);
  const notice = signal<Notice>({ kind: 'none' });
  const rejected = signal(false);
  const phase = signal<Phase>('idle');
  const summary = signal<SessionSummary | null>(null);
  const result = signal<TestResult | null>(null);
  const read = signal<Read | null>(null);
  const words = signal<WordsEnd | null>(null);
  const misses = signal<readonly number[]>([]);
  const roundMisses = signal<readonly number[]>([]);
  /** The sound of the task on screen. */
  const sound = signal<LearnKanaKey | null>(null);
  const hears = computed(() => soundOn.value && sound.value !== null && phase.value === 'task');
  let forecastBefore: ShownForecast | null = null;

  let plan: SessionPlan | ReadingPlan | null = null;
  /** The task of the plan on screen. */
  let given: SessionTask | SentenceTask | null = null;
  let run: TaskRun | null = null;
  let attached = false;
  /** The sound of the task on screen until it is attached, once. */
  let unheard: LearnKanaKey | null = null;
  /** The sound of a task that waits for the end of the last one. */
  let soundTimer: TimeoutHandle | null = null;
  /** When `can't listen now` was said: no task by ear until the session ends. */
  let refusedAt: number | null = null;
  /** Shows the round's first task, or the closing word, which stands behind its screen. */
  let pending: (() => void) | null = null;
  /** The screens of an answered word still to show. */
  let screens: readonly HeldScreen[] = [];
  /** The step after those screens, and the one `second` shows, under the same number. */
  let follow: BuiltTask | null = null;
  let other: BuiltTask | null = null;
  /** The time before which `advance` does not go on: the screen shown is guarded. */
  let guardedTo = 0;
  let before: LearnView | null = store.view.value;
  let timer: TimeoutHandle | null = null;
  const mixups: Mixup[] = [];
  /** The kana with a `wrong` verdict, in the order of their first error: the plan's wrong list. */
  const errors: LearnKanaKey[] = [];
  /** Those judged `wrong` in a typed answer, for the summary: a wrong choice is one of `mixups`. */
  const typedErrors: LearnKanaKey[] = [];
  /** The track of a running test; null in a learning session. */
  let testTrack: Track | null = null;
  /** A row of the test is recorded: its `test` event is written, and Leave shows the result. */
  let tested = false;
  /** The number of tasks of a running reading session; null otherwise. */
  let readTotal: number | null = null;
  const readWords: ReadWord[] = [];
  /** The kit of its sentences; null when it has none. */
  let sentences: SentenceKit | null = null;
  /** The kit of a running word session; null otherwise. */
  let kit: WordKit | null = null;
  /** The size of its plan when it was last asked. */
  let wordsTotal = 0;
  /** The words of the state when it started. */
  let wordsBefore: ReadonlyMap<WordKey, WordState> = new Map();
  /** The kana read wrong under the number on screen: its plan gets them with the outcome. */
  let misread: readonly LearnKanaKey[] = [];
  /** An answer's deferred record has not run yet. */
  let recording = false;
  /** Leave came while a row, a word or a sentence was being recorded: the test or the reading ends after it. */
  let leaving = false;
  /** A row the store could not record (it was not ready): the test cannot go on. */
  let lost = false;
  /** The kana of the rows the test recorded: the result lists those it introduced. */
  const asked = new Set<string>();

  // A test writes its `test` event with its first recorded row (D5), so a test left before that row
  // leaves nothing in the log.
  const testStore: SessionStore = {
    ...store,
    recordTokens: (input) => {
      const verdicts = store.recordTokens(
        tested || testTrack === null ? input : { ...input, test: testTrack },
      );
      if (verdicts === null) lost = true;
      else {
        tested = true;
        for (const answer of input.answers) asked.add(answer.key);
      }
      return verdicts;
    },
  };

  // The only store a reading session writes to: it writes nothing.
  const sandbox = sandboxStore(store, verdictOf);
  /** Where the answers of what runs now go. */
  let target: SessionStore = store;

  const clearTimer = (): void => {
    if (timer !== null) scheduler.clearTimeout(timer);
    timer = null;
  };

  const dropSound = (): void => {
    if (soundTimer !== null) scheduler.clearTimeout(soundTimer);
    soundTimer = null;
  };

  const silence = (): void => {
    dropSound();
    audio.stop();
  };

  // The sound of a task, also late, when its file or the audio of the page comes, until the task is
  // answered.
  const playTask = (key: LearnKanaKey, of: TaskRun): void => {
    audio.play(key, () => run === of && phase.peek() === 'task');
  };

  // An introduction and a task by ear are heard as they appear, after the end of the last sound.
  const playShown = (key: LearnKanaKey, wait: number, of: TaskRun): void => {
    soundTimer = scheduler.setTimeout(() => {
      soundTimer = null;
      playTask(key, of);
    }, wait);
  };

  /** Nothing is on screen any more: no task, no screen behind it, no timer. */
  const stop = (): void => {
    clearTimer();
    run = null;
    attached = false;
    pending = null;
    screens = [];
    follow = null;
    other = null;
    leaving = false;
  };

  /** Empties what the last run left, before a new one. */
  const reset = (): void => {
    stop();
    recording = false;
    given = null;
    misread = [];
    errors.length = 0;
    typedErrors.length = 0;
    mixups.length = 0;
    readWords.length = 0;
    refusedAt = null;
    sentences = null;
    misses.value = [];
    roundMisses.value = [];
  };

  const finishTest = (of: Track, left: boolean): void => {
    stop();
    requestSync();
    result.value = testResultOf(of, asked, store.view.value, left);
    phase.value = 'result';
  };

  const toIdle = (): void => {
    stop();
    phase.value = 'idle';
  };

  // A reading session ends with the words read and the sentences whose translation was shown, also
  // on Leave; before the first of either it leaves nothing to show.
  const endReading = (): void => {
    const shown = sentences?.end() ?? [];
    if (readWords.length === 0 && shown.length === 0) {
      toIdle();
      return;
    }
    stop();
    read.value = { words: [...readWords], sentences: shown };
    phase.value = 'read';
  };

  // A test ends with its result once a row is recorded; before that it leaves nothing (D6).
  const endTest = (of: Track): void => {
    if (tested) finishTest(of, true);
    else toIdle();
  };

  const finish = (): void => {
    if (testTrack !== null) {
      finishTest(testTrack, false);
      return;
    }
    if (readTotal !== null) {
      endReading();
      return;
    }
    clearTimer();
    run = null;
    // After the round (D21): a session left before it has no end.
    store.endSession();
    requestSync();
    const after = store.view.value;
    // Copies: a new `start()` empties the session's lists.
    const listed = { mixups: [...mixups], errors: [...typedErrors] };
    if (before !== null && after !== null) {
      summary.value = summarize({ before, after, ...listed });
    } else {
      summary.value = {
        introduced: [],
        learned: [],
        faster: [],
        slower: [],
        ...listed,
        states: new Map(),
        stats: null,
      };
    }
    phase.value = 'summary';
  };

  const show = (
    view: TaskView,
    next: TaskRun | null,
    waiting: boolean,
    heard: LearnKanaKey | null = null,
  ): void => {
    run = next;
    attached = false;
    unheard = heard;
    screens = [];
    follow = null;
    other = null;
    guardedTo = 0;
    batch(() => {
      task.value = view;
      sound.value = heard;
      choice.value = null;
      feedback.value = null;
      word.value = null;
      built.value = false;
      notice.value = { kind: 'none' };
      rejected.value = false;
      phase.value = waiting ? 'waiting' : 'task';
    });
  };

  const showScreen = (screen: HeldScreen, inRound: boolean): void => {
    guardedTo = screen.guarded === true ? clock.now() + MEANING_GUARD_MS : 0;
    word.value = screen.word;
    feedback.value =
      screen.error === null
        ? null
        : {
            ...screen.error,
            promise: [
              ...promised(screen.promise, errors, inRound),
              ...(screen.comesBack === undefined ? [] : [screen.comesBack]),
            ],
          };
  };

  /** Tells the plan of a word session what came of the word, once its events are folded. */
  const recordOutcome = ({ plan: wordPlan }: WordKit, outcome: WordOutcome): void => {
    wordPlan.record(outcome, misread);
    const state = store.liveModelState();
    if (state !== null) wordsTotal = wordPlan.size(state, clock.now());
  };

  // The meaning of a new word: its introduction is deferred as an answer's record is, and keys wait
  // for it. Leaving stops the timer: the word stays new.
  const showIntroduced = (screen: HeldScreen, key: WordKey, from: WordKit): void => {
    phase.value = 'answered';
    timer = scheduler.setTimeout(() => {
      store.introduce(key);
      recordOutcome(from, 'shown');
      batch(() => {
        showScreen(screen, false);
        phase.value = 'waiting';
      });
    }, 0);
  };

  // The mechanic's deferred part, then what the screen shows of it, in one batch: one render.
  const settle = (answered: Answered, from: TaskRun, view: TaskView, into: SessionStore): void => {
    const judged = answered.record(into);
    recording = false;
    if (testTrack !== null && (leaving || lost)) {
      endTest(testTrack);
      return;
    }
    if (readTotal !== null && given?.kind === 'word') {
      const { word: entry } = given;
      const item = deps.items.get(entry.text) ?? null;
      readWords.push({ word: entry, item, wrong: judged.wrong.length > 0 });
    }
    if (readTotal !== null && leaving) {
      endReading();
      return;
    }
    // The learner left, or the session went on: the answer is recorded, nothing is shown.
    if (run !== from || phase.value !== 'answered') return;
    if (kit === null) plan?.record(judged.wrong);
    else {
      misread = [...misread, ...judged.wrong];
      if (judged.outcome !== undefined) recordOutcome(kit, judged.outcome);
    }
    for (const key of judged.wrong) {
      if (!errors.includes(key)) errors.push(key);
      if (judged.choice === null && !typedErrors.includes(key)) typedErrors.push(key);
    }
    if (judged.mixup !== null) {
      const { key, chosen } = judged.mixup;
      if (!mixups.some((m) => m.key === key && m.chosen === chosen)) mixups.push(judged.mixup);
    }
    const round = view.round;
    const [first, ...rest] = judged.screens ?? [];
    const { then: next } = judged;
    batch(() => {
      if (judged.miss) {
        // The steps of a word or a sentence share a tick.
        const [ticks, at] = round === null ? [misses, view.n - 1] : [roundMisses, round.n - 1];
        if (!ticks.value.includes(at)) ticks.value = [...ticks.value, at];
      }
      if (next !== undefined && first === undefined) {
        show(next.view, next.run, false, next.sound);
        return;
      }
      screens = rest;
      follow = next ?? null;
      other = judged.second ?? null;
      if (judged.choice !== null) choice.value = judged.choice;
      if (judged.built === true) built.value = true;
      if (first !== undefined) showScreen(first, round !== null);
      else if (judged.error !== null) {
        feedback.value = {
          ...judged.error,
          promise: promised(judged.wrong, errors, round !== null),
        };
      }
      if (judged.held) phase.value = 'waiting';
    });
    if (judged.held || next !== undefined) return;
    if (judged.now === true) showNext();
    else timer = scheduler.setTimeout(showNext, ANSWER_PAUSE_MS);
  };

  const context = (n: number, round: RoundPlace | null): TaskContext => ({
    n,
    round,
    clock,
    rng,
    strictness: deps.strictness(),
    view: store.view.value,
    items: deps.items,
    origins: deps.origins ?? {},
    originOf: deps.originOf ?? (() => null),
    clearReveal: () => {
      if (notice.value.kind === 'revealed') notice.value = { kind: 'none' };
    },
    answered: (answered) => {
      const from = run;
      const view = task.value;
      const into = target;
      if (from === null || view === null || phase.value !== 'task') return;
      phase.value = 'answered';
      dropSound();
      // Without `late`: a key handler only starts a sound that is ready.
      if (answered.key !== null && soundOn.peek()) audio.play(answered.key);
      // The record is deferred: a key handler does no fold, grade or IndexedDB call (D21). The
      // pause starts once the verdict is known.
      recording = true;
      scheduler.setTimeout(() => {
        settle(answered, from, view, into);
      }, 0);
    },
  });

  const present = (next: SessionTask | SentenceTask): void => {
    if (plan === null) return;
    const round = ofRound(next) ? { n: plan.roundCount, size: plan.roundSize ?? 0 } : null;
    // A test row's number is its place in the track (decision 182), not the count of rows given.
    const n =
      next.kind === 'place'
        ? trackRows(testTrack ?? track).findIndex((row) => row.id === next.row) + 1
        : plan.count;
    const ctx = context(n, round);
    const built =
      next.kind === 'sentence'
        ? (sentences?.build(next, ctx) ?? null)
        : (typedTask(next, ctx) ?? streamTask(next, ctx) ?? choiceTask(next, ctx));
    // A kind this screen does not draw is never planned (`SESSION_FEATURES`); were it given, the
    // session goes on to the next task.
    if (built === null) {
      showNext();
      return;
    }
    given = next;
    show(built.view, built.run, false, built.sound);
  };

  // The round and the closing word open with a screen of their own (decisions 162, 165).
  const showBreak = (
    next: SessionTask | SentenceTask,
    of: 'round' | 'closing',
    round: RoundPlace | null,
    keys: readonly LearnKanaKey[],
  ): void => {
    pending = () => {
      present(next);
    };
    show({ kind: 'break', n: plan?.count ?? 0, round, of, keys, from: null }, null, true);
  };

  const finishWords = ({ plan: wordPlan, end }: WordKit): void => {
    const state = store.liveModelState();
    // Nothing was asked: a pull took the first task between the home and the start.
    if (wordPlan.count === 0 || state === null) {
      toIdle();
      return;
    }
    stop();
    store.endSession();
    requestSync();
    words.value = end({
      before: wordsBefore,
      state,
      now: clock.now(),
      missedKana: errors.length > 0,
    });
    phase.value = 'words';
  };

  const showNextWord = (from: WordKit): void => {
    const { plan: wordPlan } = from;
    const state = store.liveModelState();
    const now = clock.now();
    const next = state === null ? null : wordPlan.next(state, now);
    if (next === null || state === null) {
      finishWords(from);
      return;
    }
    wordsTotal = wordPlan.size(state, now);
    misread = [];
    const items = wordPlan.round;
    const round = items === null ? null : { n: wordPlan.roundCount, size: items.length };
    const presentWord = (): void => {
      const built = from.build(next, context(wordPlan.count, round));
      show(built.view, built.run, false, built.sound);
    };
    if (items === null || round?.n !== 1) {
      presentWord();
      return;
    }
    pending = presentWord;
    const opening = { n: 0, size: round.size };
    show({ kind: 'break', n: wordPlan.count, round: opening, of: 'words', items }, null, true);
  };

  // The plan runs here, when a task is shown, never in a key handler (D21).
  function showNext(): void {
    clearTimer();
    if (kit !== null) {
      showNextWord(kit);
      return;
    }
    const state = store.liveModelState();
    const next =
      plan === null || state === null
        ? null
        : plan.next({ state, stats: store.stats() }, clock.now());
    if (next === null || plan === null) {
      finish();
      return;
    }
    if (ofRound(next) && plan.roundCount === 1) {
      showBreak(next, 'round', { n: 0, size: plan.roundSize ?? 0 }, plan.roundKana ?? []);
      return;
    }
    if (next.kind === 'word' && next.closing) {
      // A copy: the plan goes on adding the kana of its tasks.
      showBreak(next, 'closing', null, [...plan.seen]);
      return;
    }
    present(next);
  }

  /** A task by ear waits for its answer. */
  const asksByEar = (): boolean => phase.peek() === 'task' && task.peek()?.kind === 'listening';

  // `can't listen now`: the task the plan gives without sound, for the same kana, under the same
  // number. Nothing is recorded.
  const cannotListen = (): void => {
    refusedAt = clock.now();
    silence();
    const state = store.liveModelState();
    const next =
      plan === null || state === null
        ? null
        : plan.instead({ state, stats: store.stats() }, clock.now());
    if (next === null) showNext();
    else present(next);
  };

  // After a wrong choice of a task by ear the two marked cards play their kana, to be compared. The
  // learner asks for it, so the switch does not matter and a sound that is not in may come late.
  const compare = (index: number): void => {
    const view = task.peek();
    const marks = choice.peek();
    if (view?.kind !== 'listening' || marks === null) return;
    const key = view.options[index];
    if (key === undefined || (index !== marks.index && index !== marks.right)) return;
    const of = run;
    audio.play(key, () => run === of && phase.peek() === 'waiting');
  };

  const reveal = (): void => {
    if (run === null || !attached || phase.value !== 'task') return;
    if (asksByEar()) {
      cannotListen();
      return;
    }
    if (refusedAt !== null && clock.now() - refusedAt < REFUSAL_GUARD_MS) return;
    const answer = run.reveal();
    if (answer !== null) notice.value = { kind: 'revealed', ...answer };
  };

  const advance = (keep = false): void => {
    if (phase.value !== 'waiting') return;
    const left = guardedTo - clock.now();
    if (left > 0) {
      // Lost, an early Enter would look like a screen that hangs (design decision 260).
      if (!keep) return;
      clearTimer();
      timer = scheduler.setTimeout(() => {
        guardedTo = 0;
        advance();
      }, left);
      return;
    }
    clearTimer();
    const [screen, ...rest] = screens;
    if (screen !== undefined) {
      screens = rest;
      other = null;
      if (screen.introduces !== undefined && kit !== null) {
        showIntroduced(screen, screen.introduces, kit);
        return;
      }
      batch(() => {
        showScreen(screen, (task.value?.round ?? null) !== null);
      });
      return;
    }
    if (follow !== null) {
      show(follow.view, follow.run, false, follow.sound);
      return;
    }
    const next = pending;
    pending = null;
    if (next === null) showNext();
    else next();
  };

  return {
    task,
    choice,
    feedback,
    word,
    built,
    notice,
    rejected,
    phase,
    summary,
    result,
    misses,
    roundMisses,
    read,
    words,
    get reading() {
      return readTotal !== null;
    },
    get ofWords() {
      return kit !== null;
    },
    get track() {
      return testTrack ?? track;
    },
    get forecastBefore() {
      return forecastBefore;
    },
    get total() {
      if (testTrack !== null) return trackRows(testTrack).length;
      if (kit !== null) return wordsTotal;
      return readTotal ?? total;
    },

    start() {
      testTrack = null;
      readTotal = null;
      kit = null;
      target = store;
      before = store.view.value;
      // Read before `startSession`, which drops the insights request (D8).
      forecastBefore = deps.forecastBefore?.() ?? null;
      plan = createSessionPlan({
        track,
        words: deps.words,
        ...(deps.held === undefined ? {} : { held: deps.held }),
        rng,
        features: deps.features,
        heard: (key) => refusedAt === null && soundOn.peek() && audio.canPlay(key),
        tasks: total,
      });
      reset();
      store.startSession();
      showNext();
    },

    startTest(of, from) {
      testTrack = of;
      readTotal = null;
      kit = null;
      target = testStore;
      tested = false;
      lost = false;
      asked.clear();
      forecastBefore = null;
      result.value = null;
      plan = createPlacementPlan({ track: of, rng, ...(from === undefined ? {} : { from }) });
      reset();
      // Every test opens with its own screen (decision 181): it logs nothing, and `start` shows the
      // first row, whose time runs from its display. Its click gives a phone its keyboard.
      const first = firstRowToAsk(of, store.view.value, from);
      show({ kind: 'break', n: 0, round: null, of: 'test', keys: [], from: first }, null, true);
    },

    startReading(entries, withSentences = null) {
      testTrack = null;
      kit = null;
      target = sandbox;
      forecastBefore = null;
      read.value = null;
      const reading =
        withSentences?.plan(entries, rng) ?? createReadingPlan({ words: entries, rng });
      plan = reading;
      readTotal = reading.size;
      reset();
      sentences = withSentences;
      if (sentences === null) {
        showNext();
        return;
      }
      // Every reading with sentences opens with a screen of its own (decision 258), which takes no
      // task; `advance` then asks the plan for the first.
      show({ kind: 'break', n: 0, round: null, of: 'sentences', keys: [], from: null }, null, true);
    },

    startWords(next) {
      testTrack = null;
      readTotal = null;
      kit = next;
      target = store;
      forecastBefore = null;
      words.value = null;
      plan = null;
      wordsTotal = 0;
      // A copy: the next event changes the map in place.
      wordsBefore = new Map(store.liveModelState()?.words);
      reset();
      store.startWords();
      showNext();
    },

    attach(port) {
      if (run === null || phase.value !== 'task') return;
      attached = true;
      // Read before it plays: the answer time of a task by ear runs from the start of its sound.
      const first = unheard;
      unheard = null;
      const heard = first !== null && soundOn.peek();
      const wait = heard ? audio.left() : 0;
      if (heard) playShown(first, wait, run);
      // The rejected keys on screen, for Enter (D7). An introduction has no answer to show: its
      // rejected keys never set it.
      const kind = task.value?.kind;
      if (kind === 'introduction' || kind === 'rule') {
        run.attach(port, wait);
        return;
      }
      run.attach(
        {
          ...port,
          setMissed: (keys) => {
            rejected.value = keys !== '';
            port.setMissed(keys);
          },
          reset: () => {
            rejected.value = false;
            port.reset();
          },
        },
        wait,
      );
    },

    handleIntent(intent) {
      if (run === null || !attached || phase.value !== 'task') return;
      if (intent.kind === 'reveal') reveal();
      else if (intent.kind === 'erase') run.erase();
      else if (intent.kind === 'char') run.type(intent.char);
    },

    reveal,

    choose(index) {
      if (phase.peek() === 'waiting') compare(index);
      if (run === null || !attached || phase.value !== 'task') return;
      run.choose(index);
    },

    advance,

    second() {
      if (phase.value !== 'waiting' || other === null) return;
      show(other.view, other.run, false, other.sound);
    },

    hears,

    listen() {
      const key = sound.peek();
      if (run === null || !attached || key === null || !hears.peek()) return;
      // The one that still waits for the end of the last sound would cut this one.
      dropSound();
      playTask(key, run);
    },

    toggleSound() {
      const on = !soundOn.peek();
      deps.setSound(on);
      if (on) return;
      silence();
      if (asksByEar()) cannotListen();
    },

    restart() {
      if (run === null || !attached || phase.value !== 'task') return;
      if (run.restart()) notice.value = { kind: 'restarted' };
    },

    leave() {
      // An end is kept: leaving after it must not wipe it.
      if (['summary', 'result', 'read', 'words'].includes(phase.value)) return;
      silence();
      if (testTrack !== null || readTotal !== null) {
        // Leave once a row is recorded shows the result (D6), and once a word is read or a
        // translation shown the end of the reading; an answer being recorded settles first.
        if (recording) leaving = true;
        else if (testTrack !== null) endTest(testTrack);
        else endReading();
        return;
      }
      toIdle();
    },
  };
}
