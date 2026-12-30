import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { kanaOf, soundOf } from '@nekotype/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { SOUND_FILES, SOUND_SOURCE, SOUND_TARGET, VOICES, readSounds, writeSounds } from './sounds';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function emptyFolder(): URL {
  const dir = mkdtempSync(join(tmpdir(), 'nekotype-sounds-'));
  dirs.push(dir);
  return pathToFileURL(`${dir}/`);
}

/** A source with a made-up file for every sound of both voices. */
function madeUpSource(): URL {
  const source = emptyFolder();
  for (const voice of VOICES) {
    mkdirSync(new URL(`${voice}/`, source));
    for (const file of SOUND_FILES) {
      writeFileSync(new URL(`${voice}/${file}`, source), `${voice} ${file}`);
    }
  }
  return source;
}

/** Every file under a folder of voices, by `<voice>/<file>`. */
function filesOf(root: URL): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath.split('/').at(-1) ?? ''}/${entry.name}`)
    .sort();
}

const everyFile = VOICES.flatMap((voice) => SOUND_FILES.map((file) => `${voice}/${file}`)).sort();

describe('the kana sounds of the app', () => {
  it('has a sound with a file in both voices for every learnable kana', () => {
    const source = readSounds(SOUND_SOURCE);
    const missing = [...kanaOf('hiragana'), ...kanaOf('katakana')].filter(
      (kana) => !VOICES.every((voice) => source.has(`${voice}/${soundOf(kana)}.mp3`)),
    );
    expect(missing).toEqual([]);
    expect(SOUND_FILES).toHaveLength(122);
  });

  it('is committed as the source has it, byte for byte', () => {
    expect(filesOf(SOUND_TARGET)).toEqual(everyFile);
    for (const [path, bytes] of readSounds(SOUND_SOURCE)) {
      expect(readFileSync(new URL(path, SOUND_TARGET)).equals(bytes), path).toBe(true);
    }
  });

  it('stops on a missing file and names it', () => {
    const source = madeUpSource();
    rmSync(new URL('male/ka.mp3', source));
    expect(() => readSounds(source)).toThrow('kana sounds: male/ka.mp3 is missing');
  });

  it('stops on a file that no kana names and names it', () => {
    const source = madeUpSource();
    writeFileSync(new URL('calm/xtu.mp3', source), '');
    expect(() => readSounds(source)).toThrow('calm/xtu.mp3 is named by no kana');
  });

  it('writes what it read and leaves no other file', () => {
    const source = madeUpSource();
    const target = emptyFolder();
    mkdirSync(new URL('calm/', target));
    writeFileSync(new URL('calm/gone.mp3', target), '');
    writeSounds(target, readSounds(source));
    expect(filesOf(target)).toEqual(everyFile);
    expect(readFileSync(new URL('male/a.mp3', target), 'utf8')).toBe('male a.mp3');
  });
});
