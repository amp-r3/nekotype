import type { ReadonlySignal } from '@preact/signals';
import { effect, signal } from '@preact/signals';
import { isObject } from '@nekotype/shared/runtime';
import type { Track } from '@nekotype/shared/types';
import { locale } from '@/shared/i18n';

// The Russian meanings of the words outside the set, chunks of their own that only the Russian
// interface loads. They are not joined to the word items: the language can change while a screen
// holds its items, and a signal brings the meanings to it.

type ChunkImport = () => Promise<{ readonly default: unknown }>;

export type RussianMeanings = {
  /** The meanings that have arrived, by the text of the word. */
  readonly meanings: ReadonlySignal<ReadonlyMap<string, string>>;
  /**
   * Asks for the meanings of a track's words: now in the Russian interface, otherwise when the
   * language changes to it. Null when there is nothing to wait for. It never rejects: without them
   * the meanings stay English, marked so, and the next call tries again.
   */
  readonly want: (track: Track) => Promise<void> | null;
};

function readChunk(value: unknown): [string, string][] {
  if (!isObject(value) || !isObject(value['meanings'])) {
    throw new Error('A chunk of Russian meanings has another shape');
  }
  return Object.entries(value['meanings']).map(([text, meaning]) => {
    if (typeof meaning !== 'string') throw new Error('A Russian meaning is not a string');
    return [text, meaning];
  });
}

export function createRussianMeanings(
  imports: Readonly<Record<Track, ChunkImport>>,
): RussianMeanings {
  const meanings = signal<ReadonlyMap<string, string>>(new Map());
  const wanted = new Set<Track>();
  const requests = new Map<Track, Promise<void>>();
  const arrived = new Set<Track>();
  let watching = false;

  const load = (track: Track): Promise<void> => {
    const known = requests.get(track);
    if (known !== undefined) return known;
    const request = imports[track]()
      .then((module) => {
        meanings.value = new Map([...meanings.peek(), ...readChunk(module.default)]);
        arrived.add(track);
      })
      .catch(() => {
        requests.delete(track);
      });
    requests.set(track, request);
    return request;
  };

  return {
    meanings,
    want: (track) => {
      wanted.add(track);
      if (!watching) {
        watching = true;
        effect(() => {
          if (locale.value === 'ru') for (const each of wanted) void load(each);
        });
      }
      return locale.peek() !== 'ru' || arrived.has(track) ? null : load(track);
    },
  };
}

const russian = /* @__PURE__ */ createRussianMeanings({
  hiragana: () => import('../content/meanings-ru-hiragana.json'),
  katakana: () => import('../content/meanings-ru-katakana.json'),
});

/** The Russian meaning of a word outside the set, or null until its chunk is there. */
export function russianMeaning(text: string): string | null {
  return russian.meanings.value.get(text) ?? null;
}

/** `words` of a track, once its Russian meanings are there too when the interface shows them. */
export function withRussian<T>(track: Track, words: Promise<T>): Promise<T> {
  const meanings = russian.want(track);
  return meanings === null ? words : Promise.all([words, meanings]).then(([value]) => value);
}
