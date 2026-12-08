import { similarPairs } from '@nekotype/engine';
import type { Script } from '@nekotype/engine';
import { ROUND_MAX } from '@nekotype/model';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { hasString } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { displayRomaji, keysOfTrack, mnemonicOf, trackOfKey } from '@/entities/learn';

// What a task answered wrong shows (P9 plan, D23; design decision 160): the learner's answer next
// to the right one, the difference of a similar pair and the promise that the kana comes back. Pure
// functions of the answer: the session calls them in its deferred callback, never in a key handler.

/** A kana as the feedback shows it: the character and its romaji (decision 96). */
export type ShownKana = { readonly kana: string; readonly romaji: string };

/** The learner's answer next to the right one, as a sentence for a screen reader. */
export type FeedbackPair =
  /** A typed kana whose keys named another kana: `me is め · this is ぬ nu`. */
  | { readonly kind: 'typed'; readonly yours: ShownKana; readonly right: ShownKana }
  /** A typed kana after a reveal, or keys that named no kana: `this is ぬ nu`. */
  | { readonly kind: 'revealed'; readonly right: ShownKana }
  /** A choice: `め is me · nu is ぬ`. */
  | { readonly kind: 'chosen'; readonly yours: ShownKana; readonly right: ShownKana };

/** The values of a line that only its task has; the screen holds the strings. */
export type TaskLine =
  /** Hiragana or katakana? answered wrong: `リ is katakana; its hiragana is り`. */
  | {
      readonly kind: 'script';
      readonly script: Script;
      readonly kana: string;
      /** The same kana in the other script; null for a katakana that hiragana has none of (ファ). */
      readonly twin: string | null;
    }
  /** A transfer answered wrong: `タ is ta · か ka → カ`. */
  | {
      readonly kind: 'transfer';
      readonly yours: ShownKana;
      readonly from: ShownKana;
      /** The katakana that was the answer. */
      readonly right: string;
    }
  /** Find the error answered wrong: `し was shown as chi; it is shi`. */
  | {
      readonly kind: 'mismatch';
      readonly kana: string;
      readonly wrong: string;
      readonly right: string;
    }
  /**
   * The end of a fluency run (decision 173): `done`, or with an error the first wrong kana as a
   * pair line. `yours` is null when its keys named no kana (a reveal).
   */
  | {
      readonly kind: 'run';
      readonly miss: { readonly yours: ShownKana | null; readonly right: ShownKana } | null;
    };

/** What an error shows before the session adds the promise. */
export type TaskError = {
  /** A typed kana: the stage compares; `yours` is null when the keys named no kana. */
  readonly compare: { readonly yours: ShownKana | null; readonly right: ShownKana } | null;
  /** Null where the screen names no pair: the rule and the marked word of an error in a word. */
  readonly pair: FeedbackPair | null;
  /** The line on how the two kana differ, when they are a similar pair with a line. */
  readonly difference: TranslationKey | null;
  /**
   * The right kana's mnemonic, for a typed kana whose keys named no kana or that was revealed
   * (P11 plan, D9); null for every other error, and while its part is not loaded.
   */
  readonly mnemonic: string | null;
  /** A line of the task's own (a script, find the error), shown in place of the difference. */
  readonly line?: TaskLine;
};

export type Feedback = TaskError & {
  /** The kana the round brings back, named by the promise in the order answered; none: no promise. */
  readonly promise: readonly string[];
};

const SCRIPT_LETTER: Readonly<Record<Script, string>> = { hiragana: 'h', katakana: 'k' };

function kanaOf(key: LearnKanaKey): string {
  return key.slice(key.indexOf(':') + 1);
}

export function shownKana(key: LearnKanaKey): ShownKana {
  return { kana: kanaOf(key), romaji: displayRomaji(key) };
}

/**
 * The key of the line on how `a` and `b` differ (`session.pair.h.nu.me`): the romaji of the pair in
 * the order of `similarPairs`, as learning shows them (ン is `n`). Null for kana of two tracks, for a
 * pair the table does not hold, and while the dictionary has no line for it.
 */
export function differenceOf(a: LearnKanaKey, b: LearnKanaKey): TranslationKey | null {
  const script = trackOfKey(a);
  if (trackOfKey(b) !== script) return null;
  const one = kanaOf(a);
  const other = kanaOf(b);
  const pair = similarPairs[script].find(
    ([x, y]) => (x === one && y === other) || (x === other && y === one),
  );
  if (pair === undefined) return null;
  const [first, second] = pair;
  const key = `session.pair.${SCRIPT_LETTER[script]}.${displayRomaji(`${script}:${first}`)}.${displayRomaji(`${script}:${second}`)}`;
  return hasString(key) ? key : null;
}

