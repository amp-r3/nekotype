import { describe, expect, it } from 'vitest';
import { checkAgainstExport } from './tatoeba';

async function* exported(...lines: readonly string[]): AsyncGenerator<string> {
  await Promise.resolve();
  yield* lines;
}

const LINE = '12\tjpn\tここにいるよ。\tbunbuku\t2013-03-13 00:00:00\t\\N';
const OTHER = '120\tjpn\t本。\t\\N\t\\N\t\\N';
const SENTENCE = { id: 12, text: 'ここに いるよ。', author: 'bunbuku' };

describe('checkAgainstExport', () => {
  it('takes a sentence whose text but for the spaces and author are those of the export', async () => {
    await expect(checkAgainstExport([SENTENCE], exported(OTHER, LINE))).resolves.toBeUndefined();
  });

  it.each<[string, Partial<typeof SENTENCE>, RegExp]>([
    ['a changed text', { text: 'ここに いるね。' }, /12 ここに いるね。: the text.*ここにいるよ。/],
    ['a changed author', { author: 'CK' }, /12 .*: the author in Tatoeba is bunbuku/],
    ['a number it does not have', { id: 13 }, /13 .*: the export of Tatoeba does not have it/],
  ])('fails on %s', async (_, change, message) => {
    await expect(
      checkAgainstExport([{ ...SENTENCE, ...change }], exported(OTHER, LINE)),
    ).rejects.toThrow(message);
  });
});
