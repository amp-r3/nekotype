import { describe, it, expect, afterAll, vi } from 'vitest';
import { engineTable } from '@nekotype/engine';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { mnemonicOf } from './mnemonic';
import { requestMnemonics } from './mnemonic-part';
import { keyOf } from './keys';
import { keysOfTrack } from './tracks';

const TRACKS: readonly Track[] = ['hiragana', 'katakana'];
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;

// The same kana in the other script.
const twin = new Map<string, string>();
for (const row of engineTable) {
  for (const entry of row.entries) {
    if (entry.hiragana === undefined) continue;
    twin.set(entry.hiragana, entry.katakana);
    twin.set(entry.katakana, entry.hiragana);
  }
}

/** Every learnable kana of a track, with the kana its text may hold (D8). */
function cases(track: Track): readonly { key: LearnKanaKey; allowed: ReadonlySet<string> }[] {
  const keys = keysOfTrack(track);
  return keys.map((key, at) => {
    const kana = key.slice(key.indexOf(':') + 1);
    const before = keys.slice(0, at).map((earlier) => earlier.slice(earlier.indexOf(':') + 1));
    // A shared hint names the characters of the kana itself: the small ゃ of きゃ.
    const allowed = new Set([...Array.from(kana), ...Array.from(twin.get(kana) ?? ''), ...before]);
    return { key, allowed };
  });
}

afterAll(async () => {
  await setLocale('en');
});

describe('mnemonicOf', () => {
  it('gives null while the part is not loaded', () => {
    expect(mnemonicOf(keyOf('hiragana', 'あ'))).toBeNull();
    expect(mnemonicOf(keyOf('hiragana', 'が'))).toBeNull();
    expect(mnemonicOf(keyOf('katakana', 'キャ'))).toBeNull();
  });

  it('has its part asked for without a wait, and gives the text once it is in', async () => {
    requestMnemonics();
    // The call returned at once.
    expect(mnemonicOf(keyOf('hiragana', 'あ'))).toBeNull();
    await vi.waitFor(() => {
      expect(mnemonicOf(keyOf('hiragana', 'あ'))).not.toBeNull();
    });
  });

  it('gives a basic kana its own text, by its romaji as learning shows it', async () => {
    await loadDictionaryPart('mnemonics');
    expect(mnemonicOf(keyOf('hiragana', 'し'))).toBe(
      'a fishhook on a line: shi, between "see" and "she"',
    );
    expect(mnemonicOf(keyOf('katakana', 'ン'))).toContain(': n,');
    expect(mnemonicOf(keyOf('hiragana', 'を'))).toContain(': wo,');
  });

  it('builds the hint of a kana with ゛ or ゜ from its base by decomposition', async () => {
    await loadDictionaryPart('mnemonics');
    expect(mnemonicOf(keyOf('hiragana', 'が'))).toBe('が is か with ゛: ka turns into ga');
    expect(mnemonicOf(keyOf('hiragana', 'ぽ'))).toBe('ぽ is ほ with ゜: ho turns into po');
    expect(mnemonicOf(keyOf('hiragana', 'ぢ'))).toBe('ぢ is ち with ゛: chi turns into di');
    expect(mnemonicOf(keyOf('katakana', 'ヴ'))).toBe('ヴ is ウ with ゛: u turns into vu');
  });

  it('builds the hint of a kana of two characters from them', async () => {
    await loadDictionaryPart('mnemonics');
    expect(mnemonicOf(keyOf('hiragana', 'きゃ'))).toBe(
      'きゃ is き with a small ゃ: they run together as kya',
    );
    expect(mnemonicOf(keyOf('katakana', 'ファ'))).toBe(
      'ファ is フ with a small ァ: they run together as fa',
    );
    expect(mnemonicOf(keyOf('katakana', 'ヴァ'))).toBe(
      'ヴァ is ヴ with a small ァ: they run together as va',
    );
  });

  it('gives null for a kana with no text', async () => {
    await loadDictionaryPart('mnemonics');
    expect(mnemonicOf(keyOf('hiragana', 'ゑ'))).toBeNull();
  });

  it.each(['en', 'ru'] as const)(
    'gives every learnable kana of both scripts a text of at most 80 characters, naming no kana met later: %s',
    async (language) => {
      await loadDictionaryPart('mnemonics');
      await setLocale(language);
      for (const track of TRACKS) {
        for (const { key, allowed } of cases(track)) {
          const text = mnemonicOf(key);
          expect(text, key).not.toBeNull();
          if (text === null) continue;
          expect(text.length, key).toBeLessThanOrEqual(80);
          expect(text, key).not.toMatch(/[{}]/);
          const strays = [...text.matchAll(KANA)]
            .map((match) => match[0])
            .filter((kana) => !allowed.has(kana));
          expect(strays, key).toEqual([]);
        }
      }
    },
  );
});
