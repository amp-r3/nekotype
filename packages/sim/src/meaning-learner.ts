import type { MeaningKey } from '@nekotype/shared/types';
import { DAY_MS, REFERENCE } from './learner';
import type { ReferenceParams } from './learner';
import type { Meaning } from './meanings';
import { logNormal } from './rng';
import type { Rng } from './rng';

/**
 * The reference learner's memory of meanings (P13): of the same family as that of the kana,
 * exponential forgetting with a difficulty per word, never read by the rules it measures. Every
 * constant is an assumption, listed in docs/research/2026-12-22-p13-word-meanings.md.
 */
export interface MeaningParams {
  /** Stability after the meaning was shown once, days. */
  readonly firstStability: number;
  /** Share of the katakana words whose meaning is clear from their sound. */
  readonly clear: number;
  /** The chance to say `I don't know` instead of guessing. */
  readonly honest: number;
  /** The gain, the lapse and the familiarity of a choice. */
  readonly memory: ReferenceParams;
}

export const MEANING_REFERENCE: MeaningParams = {
  firstStability: 1.2,
  clear: 0.35,
  honest: 0.5,
  memory: REFERENCE,
};

/** The recall of a word clear from its sound: it does not fade. */
const CLEAR_P = 0.97;
/** The chance to say `I already know it` of a clear word, and of any other one, wrongly. */
const CLAIM = 0.9;
const OVERCLAIM = 0.02;
/** Reading four short meanings and choosing one; the thinking comes on top, as for a kana. */
const QUESTION_MS = 1_800;

export interface MeaningAnswer {
  readonly outcome:
    | { readonly kind: 'right' | 'unknown'; readonly ms: number }
    | { readonly kind: 'wrong'; readonly chosen: MeaningKey; readonly ms: number };
  /** The recall probability before the answer: the truth, never shown to the rules. */
  readonly p: number;
}

export interface MeaningLearner {
  recallProbability(key: MeaningKey, now: number): number;
  /** The meaning is shown. */
  study(key: MeaningKey, now: number): void;
  /** Whether the learner says `I already know it` before the meaning shows. */
  claims(key: MeaningKey): boolean;
  answer(key: MeaningKey, options: readonly MeaningKey[], now: number): MeaningAnswer;
}

interface Trace {
  stability: number;
  last: number;
}

export function createMeaningLearner(
  meanings: readonly Meaning[],
  rng: Rng,
  params: MeaningParams = MEANING_REFERENCE,
): MeaningLearner {
  const { memory } = params;
  const first = new Map(
    meanings.map(({ key }) => [key, params.firstStability / logNormal(rng, 0.25)]),
  );
  const clear = new Set<MeaningKey>();
  for (const { key, track } of meanings) {
    const draw = rng.next() < params.clear;
    if (draw && track === 'katakana' && key.startsWith('word:')) clear.add(key);
  }
  const traces = new Map<MeaningKey, Trace>();

  const firstOf = (key: MeaningKey): number => first.get(key) ?? params.firstStability;
  function probability(key: MeaningKey, now: number): number {
    const t = traces.get(key);
    const recalled = t === undefined ? 0 : Math.exp(-(now - t.last) / (t.stability * DAY_MS));
    return clear.has(key) ? Math.max(CLEAR_P, recalled) : recalled;
  }
  function study(key: MeaningKey, now: number): void {
    const stability = Math.max(traces.get(key)?.stability ?? 0, firstOf(key));
    traces.set(key, { stability, last: now });
  }
  function strengthen(key: MeaningKey, p: number, now: number): void {
    const stability = traces.get(key)?.stability ?? firstOf(key);
    // The difficulty is the one the first stability was divided by.
    const ease = firstOf(key) / params.firstStability;
    const gain =
      memory.recognitionShare * memory.recallGain * (1 - p) ** memory.gainExponent * ease;
    traces.set(key, { stability: stability * (1 + gain), last: now });
  }
  function lapse(key: MeaningKey, now: number): void {
    const kept = (traces.get(key)?.stability ?? 0) * memory.lapseKeep;
    traces.set(key, { stability: Math.max(kept, firstOf(key)), last: now });
  }

  return {
    recallProbability: probability,
    study,
    claims: (key) => rng.next() < (clear.has(key) ? CLAIM : OVERCLAIM),
    answer(key, options, now) {
      const p = probability(key, now);
      const time = (known: number): number =>
        (QUESTION_MS + 1800 * (1 - known)) * logNormal(rng, 0.2);
      if (rng.next() < p) {
        strengthen(key, p, now);
        return { outcome: { kind: 'right', ms: time(p) }, p };
      }
      if (traces.has(key) && rng.next() < memory.familiarity) {
        study(key, now);
        return { outcome: { kind: 'right', ms: time(0.5) }, p };
      }
      if (rng.next() < params.honest) {
        lapse(key, now);
        return { outcome: { kind: 'unknown', ms: time(0) }, p };
      }
      // A guess: a wrong meaning whose own word the learner recalls is ruled out.
      const left = options.filter(
        (option) => option === key || rng.next() >= probability(option, now),
      );
      const chosen = left[Math.floor(rng.next() * left.length)] ?? key;
      if (chosen === key) {
        study(key, now);
        return { outcome: { kind: 'right', ms: time(0) }, p };
      }
      lapse(key, now);
      return { outcome: { kind: 'wrong', chosen, ms: time(0) }, p };
    },
  };
}
