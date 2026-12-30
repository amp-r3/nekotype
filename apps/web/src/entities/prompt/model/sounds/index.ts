import { soundOf } from '@nekotype/engine';
import type { LearnKanaKey, Voice } from '@nekotype/shared/types';
import { createPlayer } from '@/shared/lib/audio';
import type { Player } from '@/shared/lib/audio';

/** The sounds of the kana in one voice (learning-sound.md, "Loading and playing"). */
export type Sounds = {
  /** Asks for them, 4 at once and each file once; never rejects. */
  readonly load: (keys: readonly LearnKanaKey[]) => Promise<void>;
  readonly has: (key: LearnKanaKey) => boolean;
  readonly canPlay: (key: LearnKanaKey) => boolean;
  /**
   * With `late` it also asks for a file that is not in. Without it never: a key that ends an answer
   * calls it in its handler.
   */
  readonly play: (key: LearnKanaKey, late?: () => boolean) => void;
  readonly left: () => number;
  readonly stop: () => void;
};

/** The addresses of a voice, by dynamic import: by the path of a file, `<folder>/<sound>.mp3`. */
type VoiceImport = () => Promise<{ readonly files: Readonly<Record<string, string>> }>;

const AT_ONCE = 4;

function soundsOf(files: Readonly<Record<string, string>>, player: Player): Sounds {
  const urls = new Map(
    Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.mp3$/g, ''), url]),
  );
  const urlOf = (key: LearnKanaKey): string | undefined =>
    urls.get(soundOf(key.slice(key.indexOf(':') + 1)) ?? '');

  const load = async (keys: readonly LearnKanaKey[]): Promise<void> => {
    // The workers share one iterator, so each takes the next file that none has taken.
    const queue = new Set(keys.map(urlOf)).values();
    const work = async (): Promise<void> => {
      for (const url of queue) {
        // One that failed is skipped, and asked for again by the next call.
        if (url !== undefined) await player.load(url).catch(() => undefined);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
  };

  const holds = (test: (url: string) => boolean) => (key: LearnKanaKey) => {
    const url = urlOf(key);
    return url !== undefined && test(url);
  };

  return {
    load,
    has: holds(player.has),
    canPlay: holds(player.ready),
    play: (key, late) => {
      const url = urlOf(key);
      if (url === undefined) return;
      player.play(url, late);
      if (late !== undefined && !player.has(url)) void load([key]);
    },
    left: player.left,
    stop: player.stop,
  };
}

/** The sounds of each voice, read once, all on one player: one sound at a time, whatever the voice. */
export function createSoundLoader(
  imports: Readonly<Record<Voice, VoiceImport>>,
  player: Player,
): (voice: Voice) => Promise<Sounds> {
  const asked = new Map<Voice, Promise<Sounds>>();
  return (voice) => {
    const known = asked.get(voice);
    if (known !== undefined) return known;
    const request = imports[voice]().then(
      ({ files }) => soundsOf(files, player),
      (error: unknown) => {
        asked.delete(voice);
        throw error;
      },
    );
    asked.set(voice, request);
    return request;
  };
}

/** The sounds of a voice; it rejects when their addresses do not load, and the next call asks again. */
export const loadSounds = /* @__PURE__ */ createSoundLoader(
  { calm: () => import('./calm'), male: () => import('./male') },
  /* @__PURE__ */ createPlayer(),
);
