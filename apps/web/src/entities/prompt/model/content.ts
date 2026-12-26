import type { ReadingHint } from '@nekotype/engine';
import type { Track } from '@nekotype/shared/types';
import { isObject } from '@nekotype/shared/runtime';
import { withRussian } from './russian';
import { loadWordSet } from './word-set';
import type { LoadedSet, SetItem } from './word-set';

/** A word of the content pipeline as the session shows it (P9 plan, D20). */
export type WordItem = {
  /** `w:<script>:<reading>`: the `itemId` of a report. */
  readonly id: string;
  readonly text: string;
  /** The particles in `text`: は is read `wa`, へ is read `e`. Most words have none. */
  readonly readingHints?: readonly ReadingHint[];
  /** English, shown after the answer only. */
  readonly meaning: string;
  /** English, one gloss for a list; the meaning itself when the chunk writes none. */
  readonly short: string;
  /** Its item of the set of words (P13), whose meaning replaces these two; null outside the set. */
  readonly set: SetItem | null;
};

/** A chunk of the pipeline, by dynamic import: its JSON is the module's default export. */
type ChunkImport = () => Promise<{ readonly default: unknown }>;

function isReadingHint(value: unknown): value is ReadingHint {
  if (!isObject(value) || typeof value['tokenIndex'] !== 'number') return false;
  const { learner } = value;
  return Array.isArray(learner) && learner.every((romaji) => typeof romaji === 'string');
}

function readWord(value: unknown): WordItem | null {
  if (!isObject(value) || !isObject(value['meaning'])) return null;
  const { id, text } = value;
  const meaning = value['meaning']['en'];
  if (typeof id !== 'string' || typeof text !== 'string' || typeof meaning !== 'string') {
    return null;
  }
  const written = value['short'];
  const short = written === undefined ? meaning : isObject(written) ? written['en'] : null;
  if (typeof short !== 'string') return null;
  const word = { id, text, meaning, short, set: null };
  const { readingHints } = value;
  if (readingHints === undefined) return word;
  return Array.isArray(readingHints) && readingHints.every(isReadingHint)
    ? { ...word, readingHints }
    : null;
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
  /** The chunk alone, without the set: what `joinedPerTrack` joins. */
  readonly loadWordChunk: (track: Track) => Promise<readonly WordItem[]>;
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

/** The words of the set among `items`, each with its item of the set. */
function joined(items: readonly WordItem[], set: LoadedSet): readonly WordItem[] {
  return items.map((item) => ({ ...item, set: set.byText.get(item.text) ?? null }));
}

/**
 * What `join` makes of a track's chunk and the set, built once. Without the set, which failed to
 * load, the words keep the dictionary's meanings and nothing is kept, so the next call asks again.
 */
export function joinedPerTrack<T>(
  chunk: (track: Track) => Promise<readonly WordItem[]>,
  set: () => Promise<LoadedSet>,
  join: (track: Track, items: readonly WordItem[]) => T,
): (track: Track) => Promise<T> {
  const kept = new Map<Track, Promise<T>>();
  return (track) => {
    const known = kept.get(track);
    if (known !== undefined) return known;
    const forget = (): void => {
      kept.delete(track);
    };
    const request = Promise.all([
      chunk(track),
      set().catch(() => {
        forget();
        return null;
      }),
    ]).then(
      ([items, loaded]) => join(track, loaded === null ? items : joined(items, loaded)),
      (error: unknown) => {
        forget();
        throw error;
      },
    );
    kept.set(track, request);
    return request;
  };
}

/** The word chunks, each read once, their words of the set joined to it. */
export function createWordLoader(
  imports: Readonly<Record<Track, ChunkImport>>,
  set: () => Promise<LoadedSet> = loadWordSet,
): WordLoader {
  const chunk = cachedPerTrack((track) =>
    imports[track]().then((module) => readWordChunk(module.default)),
  );
  const loadWordItems = joinedPerTrack(chunk, set, (_, items) => items);
  return {
    loadWordItems,
    loadWordChunk: chunk,
    prefetchWords: async (track) => {
      await loadWordItems(track).catch(() => undefined);
    },
  };
}

const words = /* @__PURE__ */ createWordLoader({
  hiragana: () => import('../content/words-hiragana.json'),
  katakana: () => import('../content/words-katakana.json'),
});

/**
 * The word chunk of a track, by dynamic import, with its Russian meanings in the Russian interface;
 * it rejects when the chunk cannot be loaded.
 */
export function loadWordItems(track: Track): Promise<readonly WordItem[]> {
  return withRussian(track, words.loadWordItems(track));
}

/** Fetches the word chunk of a track ahead of time; a failure is ignored. */
export function prefetchWords(track: Track): Promise<void> {
  return withRussian(track, words.prefetchWords(track));
}

/** The word chunk of a track without the set, for the word index. */
export function loadWordChunk(track: Track): Promise<readonly WordItem[]> {
  return words.loadWordChunk(track);
}

/** `contentVersion` of the manifest, for a report. */
export async function loadContentVersion(): Promise<string> {
  const module = await import('../content/manifest.json');
  const version: unknown = module.default.contentVersion;
  if (typeof version !== 'string') throw new Error('The manifest has no content version');
  return version;
}
