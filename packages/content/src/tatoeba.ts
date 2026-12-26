import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { SentenceRow } from './sentences';

/** The lines of a `.bz2` file, by the system's bzip2: no dependency, and CI never runs the build. */
export async function* bzip2Lines(path: string): AsyncGenerator<string> {
  const child = spawn('bzip2', ['-dc', path], { stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = new Promise<number | null>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });
  // Awaited below; until then a failure to start must not end the process on its own.
  closed.catch(() => undefined);
  try {
    yield* createInterface({ input: child.stdout, crlfDelay: Infinity });
    const code = await closed;
    if (code !== 0) throw new Error(`bzip2 -dc ${path} exited with ${code}`);
  } finally {
    child.kill();
  }
}

/**
 * Compares the sentences with the lines of Tatoeba's "Detailed Sentences" (id, language, text,
 * author, …): the text but for our spaces, and the author, whom the licence asks to credit.
 */
export async function checkAgainstExport(
  sentences: readonly Pick<SentenceRow, 'id' | 'text' | 'author'>[],
  lines: AsyncIterable<string>,
): Promise<void> {
  const open = new Map(sentences.map((sentence) => [String(sentence.id), sentence]));
  for await (const line of lines) {
    const [id = '', , text = '', author = ''] = line.split('\t');
    const sentence = open.get(id);
    if (sentence === undefined) continue;
    if (sentence.text.replaceAll(' ', '') !== text) {
      throw new Error(`${id} ${sentence.text}: the text in Tatoeba is ${text}`);
    }
    if (sentence.author !== author) {
      throw new Error(`${id} ${sentence.text}: the author in Tatoeba is ${author}`);
    }
    open.delete(id);
  }
  const [missing] = open.values();
  if (missing !== undefined) {
    throw new Error(`${missing.id} ${missing.text}: the export of Tatoeba does not have it`);
  }
}
