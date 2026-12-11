import type { Track } from '@nekotype/shared/types';
import { isObject } from '@nekotype/shared/runtime';

/** A word of the content pipeline as the session shows it (P9 plan, D20). */
export type WordItem = {
  /** `w:<script>:<reading>`: the `itemId` of a report. */
  readonly id: string;
  readonly text: string;
  /** English, shown after the answer only. */
  readonly meaning: string;
  /** English, one gloss for a list; the meaning itself when the chunk writes none. */
  readonly short: string;
};

/** A chunk of the pipeline, by dynamic import: its JSON is the module's default export. */
type ChunkImport = () => Promise<{ readonly default: unknown }>;

function readWord(value: unknown): WordItem | null {
  if (!isObject(value) || !isObject(value['meaning'])) return null;
  const { id, text } = value;
  const meaning = value['meaning']['en'];
  if (typeof id !== 'string' || typeof text !== 'string' || typeof meaning !== 'string') {
    return null;
  }
  const written = value['short'];
  const short = written === undefined ? meaning : isObject(written) ? written['en'] : null;
  return typeof short === 'string' ? { id, text, meaning, short } : null;
}

/** The items of a word chunk; a chunk of another shape is an error of the build. */
export function readWordChunk(value: unknown): readonly WordItem[] {
  if (!Array.isArray(value)) throw new Error('A word chunk is not a list');
  return value.map((entry: unknown) => {
    const word = readWord(entry);
    if (word === null) throw new Error('A word chunk has an entry of another shape');
    return word;
  });
}

export type WordLoader = {
  readonly loadWordItems: (track: Track) => Promise<readonly WordItem[]>;
  readonly prefetchWords: (track: Track) => Promise<void>;
};

/** One request per track; a failure is not kept, so the next call tries again. */
export function cachedPerTrack<T>(
  load: (track: Track) => Promise<T>,
): (track: Track) => Promise<T> {
  const loaded = new Map<Track, Promise<T>>();
  return (track) => {
    const known = loaded.get(track);
    if (known !== undefined) return known;
    const request = load(track).catch((error: unknown) => {
      loaded.delete(track);
      throw error;
    });
    loaded.set(track, request);
    return request;
  };
}

/** The word chunks, each read once. */
export function createWordLoader(imports: Readonly<Record<Track, ChunkImport>>): WordLoader {
  const loadWordItems = cachedPerTrack((track) =>
    imports[track]().then((module) => readWordChunk(module.default)),
  );
  return {
    loadWordItems,
    prefetchWords: async (track) => {
      await loadWordItems(track).catch(() => undefined);
    },
  };
}

const words = /* @__PURE__ */ createWordLoader({
  hiragana: () => import('../content/words-hiragana.json'),
  katakana: () => import('../content/words-katakana.json'),
});

/** The word chunk of a track, by dynamic import; it rejects when the chunk cannot be loaded. */
export function loadWordItems(track: Track): Promise<readonly WordItem[]> {
  return words.loadWordItems(track);
}

/** Fetches the word chunk of a track ahead of time; a failure is ignored. */
export function prefetchWords(track: Track): Promise<void> {
  return words.prefetchWords(track);
}

/** `contentVersion` of the manifest, for a report. */
export async function loadContentVersion(): Promise<string> {
  const module = await import('../content/manifest.json');
  const version: unknown = module.default.contentVersion;
  if (typeof version !== 'string') throw new Error('The manifest has no content version');
  return version;
}
