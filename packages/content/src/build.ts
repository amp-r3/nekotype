import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { readJlpt } from './jlpt';
import { parseJmdict } from './jmdict/parse';
import { createTokenizer } from './kuromoji';
import { archiveReader, buildStrokes } from './kanjivg/build';
import {
  CHUNK_FILES,
  STROKE_FILES,
  buildManifest,
  checkChunkSizes,
  checkCompileFailures,
  chunkCounts,
  chunkSizes,
  serialize,
  serializeChunks,
  serializeStrokeChunks,
  sha256,
  strokeCounts,
} from './output';
import { hintParticles, parseWordParticles } from './particles';
import { auditSample, buildPhrases, buildVocabulary, splitPhrases } from './phrases';
import { RUSSIAN_FILES, buildRussian, readRussianTable, russianCounts } from './russian-meanings';
import { loadPhraseSources } from './tatoeba/load';
import { loadSources, type Sources } from './sources';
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

// The full build: pinned sources (verified by `fetch`) -> words, phrases and strokes -> chunks,
// credits, manifest and reports, and the chunks of the hand-written tables: the set of words and the
// Russian meanings of the other words. Run by hand, never in CI (it needs .cache/). `--strokes`
// builds the stroke chunks alone, `--set` the chunks of the tables alone (without .cache/); both
// keep the other committed chunks.
const CACHE = new URL('../.cache/', import.meta.url);
const PACKAGE = new URL('../', import.meta.url);
const CONTENT = new URL('../../../apps/web/src/entities/prompt/content/', import.meta.url);

const LEVELS = ['jlpt-n5', 'jlpt-n4'] as const;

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

interface Content {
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

function committedContent(): Content {
  // The report keeps the word and phrase step's figures; the version and the sizes follow the build.
  const writeReports = async (
    contentVersion: string,
    sizes: Record<string, unknown>,
  ): Promise<void> => {
    const path = new URL('build-report.json', PACKAGE);
    const report: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (typeof report !== 'object' || report === null) throw new Error('build-report.json');
    await writeFile(path, serialize({ ...report, contentVersion, sizes }));
  };
  return { ...committed(CHUNK_FILES, countKeys(CHUNK_FILES)), writeReports };
}

async function buildContent(sources: Sources): Promise<Content> {
  const jlpt = sources.sources.filter((s) => s.id.startsWith('jlpt-'));
  if (jlpt.length === 0) throw new Error('sources.json has no JLPT lists');
  const files = new Map(jlpt.map((s) => [s.id, s.file]));
  // N5 first, then N4, file order.
  const jlptRows = LEVELS.flatMap((id) => {
    const file = files.get(id);
    if (file === undefined) throw new Error(`sources.json has no ${id}`);
    return readJlpt(new URL(file, CACHE).pathname);
  });

  const exclusions = parseExclusions(
    readFileSync(new URL('word-exclusions.json', PACKAGE), 'utf8'),
  );
  const overrides = parseMeaningOverrides(
    readFileSync(new URL('word-meanings.json', PACKAGE), 'utf8'),
  );
  const particles = parseWordParticles(
    readFileSync(new URL('word-particles.json', PACKAGE), 'utf8'),
  );
  const entries = await parseJmdict(new URL('JMdict.gz', CACHE).pathname, null);
  const selection = selectKanaWords(entries.values());
  const words = buildWords(selection, entries, exclusions, overrides);
  checkShortMeanings(words.items);
  hintParticles(words.items.hiragana, particles);
  const coverage = russianCoverage(words.russian);

  const [tokenize, phraseSources] = await Promise.all([
    createTokenizer(),
    loadPhraseSources(CACHE),
  ]);
  const built = buildPhrases(phraseSources, buildVocabulary(jlptRows), tokenize);
  const { items: phraseItems, credits } = splitPhrases(built.phrases);

  checkCompileFailures('words', words.report.compileFailed.length, words.report.selected);
  checkCompileFailures('phrases', built.report.compileFailed.length, built.report.passedFilters);

  const input = { words: words.items, phrases: phraseItems, credits };
  const chunks = serializeChunks(input);
  // Determinism: a second serialisation of the same data must hash to the same bytes.
  checkDeterministic(chunks, serializeChunks(input));
  return {
    chunks,
    counts: chunkCounts(input),
    writeReports: async (contentVersion, sizes) => {
      await writeFile(
        new URL('build-report.json', PACKAGE),
        serialize({
          contentVersion,
          counts: chunkCounts(input),
          sizes,
          words: words.report,
          phrases: built.report,
        }),
      );
      await writeFile(new URL('ru-coverage.json', PACKAGE), serialize(coverage));
      await writeFile(new URL('audit-sample.md', PACKAGE), auditSample(built.phrases));
      await writeFile(new URL('audit-words.md', PACKAGE), auditWords(words, exclusions));
      await writeFile(new URL('audit-meanings.md', PACKAGE), auditMeanings(words, overrides));
      console.log(`words selected:   ${JSON.stringify(words.report.readings)}`);
      console.log(`words excluded:   ${JSON.stringify(words.report.excluded)}`);
      console.log(`phrases excluded: ${JSON.stringify(built.report.excluded)}`);
      console.log(
        `compile failures: words ${words.report.compileFailed.length}, phrases ${built.report.compileFailed.length}`,
      );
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

/** The step of the hand-written tables, checked against the word chunks. */
function buildSetContent(words: ReadonlyMap<string, string>) {
  const set = buildWordSet(readSetTables(words));
  const russian = buildRussian(readRussianTable(), words, set);
  return {
    chunks: new Map([
      [SET_FILE, serialize(set)],
      ...RUSSIAN_FILES.map((file) => [file, serialize(russian[file])] as const),
    ]),
    counts: { ...setCounts(set), ...russianCounts(russian) },
  };
}

async function main(): Promise<void> {
  const setOnly = process.argv.includes('--set');
  const strokesOnly = process.argv.includes('--strokes');
  if (setOnly && strokesOnly) throw new Error('give --set or --strokes, not both');

  const strokes = setOnly
    ? { ...committed(STROKE_FILES, countKeys(STROKE_FILES)), audit: null }
    : buildStrokeContent(loadSources());
  const content = setOnly || strokesOnly ? committedContent() : await buildContent(loadSources());
  const set = strokesOnly
    ? committed(
        [SET_FILE, ...RUSSIAN_FILES],
        ['kana-words', 'spare-meanings', ...countKeys(RUSSIAN_FILES)],
      )
    : buildSetContent(content.chunks);

  const chunks = new Map<string, string>([...content.chunks, ...set.chunks, ...strokes.chunks]);
  const sizes = chunkSizes(chunks);
  checkChunkSizes(sizes);

  const counts = { ...content.counts, ...set.counts, ...strokes.counts };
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
  await content.writeReports(manifest.contentVersion, sizes);

  console.log(`contentVersion:   ${manifest.contentVersion}`);
  for (const [name, size] of Object.entries(sizes)) {
    const n = counts[name.replace(/\.json$/, '')] ?? 0;
    console.log(
      `${name.padEnd(26)} ${String(n).padStart(4)} items  ${size.raw} B  ${size.gzip} B gzip`,
    );
  }
}

await main();
