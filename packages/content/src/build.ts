import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { readJlpt } from './jlpt';
import { parseJmdict } from './jmdict/parse';
import { createTokenizer } from './kuromoji';
import { archiveReader, buildStrokes } from './kanjivg/build';
import {
  CHUNK_FILES,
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
import { auditSample, buildPhrases, buildVocabulary, splitPhrases } from './phrases';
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

// The full build: pinned sources (verified by `fetch`) -> words, phrases and strokes -> chunks,
// credits, manifest and reports. Run by hand, never in CI (it needs .cache/). `--strokes` builds
// the stroke chunks alone and keeps the committed word and phrase chunks.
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

/** The committed word and phrase chunks and their counts, for `--strokes`. */
function committedContent(): Content {
  const chunks = new Map(
    CHUNK_FILES.map((name) => [name, readFileSync(new URL(name, CONTENT), 'utf8')]),
  );
  const manifest: unknown = JSON.parse(readFileSync(new URL('manifest.json', CONTENT), 'utf8'));
  const counts: Record<string, number> = {};
  if (typeof manifest === 'object' && manifest !== null && 'counts' in manifest) {
    const committed: unknown = manifest.counts;
    if (typeof committed === 'object' && committed !== null) {
      for (const name of CHUNK_FILES) {
        const key = name.replace(/\.json$/, '');
        const value: unknown = Reflect.get(committed, key);
        if (typeof value !== 'number') throw new Error(`manifest.json has no count of ${key}`);
        counts[key] = value;
      }
    }
  }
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
  return { chunks, counts, writeReports };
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
  const entries = await parseJmdict(new URL('JMdict.gz', CACHE).pathname, null);
  const selection = selectKanaWords(entries.values());
  const words = buildWords(selection, entries, exclusions, overrides);
  checkShortMeanings(words.items);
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
      await writeFile(new URL('audit-meanings.md', PACKAGE), auditMeanings(words.items, overrides));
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

async function main(): Promise<void> {
  const sources = loadSources();
  const strokes = buildStrokes(archiveReader(sourceFile(sources, 'kanjivg')));
  const strokeChunks = serializeStrokeChunks(strokes.chunks);
  checkDeterministic(strokeChunks, serializeStrokeChunks(strokes.chunks));

  const content = process.argv.includes('--strokes')
    ? committedContent()
    : await buildContent(sources);
  const chunks = new Map<string, string>([...content.chunks, ...strokeChunks]);
  const sizes = chunkSizes(chunks);
  checkChunkSizes(sizes);

  const counts = { ...content.counts, ...strokeCounts(strokes.chunks) };
  const manifest = buildManifest(
    readFileSync(new URL('sources.json', PACKAGE), 'utf8'),
    chunks,
    counts,
  );

  await mkdir(CONTENT, { recursive: true });
  for (const [name, text] of chunks) await writeFile(new URL(name, CONTENT), text);
  await writeFile(new URL('manifest.json', CONTENT), serialize(manifest));
  await writeFile(new URL('audit-origins.svg', PACKAGE), strokes.audit);
  await content.writeReports(manifest.contentVersion, sizes);

  console.log(`contentVersion:   ${manifest.contentVersion}`);
  for (const [name, size] of Object.entries(sizes)) {
    const n = counts[name.replace(/\.json$/, '')] ?? 0;
    console.log(
      `${name.padEnd(24)} ${String(n).padStart(4)} items  ${size.raw} B  ${size.gzip} B gzip`,
    );
  }
}

await main();
