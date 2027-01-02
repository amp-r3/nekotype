import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { allKanaRows } from '@nekotype/engine';

/** The two voices of the sounds, each a folder of the source and of the app. */
export const VOICES = ['calm', 'male'] as const;

export const SOUND_SOURCE = new URL('../kana-sounds/mp3/', import.meta.url);
/** The folder of the app that holds the chunks and, a folder for each kind, the sounds. */
export const CONTENT = new URL('../../../apps/web/src/entities/prompt/content/', import.meta.url);
export const SOUND_TARGET = new URL('sounds/', CONTENT);

/** The files a voice holds: one per sound of the kana table, which several kana can share. */
export const SOUND_FILES: readonly string[] = [
  ...new Set(allKanaRows.flatMap((row) => row.entries.map((entry) => `${entry.sound}.mp3`))),
].sort();

/** The files of both voices, by `<voice>/<file>`. */
export type SoundFiles = ReadonlyMap<string, Buffer>;

/**
 * What both voices hold under `source`, and what is wrong there: one of `names` has no file in a
 * voice, or a folder holds a file that is not among them. `nobody` is what the message of such a
 * file says.
 */
export function collectSounds(
  source: URL,
  names: readonly string[],
  nobody: string,
): { files: SoundFiles; faults: readonly string[] } {
  const files = new Map<string, Buffer>();
  const faults: string[] = [];
  for (const voice of VOICES) {
    const found = new Set(readdirSync(new URL(`${voice}/`, source)));
    for (const file of names) {
      const path = `${voice}/${file}`;
      if (found.delete(file)) files.set(path, readFileSync(new URL(path, source)));
      else faults.push(`${path} is missing`);
    }
    for (const file of found) faults.push(`${voice}/${file} is named by no ${nobody}`);
  }
  return { files, faults };
}

/**
 * The files of the kana under `source`. Throws, naming every one, when a sound of the kana table has
 * no file in a voice or a folder holds a file that no kana names.
 */
export function readSounds(source: URL): SoundFiles {
  const { files, faults } = collectSounds(source, SOUND_FILES, 'kana');
  if (faults.length > 0) throw new Error(`kana sounds: ${faults.join(', ')}`);
  return files;
}

/** Makes `target` hold these files and no other. */
export function writeSounds(target: URL, files: SoundFiles): void {
  rmSync(target, { recursive: true, force: true });
  for (const voice of VOICES) mkdirSync(new URL(`${voice}/`, target), { recursive: true });
  for (const [path, bytes] of files) writeFileSync(new URL(path, target), bytes);
}
