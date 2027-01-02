import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { soundName } from '@nekotype/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { VOICES } from './sounds';
import { readSpoken, readWordSounds } from './word-sounds';

const WORDS = ['ちょっと', 'ビール'];
const SENTENCES = [432825];
const ITEMS = [
  ['choqto', 'ちょっと'],
  ['bi-ru', 'ビール'],
  ['s432825', '432825'],
] as const;
const HEAD = 'voice\tfile\titem\tstate';
const ROWS = VOICES.flatMap((voice) =>
  ITEMS.map(([file, item]) => `${voice}\t${file}\t${item}\taccepted`),
);

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A source with a made-up file for each item in both voices, and these rows. */
function madeUpSource(rows: readonly string[] = ROWS): URL {
  const dir = mkdtempSync(join(tmpdir(), 'nekotype-word-sounds-'));
  dirs.push(dir);
  const source = pathToFileURL(`${dir}/`);
  for (const voice of VOICES) {
    mkdirSync(new URL(`mp3/${voice}/`, source), { recursive: true });
    for (const [file] of ITEMS) {
      writeFileSync(new URL(`mp3/${voice}/${file}.mp3`, source), `${voice} ${file}`);
    }
  }
  writeFileSync(new URL('sounds.tsv', source), `${[HEAD, ...rows].join('\n')}\n`);
  return source;
}

const read = (source: URL, words = WORDS) => readWordSounds(source, words, SENTENCES);

describe('the sounds of the words and the sentences', () => {
  it('has a name of its own for every word of the set', () => {
    const { words, sentences } = readSpoken();
    expect(words.filter((word) => soundName(word) === null)).toEqual([]);
    expect(new Set(words.map(soundName)).size).toBe(words.length);
    expect(sentences.filter((id) => !Number.isSafeInteger(id))).toEqual([]);
  });

  it('gives the words and the sentences apart, in both voices', () => {
    const { words, sentences } = read(madeUpSource());
    expect([...words.keys()].sort()).toEqual([
      'calm/bi-ru.mp3',
      'calm/choqto.mp3',
      'male/bi-ru.mp3',
      'male/choqto.mp3',
    ]);
    expect([...sentences.keys()].sort()).toEqual(['calm/s432825.mp3', 'male/s432825.mp3']);
    expect(words.get('male/bi-ru.mp3')?.toString()).toBe('male bi-ru');
  });

  it('stops on a missing and on an extra file and names them', () => {
    const source = madeUpSource();
    rmSync(new URL('mp3/male/choqto.mp3', source));
    writeFileSync(new URL('mp3/calm/biru.mp3', source), '');
    expect(() => read(source)).toThrow(
      'word sounds: calm/biru.mp3 is named by no word and no sentence, male/choqto.mp3 is missing',
    );
  });

  it('stops on two words of one name and on a word that has none', () => {
    expect(soundName('まま')).toBe('mama');
    expect(() => read(madeUpSource(), [...WORDS, 'まま', 'ママ'])).toThrow(
      'word sounds: まま and ママ have one name, mama',
    );
    expect(() => read(madeUpSource(), [...WORDS, '犬'])).toThrow('犬 has a character without');
  });

  it('stops on a row that is not accepted, is missing, is extra or names another word', () => {
    const [first = '', second = '', ...rest] = ROWS;
    const waiting = madeUpSource([first.replace('accepted', 'waiting'), second, ...rest]);
    expect(() => read(waiting)).toThrow('word sounds: calm/choqto.mp3 is waiting');
    expect(() => read(madeUpSource([second, ...rest]))).toThrow(
      'word sounds: sounds.tsv has no row of calm/choqto.mp3',
    );
    expect(() => read(madeUpSource([...ROWS, first]))).toThrow(
      'word sounds: sounds.tsv has a row too many, calm/choqto.mp3',
    );
    const other = madeUpSource([first.replace('ちょっと', 'ちょと'), second, ...rest]);
    expect(() => read(other)).toThrow('word sounds: calm/choqto.mp3 is not the sound of ちょと');
  });
});
