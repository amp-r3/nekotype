import { readFileSync } from 'node:fs';
import { soundName } from '@nekotype/engine';
import { CONTENT, VOICES, collectSounds, type SoundFiles } from './sounds';
import { readTable } from './table';

// The sounds of the words of the set and of the sentences (P10 plan, D20): `word-sounds/` holds
// both, and the app has a folder for each.

/** The folder of `mp3/` and `sounds.tsv`. */
export const WORD_SOUND_SOURCE = new URL('../word-sounds/', import.meta.url);
export const WORD_SOUND_TARGET = new URL('word-sounds/', CONTENT);
export const SENTENCE_SOUND_TARGET = new URL('sentence-sounds/', CONTENT);

/** What has a sound beside the kana: the words of the set, by main spelling, and the sentences. */
export function readSpoken(): { words: string[]; sentences: number[] } {
  const column = (file: string, name: string): string[] =>
    readTable(file, readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), [name]).map(
      (cell) => cell(name),
    );
  return {
    words: column('kana-words.tsv', 'word'),
    sentences: column('kana-sentences.tsv', 'id').map(Number),
  };
}

export interface WordSounds {
  words: SoundFiles;
  sentences: SoundFiles;
}

/** The names of the words' files; throws when a word has none or two words have one. */
function namesOf(words: readonly string[]): ReadonlyMap<string, string> {
  const byName = new Map<string, string>();
  for (const word of words) {
    const name = soundName(word);
    if (name === null) throw new Error(`word sounds: ${word} has a character without a sound`);
    const other = byName.get(name);
    if (other !== undefined) {
      throw new Error(`word sounds: ${other} and ${word} have one name, ${name}`);
    }
    byName.set(name, word);
  }
  return byName;
}

/**
 * The files of these words, by main spelling, and sentences, by `id`. Throws, naming every one, when
 * a voice has no file for one of them, a folder holds another file, or `sounds.tsv` does not have
 * exactly one row, and an `accepted` one, for each file.
 */
export function readWordSounds(
  source: URL,
  words: readonly string[],
  sentences: readonly number[],
): WordSounds {
  /** What each file says: the column `item`. */
  const items = new Map([
    ...namesOf(words),
    ...sentences.map((id) => [`s${id}`, String(id)] as const),
  ]);
  const names = [...items.keys()].map((name) => `${name}.mp3`);
  const { files, faults: found } = collectSounds(
    new URL('mp3/', source),
    names,
    'word and no sentence',
  );
  const faults = [...found];

  const unread = new Set(VOICES.flatMap((voice) => names.map((name) => `${voice}/${name}`)));
  const table = readFileSync(new URL('sounds.tsv', source), 'utf8');
  for (const cell of readTable('sounds.tsv', table, ['voice', 'file', 'item', 'state'])) {
    const path = `${cell('voice')}/${cell('file')}.mp3`;
    if (!unread.delete(path)) faults.push(`sounds.tsv has a row too many, ${path}`);
    else if (items.get(cell('file')) !== cell('item')) {
      faults.push(`${path} is not the sound of ${cell('item')}`);
    } else if (cell('state') !== 'accepted') faults.push(`${path} is ${cell('state')}`);
  }
  for (const path of unread) faults.push(`sounds.tsv has no row of ${path}`);
  if (faults.length > 0) throw new Error(`word sounds: ${faults.join(', ')}`);

  const isSentence = (path: string): boolean => /\/s\d+\.mp3$/.test(path);
  const all = [...files];
  return {
    words: new Map(all.filter(([path]) => !isSentence(path))),
    sentences: new Map(all.filter(([path]) => isSentence(path))),
  };
}
