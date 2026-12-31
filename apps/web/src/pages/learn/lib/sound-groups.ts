import type { LearnView } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { trackOfKey } from '@/entities/learn';

/** The new kana whose sounds are asked for ahead: about those of one session. */
const SOUNDS_AHEAD = 5;

export type SoundGroups = {
  /** The kana the next session can ask for. */
  readonly next: readonly LearnKanaKey[];
  /** The other introduced ones. */
  readonly rest: readonly LearnKanaKey[];
};

/** Which sounds to fetch ahead, in their order (learning-sound.md, "Loading and playing"). */
export function soundGroups(view: LearnView, track: Track, now: number): SoundGroups {
  const next: LearnKanaKey[] = [];
  const ahead: LearnKanaKey[] = [];
  const rest: LearnKanaKey[] = [];
  // The view has the kana of a track in the order they are introduced.
  for (const [key, { state, dueFrom }] of view.kana) {
    if (state === 'locked') {
      if (trackOfKey(key) === track && ahead.length < SOUNDS_AHEAD) ahead.push(key);
    } else if (state === 'learning' || (dueFrom !== null && dueFrom <= now)) next.push(key);
    else rest.push(key);
  }
  return { next: [...next, ...ahead], rest };
}
