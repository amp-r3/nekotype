import type { AudioProvider, LearnKanaKey, Voice } from '@nekotype/shared/types';
import { loadSounds } from '@/entities/prompt';
import type { Sounds } from '@/entities/prompt';

/** The provider of a placement test, which plays nothing (learning-sound.md). */
export const silentAudio: AudioProvider = {
  play: () => undefined,
  canPlay: () => false,
  left: () => 0,
  stop: () => undefined,
};

/**
 * The provider of a session in `voice`, whatever voice is chosen later. Until the chunk of the voice
 * is in nothing plays, and a `play` with `late` waits for it, or asks again for one that has failed.
 */
export function voiceAudio(voice: Voice, load = loadSounds): AudioProvider {
  let sounds: Sounds | null = null;
  let asking = false;
  let waiting: { readonly key: LearnKanaKey; readonly late: () => boolean } | null = null;

  const ask = (): void => {
    if (asking) return;
    asking = true;
    load(voice).then(
      (loaded) => {
        sounds = loaded;
        if (waiting?.late() === true) loaded.play(waiting.key, waiting.late);
        waiting = null;
      },
      () => {
        asking = false;
      },
    );
  };
  ask();

  return {
    play(key, late) {
      if (sounds !== null) {
        sounds.play(key, late);
        return;
      }
      waiting = late === undefined ? null : { key, late };
      if (waiting !== null) ask();
    },
    canPlay: (key) => sounds?.canPlay(key) ?? false,
    left: () => sounds?.left() ?? 0,
    stop() {
      waiting = null;
      sounds?.stop();
    },
  };
}
