import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { parseJmdict } from './jmdict/parse';
import { archiveReader, buildStrokes } from './kanjivg/build';
import {
  STROKE_FILES,
  WORD_FILES,
  buildManifest,
  checkChunkSizes,
  checkCompileFailures,
  chunkSizes,
  serialize,
  serializeStrokeChunks,
  serializeWordChunks,
  sha256,
  strokeCounts,
  wordCounts,
} from './output';
import { hintParticles, parseWordParticles } from './particles';
import { RUSSIAN_FILES, buildRussian, readRussianTable, russianCounts } from './russian-meanings';
import { SENTENCES_FILE, buildSentences, readSentenceTable, type SentenceRow } from './sentences';
import { CONTENT, SOUND_SOURCE, SOUND_TARGET, readSounds, writeSounds } from './sounds';
import { loadSources, type Sources } from './sources';
import { bzip2Lines, checkAgainstExport } from './tatoeba';
import {
  auditMeanings,
  auditWords,
  buildWords,
  checkShortMeanings,
  parseExclusions,
  parseMeaningOverrides,
  russianCoverage,
  selectKanaWords,
} from './words';
import { SET_FILE, buildWordSet, readSetTables, setCounts } from './word-set';
import {
  SENTENCE_SOUND_TARGET,
  WORD_SOUND_SOURCE,
  WORD_SOUND_TARGET,
  readSpoken,
  readWordSounds,
} from './word-sounds';

// The full build: pinned sources (verified by `fetch`) -> words and strokes -> chunks, manifest and
// reports, and the chunks of the hand-written tables: the set of words, the sentences and the
// Russian meanings of the other words. Run by hand, never in CI (it needs .cache/). `--strokes`
// builds the stroke chunks alone, `--set` the chunks of the tables alone (without .cache/); both
// keep the other committed chunks. The full build alone compares the sentences with Tatoeba. Every
// mode copies the sounds of the kana, the words and the sentences into the app, and `--sounds` does
// nothing else; the manifest and its `contentVersion` leave them out.
const CACHE = new URL('../.cache/', import.meta.url);
const PACKAGE = new URL('../', import.meta.url);

function checkDeterministic(
  chunks: ReadonlyMap<string, string>,
  again: ReadonlyMap<string, string>,
): void {
  for (const [name, text] of chunks) {
    if (sha256(text) !== sha256(again.get(name) ?? '')) {
      throw new Error(`${name} is not deterministic`);
    }
  }
}

function sourceFile(sources: Sources, id: string): string {
  const source = sources.sources.find((s) => s.id === id);
  if (source === undefined) throw new Error(`sources.json has no ${id}`);
  return new URL(source.file, CACHE).pathname;
}

interface WordContent {
  chunks: ReadonlyMap<string, string>;
  counts: Record<string, number>;
  /** Writes the reports of the step; called after every chunk passed its checks. */
  writeReports: (contentVersion: string, sizes: Record<string, unknown>) => Promise<void>;
}

/** Committed chunks and their counts in the manifest, for `--strokes` and `--set`. */
function committed(
  files: readonly string[],
  keys: readonly string[],
): { chunks: Map<string, string>; counts: Record<string, number> } {
  const chunks = new Map(files.map((name) => [name, readFileSync(new URL(name, CONTENT), 'utf8')]));
  const manifest: unknown = JSON.parse(readFileSync(new URL('manifest.json', CONTENT), 'utf8'));
  const all: unknown =
    typeof manifest === 'object' && manifest !== null && 'counts' in manifest
      ? manifest.counts
      : null;
  const counts: Record<string, number> = {};
  for (const key of keys) {
    const value: unknown =
      typeof all === 'object' && all !== null ? Reflect.get(all, key) : undefined;
    if (typeof value !== 'number') throw new Error(`manifest.json has no count of ${key}`);
    counts[key] = value;
  }
  return { chunks, counts };
}

const countKeys = (files: readonly string[]): string[] =>
  files.map((name) => name.replace(/\.json$/, ''));

function committedWords(): WordContent {
  // The report keeps the word step's figures; the version and the sizes follow the build.
  const writeReports = async (
    contentVersion: string,
    sizes: Record<string, unknown>,
  ): Promise<void> => {
    const path = new URL('build-report.json', PACKAGE);
    const report: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (typeof report !== 'object' || report === null) throw new Error('build-report.json');
    await writeFile(path, serialize({ ...report, contentVersion, sizes }));
  };
  return { ...committed(WORD_FILES, countKeys(WORD_FILES)), writeReports };
}

