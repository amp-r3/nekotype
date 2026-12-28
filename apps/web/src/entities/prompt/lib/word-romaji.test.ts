import { describe, expect, it } from 'vitest';
import { createEngine, engineTable } from '@nekotype/engine';
import type { Strictness } from '@nekotype/engine';
import { loadWordItems } from '../model/content';
import { tokenRomaji, wordPrompt, wordReading, wordRomaji } from './word-romaji';

const { compile, isComplete, start, step } = createEngine(engineTable);

const compiled = (text: string, strictness: Strictness = 'learner') =>
  compile([{ key: text, text }], strictness);

describe('the romaji of a word', () => {
  it('joins the displayed romaji of its kana, with the doubling of っ and - for ー', () => {
    expect(wordRomaji(compiled('おいしい'))).toBe('oishii');
    expect(wordRomaji(compiled('もっと'))).toBe('motto');
    expect(wordRomaji(compiled('まっちゃ'))).toBe('matcha');
    expect(wordRomaji(compiled('コーヒー'))).toBe('ko-hi-');
    // Decision 96: one `n` at the end and before a consonant.
    expect(wordRomaji(compiled('しんぶん'))).toBe('shinbun');
  });

  it('shows ん as nn only where one n does not complete it', () => {
    expect(wordRomaji(compiled('ぼんやり'))).toBe('bonnyari');
    expect(wordRomaji(compiled('こんな'))).toBe('konna');
    expect(wordRomaji(compiled('こんな', 'ime'))).toBe('konnna');
    const matcher = compiled('ぼんやり');
    expect(tokenRomaji(matcher, 1)).toBe('nn');
    expect(tokenRomaji(matcher, 2)).toBe('ya');
  });

  // learning-sentences.md, "Particles": the reading is what is said; the keys and Esc are those of the mode.
  it('reads the particle は as it is said in both modes, and types it as the mode does', async () => {
    const words = new Map((await loadWordItems('hiragana')).map((word) => [word.text, word]));
    const reading = (text: string, strictness: Strictness = 'learner'): string => {
      const word = words.get(text);
      if (word === undefined) throw new Error(`${text} is not shipped`);
      return wordReading(word, strictness);
    };
    expect(reading('こんにちは')).toBe('konnichiwa');
    expect(reading('こんばんは')).toBe('konbanwa');
    expect(reading('ってことは')).toBe('ttekotowa');
    expect(reading('なくてはならない')).toBe('nakutewanaranai');
    expect(reading('こんにちは', 'ime')).toBe('konnnichiwa');
    expect(reading('こんばんは', 'ime')).toBe('konbanwa');
    expect(reading('ってことは', 'ime')).toBe('ttekotowa');
    expect(reading('なくてはならない', 'ime')).toBe('nakutewanaranai');
    const takes = (text: string, strictness: Strictness, typed: string): boolean => {
      const word = words.get(text);
      if (word === undefined) throw new Error(`${text} is not shipped`);
      const matcher = compile([wordPrompt(word)], strictness);
      let state: ReturnType<typeof start> | null = start(matcher);
      for (const char of typed) state = state === null ? null : step(matcher, state, char);
      return state !== null && isComplete(matcher, state);
    };
    for (const [text, at, relaxed, strict] of [
      ['こんにちは', 4, ['konnichiwa', 'konnichiha'], 'konnnichiha'],
      ['こんばんは', 4, ['konbanwa', 'konbanha'], 'konbanha'],
      ['ってことは', 3, ['ttekotowa', 'ttekotoha'], 'ttekotoha'],
      ['なくてはならない', 3, ['nakutewanaranai', 'nakutehanaranai'], 'nakutehanaranai'],
    ] as const) {
      const word = words.get(text);
      if (word === undefined) throw new Error(`${text} is not shipped`);
      for (const typed of relaxed) expect(takes(text, 'learner', typed), typed).toBe(true);
      expect(takes(text, 'ime', strict), strict).toBe(true);
      expect(takes(text, 'ime', reading(text, 'ime')), `${text} as said`).toBe(false);
      expect(tokenRomaji(compile([wordPrompt(word)], 'learner'), at)).toBe('wa');
      expect(tokenRomaji(compile([wordPrompt(word)], 'ime'), at)).toBe('ha');
    }
    // No particle.
    expect(reading('おはよう')).toBe('ohayou');
    expect(reading('やはり')).toBe('yahari');
  });

  it('can be typed as Esc shows it: every shipped word, in both modes', async () => {
    const rejected: string[] = [];
    for (const track of ['hiragana', 'katakana'] as const) {
      for (const word of await loadWordItems(track)) {
        const { text } = word;
        for (const strictness of ['learner', 'ime'] as const) {
          const matcher = compile([wordPrompt(word)], strictness);
          let state = start(matcher);
          for (const char of wordRomaji(matcher)) {
            const next = step(matcher, state, char);
            if (next === null) rejected.push(`${text} ${strictness}`);
            else state = next;
          }
          if (!isComplete(matcher, state)) rejected.push(`${text} ${strictness}`);
        }
      }
    }
    expect(rejected).toEqual([]);
  });

  it('reads a word on its own as a word task shows it, in both modes', () => {
    for (const text of ['おいしい', 'まっちゃ', 'こんな', 'ぼんやり', 'コーヒー', 'しんぶん']) {
      for (const strictness of ['learner', 'ime'] as const) {
        expect(wordReading({ text }, strictness)).toBe(wordRomaji(compiled(text, strictness)));
      }
    }
    expect(wordReading({ text: 'こんな' }, 'learner')).toBe('konna');
    expect(wordReading({ text: 'こんな' }, 'ime')).toBe('konnna');
  });
});
