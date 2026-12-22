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
  readonly outcome: 'right' | 'wrong' | 'unknown';
  /** The meaning chosen by a wrong answer. */
  readonly chosen: number | undefined;
  /** The recall probability before the answer: the truth, never shown to the rules. */
  readonly p: number;
  readonly ms: number;
}

export interface MeaningLearner {
  recallProbability(index: number, now: number): number;
  /** The meaning is shown. */
  study(index: number, now: number): void;
  /** Whether the learner says `I already know it` before the meaning shows. */
  claims(index: number): boolean;
  answer(index: number, options: readonly number[], now: number): MeaningAnswer;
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
  const first = meanings.map(() => params.firstStability / logNormal(rng, 0.25));
  const clear = meanings.map(
    (m) => rng.next() < params.clear && m.word !== null && m.track === 'katakana',
  );
  const traces = new Map<number, Trace>();

  const firstOf = (index: number): number => first[index] ?? params.firstStability;
  function probability(index: number, now: number): number {
    const t = traces.get(index);
    const recalled = t === undefined ? 0 : Math.exp(-(now - t.last) / (t.stability * DAY_MS));
    return clear[index] === true ? Math.max(CLEAR_P, recalled) : recalled;
  }
  function study(index: number, now: number): void {
    const stability = Math.max(traces.get(index)?.stability ?? 0, firstOf(index));
    traces.set(index, { stability, last: now });
  }
  function strengthen(index: number, p: number, now: number): void {
    const stability = traces.get(index)?.stability ?? firstOf(index);
    // The difficulty is the one the first stability was divided by.
    const ease = firstOf(index) / params.firstStability;
    const gain =
      memory.recognitionShare * memory.recallGain * (1 - p) ** memory.gainExponent * ease;
    traces.set(index, { stability: stability * (1 + gain), last: now });
  }
  function lapse(index: number, now: number): void {
    const kept = (traces.get(index)?.stability ?? 0) * memory.lapseKeep;
    traces.set(index, { stability: Math.max(kept, firstOf(index)), last: now });
  }

  return {
    recallProbability: probability,
    study,
    claims: (index) => rng.next() < (clear[index] === true ? CLAIM : OVERCLAIM),
    answer(index, options, now) {
      const p = probability(index, now);
      const time = (known: number): number =>
        (QUESTION_MS + 1800 * (1 - known)) * logNormal(rng, 0.2);
      if (rng.next() < p) {
        strengthen(index, p, now);
        return { outcome: 'right', chosen: undefined, p, ms: time(p) };
      }
      if (traces.has(index) && rng.next() < memory.familiarity) {
        study(index, now);
        return { outcome: 'right', chosen: undefined, p, ms: time(0.5) };
      }
      if (rng.next() < params.honest) {
        lapse(index, now);
        return { outcome: 'unknown', chosen: undefined, p, ms: time(0) };
      }
      // A guess: a wrong meaning whose own word the learner recalls is ruled out.
      const left = options.filter(
        (option) => option === index || rng.next() >= probability(option, now),
      );
      const chosen = left[Math.floor(rng.next() * left.length)] ?? index;
      if (chosen === index) {
        study(index, now);
        return { outcome: 'right', chosen: undefined, p, ms: time(0) };
      }
      lapse(index, now);
      return { outcome: 'wrong', chosen, p, ms: time(0) };
    },
  };
}