/** The word step; needs .cache/. */
async function buildWordContent(sources: Sources): Promise<WordContent> {
  const exclusions = parseExclusions(
    readFileSync(new URL('word-exclusions.json', PACKAGE), 'utf8'),
  );
  const overrides = parseMeaningOverrides(
    readFileSync(new URL('word-meanings.json', PACKAGE), 'utf8'),
  );
  const particles = parseWordParticles(
    readFileSync(new URL('word-particles.json', PACKAGE), 'utf8'),
  );
  const entries = await parseJmdict(sourceFile(sources, 'jmdict'), null);
  const selection = selectKanaWords(entries.values());
  const words = buildWords(selection, entries, exclusions, overrides);
  checkShortMeanings(words.items);
  hintParticles(words.items.hiragana, particles);
  const coverage = russianCoverage(words.russian);

  checkCompileFailures(words.report.compileFailed.length, words.report.selected);

  const chunks = serializeWordChunks(words.items);
  // Determinism: a second serialisation of the same data must hash to the same bytes.
  checkDeterministic(chunks, serializeWordChunks(words.items));
  const counts = wordCounts(words.items);
  return {
    chunks,
    counts,
    writeReports: async (contentVersion, sizes) => {
      await writeFile(
        new URL('build-report.json', PACKAGE),
        serialize({ contentVersion, counts, sizes, words: words.report }),
      );
      await writeFile(new URL('ru-coverage.json', PACKAGE), serialize(coverage));
      await writeFile(new URL('audit-words.md', PACKAGE), auditWords(words, exclusions));
      await writeFile(new URL('audit-meanings.md', PACKAGE), auditMeanings(words, overrides));
      console.log(`words selected:   ${JSON.stringify(words.report.readings)}`);
      console.log(`words excluded:   ${JSON.stringify(words.report.excluded)}`);
      console.log(`compile failures: ${words.report.compileFailed.length}`);
      console.log(
        `Russian coverage: ${coverage.withRussian}/${coverage.total} (${coverage.percent}%)`,
      );
    },
  };
}

/** The stroke step; needs .cache/. */
function buildStrokeContent(sources: Sources) {
  const strokes = buildStrokes(archiveReader(sourceFile(sources, 'kanjivg')));
  const chunks = serializeStrokeChunks(strokes.chunks);
  checkDeterministic(chunks, serializeStrokeChunks(strokes.chunks));
  return { chunks, counts: strokeCounts(strokes.chunks), audit: strokes.audit };
}

interface SetContent {
  chunks: ReadonlyMap<string, string>;
  counts: Record<string, number>;
  /** Null when the committed chunk is kept. */
  sentences: readonly SentenceRow[] | null;
}

/** The step of the hand-written tables, checked against the word chunks. */
function buildSetContent(words: ReadonlyMap<string, string>): SetContent {
  const set = buildWordSet(readSetTables(words));
  const russian = buildRussian(readRussianTable(), words, set);
  const sentences = buildSentences(readSentenceTable(), set, words);
  return {
    chunks: new Map([
      [SET_FILE, serialize(set)],
      [SENTENCES_FILE, serialize(sentences)],
      ...RUSSIAN_FILES.map((file) => [file, serialize(russian[file])] as const),
    ]),
    counts: {
      ...setCounts(set),
      'kana-sentences': sentences.length,
      ...russianCounts(russian),
    },
    sentences,
  };
}

async function main(): Promise<void> {
  const setOnly = process.argv.includes('--set');
  const strokesOnly = process.argv.includes('--strokes');
  const soundsOnly = process.argv.includes('--sounds');
  if ([setOnly, strokesOnly, soundsOnly].filter(Boolean).length > 1) {
    throw new Error('give one of --set, --strokes and --sounds');
  }

  // Read before the other steps: a missing or an extra file stops the build before it writes.
  const sounds = readSounds(SOUND_SOURCE);
  const spoken = readSpoken();
  const said = readWordSounds(WORD_SOUND_SOURCE, spoken.words, spoken.sentences);
  const copySounds = (): void => {
    writeSounds(SOUND_TARGET, sounds);
    writeSounds(WORD_SOUND_TARGET, said.words);
    writeSounds(SENTENCE_SOUND_TARGET, said.sentences);
    console.log(
      `sounds:           ${sounds.size} of kana, ${said.words.size} of words, ${said.sentences.size} of sentences`,
    );
  };
  if (soundsOnly) {
    copySounds();
    return;
  }

  const strokes = setOnly
    ? { ...committed(STROKE_FILES, countKeys(STROKE_FILES)), audit: null }
    : buildStrokeContent(loadSources());
  const words = setOnly || strokesOnly ? committedWords() : await buildWordContent(loadSources());
  const set: SetContent = strokesOnly
    ? {
        ...committed(
          [SET_FILE, SENTENCES_FILE, ...RUSSIAN_FILES],
          ['kana-words', 'spare-meanings', ...countKeys([SENTENCES_FILE, ...RUSSIAN_FILES])],
        ),
        sentences: null,
      }
    : buildSetContent(words.chunks);
  if (!setOnly && set.sentences !== null) {
    const path = sourceFile(loadSources(), 'tatoeba-jpn');
    await checkAgainstExport(set.sentences, bzip2Lines(path));
    console.log(`sentences found in Tatoeba: ${set.sentences.length}`);
  }

  const chunks = new Map<string, string>([...words.chunks, ...set.chunks, ...strokes.chunks]);
  const sizes = chunkSizes(chunks);
  checkChunkSizes(sizes);

  const counts = { ...words.counts, ...set.counts, ...strokes.counts };
  const manifest = buildManifest(
    readFileSync(new URL('sources.json', PACKAGE), 'utf8'),
    chunks,
    counts,
  );

  await mkdir(CONTENT, { recursive: true });
  for (const [name, text] of chunks) await writeFile(new URL(name, CONTENT), text);
  await writeFile(new URL('manifest.json', CONTENT), serialize(manifest));
  if (strokes.audit !== null) {
    await writeFile(new URL('audit-origins.svg', PACKAGE), strokes.audit);
  }
  await words.writeReports(manifest.contentVersion, sizes);
  copySounds();

  console.log(`contentVersion:   ${manifest.contentVersion}`);
  for (const [name, size] of Object.entries(sizes)) {
    const n = counts[name.replace(/\.json$/, '')] ?? 0;
    console.log(
      `${name.padEnd(26)} ${String(n).padStart(4)} items  ${size.raw} B  ${size.gzip} B gzip`,
    );
  }
}

await main();
