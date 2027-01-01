import { kanaOf } from '@nekotype/engine';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { keyOf } from './keys';

/** The kana of a track as keys, in track order, which is also the order of introduction. */
function trackKeys(track: Track): readonly LearnKanaKey[] {
  return kanaOf(track).map((kana) => keyOf(track, kana));
}

/** The kana of a track as keys, by track. */
const KEYS: Readonly<Record<Track, readonly LearnKanaKey[]>> = {
  hiragana: trackKeys('hiragana'),
  katakana: trackKeys('katakana'),
};

export function keysOfTrack(track: Track): readonly LearnKanaKey[] {
  return KEYS[track];
}
