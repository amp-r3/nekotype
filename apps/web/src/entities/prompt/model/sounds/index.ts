import { soundName, soundOf } from '@nekotype/engine';
import type { SoundKey, Voice } from '@nekotype/shared/types';
import { createPlayer } from '@/shared/lib/audio';
import type { Player } from '@/shared/lib/audio';

/** The sounds of one voice (learning-sound.md, "Loading and playing"). */
export type Sounds = {
  /** Asks for them, 4 at once and each file once; never rejects. */
  readonly load: (keys: readonly SoundKey[]) => Promise<void>;
  readonly has: (key: SoundKey) => boolean;
  readonly canPlay: (key: SoundKey) => boolean;
  /**
   * With `late` it also asks for a file that is not in. Without it never: a key that ends an answer
   * calls it in its handler.
   */
  readonly play: (key: SoundKey, late?: () => boolean) => void;
  readonly left: () => number;
  readonly stop: () => void;
};

/** Addresses by dynamic import: by the path of a file, `<folder>/<name>.mp3`. */
type AddressImport = () => Promise<{ readonly files: Readonly<Record<string, string>> }>;
type Kind = 'kana' | 'words' | 'sentences';
type VoiceImports = Readonly<Record<Kind, AddressImport>>;
/** The address of a file by its name. */
type Addresses = ReadonlyMap<string, string>;

const AT_ONCE = 4;

/**
 * The file of a key. A `WordKey` is a word of the set: まま has the name of ママ and no sound, so
 * the key comes from the set (`LoadedSet.byText`), never from the name.
 */
function fileOf(key: SoundKey): { readonly kind: Kind; readonly name: string } {
  const at = key.indexOf(':');
  const text = key.slice(at + 1);
  switch (key.slice(0, at)) {
    case 'word':
      return { kind: 'words', name: soundName(text) ?? '' };
    case 's':
      return { kind: 'sentences', name: `s${text}` };
    default:
      return { kind: 'kana', name: soundOf(text) ?? '' };
  }
}

const readAddresses = async (load: AddressImport): Promise<Addresses> =>
  new Map(
    Object.entries((await load()).files).map(([path, url]) => [
      path.replace(/^.*\/|\.mp3$/g, ''),
      url,
    ]),
  );

/** `turn` is that of every voice: the count of what was played or stopped on the one player. */
function soundsOf(
  kana: Addresses,
  imports: VoiceImports,
  player: Player,
  turn: { count: number },
): Sounds {
  const known = new Map<Kind, Addresses>([['kana', kana]]);
  const asked = new Map<Kind, Promise<void>>();

  /** Brings the addresses of a kind, with its first key; after a failure the next call asks again. */
  const bring = (kind: Kind): Promise<void> => {
    const request =
      asked.get(kind) ??
      readAddresses(imports[kind]).then(
        (addresses) => {
          known.set(kind, addresses);
        },
        () => {
          asked.delete(kind);
        },
      );
    asked.set(kind, request);
    return request;
  };

  const urlOf = (key: SoundKey): string | undefined => {
    const { kind, name } = fileOf(key);
    return known.get(kind)?.get(name);
  };

  const load = async (keys: readonly SoundKey[]): Promise<void> => {
    const missing = new Set(keys.map((key) => fileOf(key).kind).filter((kind) => !known.has(kind)));
    if (missing.size > 0) await Promise.all([...missing].map(bring));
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

  const holds = (test: (url: string) => boolean) => (key: SoundKey) => {
    const url = urlOf(key);
    return url !== undefined && test(url);
  };

  const play: Sounds['play'] = (key, late) => {
    const { kind } = fileOf(key);
    const url = urlOf(key);
    if (url !== undefined) {
      turn.count += 1;
      player.play(url, late);
      if (late !== undefined && !player.has(url)) void load([key]);
    } else if (!known.has(kind)) {
      // As the player does with a file that is not in: the sound before stops, and this one is
      // skipped or waits, until the next `play` or `stop` of either voice.
      turn.count += 1;
      const mine = turn.count;
      player.stop();
      if (late === undefined) return;
      void bring(kind).then(() => {
        if (known.has(kind) && turn.count === mine && late()) play(key, late);
      });
    }
  };

  return {
    load,
    has: holds(player.has),
    canPlay: holds(player.ready),
    play,
    left: player.left,
    stop: () => {
      turn.count += 1;
      player.stop();
    },
  };
}

/** The sounds of each voice, read once, all on one player: one sound at a time, whatever the voice. */
export function createSoundLoader(
  imports: Readonly<Record<Voice, VoiceImports>>,
  player: Player,
): (voice: Voice) => Promise<Sounds> {
  const asked = new Map<Voice, Promise<Sounds>>();
  const turn = { count: 0 };
  return (voice) => {
    const known = asked.get(voice);
    if (known !== undefined) return known;
    const request = readAddresses(imports[voice].kana).then(
      (kana) => soundsOf(kana, imports[voice], player, turn),
      (error: unknown) => {
        asked.delete(voice);
        throw error;
      },
    );
    asked.set(voice, request);
    return request;
  };
}

/** The sounds of a voice; it rejects when the addresses of its kana do not load, and the next call asks again. */
export const loadSounds = /* @__PURE__ */ createSoundLoader(
  {
    calm: {
      kana: () => import('./calm'),
      words: () => import('./calm-words'),
      sentences: () => import('./calm-sentences'),
    },
    male: {
      kana: () => import('./male'),
      words: () => import('./male-words'),
      sentences: () => import('./male-sentences'),
    },
  },
  /* @__PURE__ */ createPlayer(),
);