/**
 * A typed kana answered wrong: `yours` is the kana its first error named (`wrongKana`), if any.
 * `romaji`: what the right one is typed as, where that is not its displayed romaji (ん in a word).
 */
export function typedError(
  right: LearnKanaKey,
  yours: LearnKanaKey | null,
  romaji = displayRomaji(right),
): TaskError {
  const shownRight = { kana: kanaOf(right), romaji };
  if (yours === null) {
    return {
      compare: { yours: null, right: shownRight },
      pair: { kind: 'revealed', right: shownRight },
      difference: null,
      mnemonic: mnemonicOf(right),
    };
  }
  const shownYours = shownKana(yours);
  return {
    compare: { yours: shownYours, right: shownRight },
    pair: { kind: 'typed', yours: shownYours, right: shownRight },
    difference: differenceOf(right, yours),
    mnemonic: null,
  };
}

/** An error whose screen marks the word itself (decision 164): no comparison and no pair. */
export const MARKED_ERROR: TaskError = {
  compare: null,
  pair: null,
  difference: null,
  mnemonic: null,
};

/** A choice answered wrong: the options keep their marks, so the stage compares nothing. */
export function choiceError(right: LearnKanaKey, chosen: LearnKanaKey): TaskError {
  return {
    compare: null,
    pair: { kind: 'chosen', yours: shownKana(chosen), right: shownKana(right) },
    difference: differenceOf(right, chosen),
    mnemonic: null,
  };
}

/**
 * The same kana in the other script: hiragana and katakana are a fixed distance apart. Null where
 * the other track has none (the katakana of foreign sounds, ファ).
 */
export function twinOf(key: LearnKanaKey): LearnKanaKey | null {
  const hiragana = trackOfKey(key) === 'hiragana';
  const shift = hiragana ? 0x60 : -0x60;
  const twin = Array.from(kanaOf(key), (char) =>
    String.fromCodePoint((char.codePointAt(0) ?? 0) + shift),
  ).join('');
  const other: LearnKanaKey = `${hiragana ? 'katakana' : 'hiragana'}:${twin}`;
  return keysOfTrack(hiragana ? 'katakana' : 'hiragana').includes(other) ? other : null;
}

/** Hiragana or katakana? answered wrong (decision 172): no pair, no difference, no promise. */
export function scriptError(key: LearnKanaKey): TaskError {
  const twin = twinOf(key);
  return {
    compare: null,
    pair: null,
    difference: null,
    mnemonic: null,
    line: {
      kind: 'script',
      script: trackOfKey(key),
      kana: kanaOf(key),
      twin: twin === null ? null : kanaOf(twin),
    },
  };
}

/** A transfer answered wrong (decision 169): the katakana chosen, the hiragana asked and its katakana. */
export function transferError(
  right: LearnKanaKey,
  chosen: LearnKanaKey,
  from: LearnKanaKey,
): TaskError {
  return {
    compare: null,
    pair: null,
    difference: null,
    mnemonic: null,
    line: {
      kind: 'transfer',
      yours: shownKana(chosen),
      from: shownKana(from),
      right: kanaOf(right),
    },
  };
}

/** Find the error answered wrong (decision 171): the odd kana, the romaji it wore and its own. */
export function mismatchError(odd: LearnKanaKey, wore: LearnKanaKey): TaskError {
  return {
    compare: null,
    pair: null,
    difference: null,
    mnemonic: null,
    line: {
      kind: 'mismatch',
      kana: kanaOf(odd),
      wrong: displayRomaji(wore),
      right: displayRomaji(odd),
    },
  };
}

/** The end of a fluency run; `first` is its first wrong kana and the kana its keys named. */
export function runError(
  first: { readonly key: LearnKanaKey; readonly named: LearnKanaKey | null } | null,
): TaskError {
  const miss =
    first === null
      ? null
      : {
          yours: first.named === null ? null : shownKana(first.named),
          right: shownKana(first.key),
        };
  return {
    compare: null,
    pair: null,
    difference:
      first === null || first.named === null ? null : differenceOf(first.key, first.named),
    mnemonic: first !== null && first.named === null ? mnemonicOf(first.key) : null,
    line: { kind: 'run', miss },
  };
}

/**
 * The kana of a task that the promise names (D23): those of `wrong` among the first `ROUND_MAX`
 * kana of `errors`, the session's kana answered wrong in the order of their first error (the list
 * the round takes, this task's included). None in the round, which brings nothing back.
 */
export function promised(
  wrong: readonly LearnKanaKey[],
  errors: readonly LearnKanaKey[],
  inRound: boolean,
): readonly string[] {
  if (inRound) return [];
  const taken = new Set(errors.slice(0, ROUND_MAX));
  return wrong.filter((key) => taken.has(key)).map(kanaOf);
}
