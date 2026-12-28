import { allKanaRows, createEngine, engineTable } from '@nekotype/engine';
import { LEARN_GAPS } from '@nekotype/model/testing';
import type { EventDraft } from '@nekotype/shared/types';
import words from '../../src/entities/prompt/content/words-hiragana.json' with { type: 'json' };
import { wordPrompt, wordRomaji } from '../../src/entities/prompt/lib/word-romaji';

// The romaji the page asks for or accepts, worked out from what the page shows (ADR 045): the kana
// on screen, through the kana table.
export const romajiOf = new Map<string, string>();
for (const row of allKanaRows) {
  for (const entry of row.entries) {
    const romaji = entry.ime[0];
    if (romaji === undefined) continue;
    if (entry.hiragana !== undefined) romajiOf.set(entry.hiragana, romaji);
    romajiOf.set(entry.katakana, romaji);
  }
}

const engine = createEngine(engineTable);

// The shipped words with a particle: こんにちは is shown and typed `konnichiwa`.
const withParticle = new Map(
  words.flatMap(({ text, readingHints }) =>
    readingHints === undefined ? [] : [[text, { text, readingHints }] as const],
  ),
);

/** The romaji of a word as the session shows it, which can always be typed. */
export function romajiOfWord(text: string): string {
  return wordRomaji(engine.compile([wordPrompt(withParticle.get(text) ?? { text })], 'learner'));
}

/**
 * The events of kana introduced `ago` ms before now and learned since: an introduction and five
 * fast, correct recalls for each, each after its learning step (`LEARN_GAPS`, ADR 131), so the fold
 * graduates a kana at the fifth, some 15.5 minutes later. The kana learn side by side, 100 ms
 * apart, so the times never decrease. `ago` must be over 16 minutes.
 */
export function learnedLog(
  kana: readonly string[],
  ago: number,
  now: number = Date.now(),
): EventDraft[] {
  const events: EventDraft[] = [];
  const start = now - ago;
  const keys = kana.map((k) => `${/^[ァ-ヺ]/.test(k) ? 'katakana' : 'hiragana'}:${k}` as const);
  keys.forEach((key, j) => events.push({ t: 'intro', at: start + j * 100, k: key }));
  let step = start;
  for (const gap of LEARN_GAPS) {
    step += gap;
    keys.forEach((key, j) =>
      events.push({
        t: 'answer',
        at: step + j * 100,
        task: 'recall',
        k: key,
        ok: true,
        ms: 900,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
        w: null,
      }),
    );
  }
  return events;
}
