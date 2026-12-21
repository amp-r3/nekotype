import type { LearnKanaKey, Track } from '@nekotype/shared/types';

// A key names its track and its kana, so these read no kana table (`tracks.ts` does).

export function keyOf(track: Track, kana: string): LearnKanaKey {
  return `${track}:${kana}`;
}

export function trackOfKey(key: LearnKanaKey): Track {
  return key.startsWith('hiragana:') ? 'hiragana' : 'katakana';
}
