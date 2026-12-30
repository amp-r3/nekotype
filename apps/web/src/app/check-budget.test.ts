import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  checkBudget,
  PROBE_MARKER,
  SIGNALS_MARKER,
  MODEL_CHUNK,
  SESSION_PLAN_CHUNK,
  SYNC_ENTRY,
  DETAILS_ENTRY,
  WORD_CARD_ENTRY,
  SENTENCES_ENTRY,
  MNEMONICS_ENTRIES,
} from '../../scripts/check-budget.mjs';

// Random bytes do not compress, so a file of N KB is about N KB raw, gzip and brotli.
const KB = 1024;
const blob = (kb: number): Buffer => randomBytes(Math.round(kb * KB));

type ManifestChunk = {
  file: string;
  name?: string;
  src?: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
  css?: string[];
  assets?: string[];
};

type Fixture = {
  htmlKb?: number;
  jsKb?: number;
  cssKb?: number;
  fontsKb?: number[];
  svgKb?: number;
  sharedJsKb?: number;
  lazy?: { src: string; kb: number }[];
  manifest?: boolean;
  // The font preload in index.html: right (default), absent, naming a missing file, or without
  // crossorigin.
  preload?: 'ok' | 'absent' | 'dangling' | 'no-crossorigin';
  // Put the latency probe's global into the bundle, as a test build would.
  probe?: boolean;
  // Leave out the Preact integration of @preact/signals, as a wrong `sideEffects` would.
  signals?: boolean;
  // A dynamic import whose code was folded into the initial chunk.
  lazyInInitial?: boolean;
  // Where the sync engine's chunk (`features/sync`) is: a chunk of its own that only the account
  // panel imports (default), folded into the initial chunk, a static import of a route chunk, or
  // missing from the manifest.
  sync?: 'lazy' | 'initial' | 'route' | 'absent';
  // Where the kana details dialog's chunk is: a chunk of its own that only the host imports
  // (default), folded into the initial chunk, a static import of a route chunk, or missing from the
  // manifest.
  details?: 'lazy' | 'initial' | 'route' | 'absent';
  // The same for the word card.
  wordCard?: 'lazy' | 'initial' | 'route' | 'absent';
  // The same for the code of the sentences of a reading.
  sentences?: 'lazy' | 'initial' | 'route' | 'absent';
  // Two lazy chunks that import each other statically.
  cycle?: boolean;
  // The same for the two mnemonics parts.
  mnemonics?: 'lazy' | 'initial' | 'route' | 'absent';
  // Where the model's chunk (named `model`) is: shared by lazy chunks (default), folded into the
  // initial chunk, a static import of a route chunk, or missing from the manifest.
  model?: 'lazy' | 'initial' | 'route' | 'absent';
  // Where the session plan's chunk (named `session-plan`) is: imported by the session runtime
  // (default), folded into the initial chunk, a static import of a route chunk or of the model, or
  // missing from the manifest.
  sessionPlan?: 'lazy' | 'initial' | 'route' | 'model' | 'absent';
  // A content chunk where it may not be: folded into the first load, or a static import of a route.
  content?: 'initial' | 'route';
  // Sound files, an asset each, named by the chunk that holds their addresses: a lazy one, or the
  // initial one. One small file by default.
  sounds?: { voice: string; kb: number; initial?: boolean }[];
};

const dirs: string[] = [];

function write(root: string, rel: string, data: Buffer | string): void {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}

/** Builds a dist directory with a Vite manifest of the given sizes. */
function makeDist(f: Fixture): string {
  const root = mkdtempSync(join(tmpdir(), 'nekotype-budget-'));
  dirs.push(root);
  const manifest: Record<string, ManifestChunk> = {};
  const fonts = (f.fontsKb ?? [10, 10]).map((size, i) => ({ file: `assets/font${i}.woff2`, size }));

  const preload = f.preload ?? 'ok';
  const kanaFont = 'assets/NotoSansJP-400-test.woff2';
  const tag =
    preload === 'absent'
      ? ''
      : `<link rel="preload" as="font" type="font/woff2" href="/${
          preload === 'dangling' ? 'assets/NotoSansJP-400-gone.woff2' : kanaFont
        }"${preload === 'no-crossorigin' ? '' : ' crossorigin'} />`;
  // The padding is random, so the HTML is about `htmlKb` after gzip as well.
  const padding = blob(f.htmlKb ?? 0.3).toString('base64');
  write(root, 'index.html', `<!doctype html><head>${tag}</head><!-- ${padding} -->`);
  write(root, kanaFont, blob(10));
  write(
    root,
    'assets/index.js',
    Buffer.concat([
      blob(f.jsKb ?? 10),
      Buffer.from(f.signals === false ? '' : `;const ${SIGNALS_MARKER}=1;`),
      Buffer.from(f.probe === true ? `;window.${PROBE_MARKER}={};` : ''),
    ]),
  );
  write(root, 'assets/index.css', blob(f.cssKb ?? 3));
  for (const font of fonts) write(root, font.file, blob(font.size));

  const entry: ManifestChunk = {
    file: 'assets/index.js',
    src: 'index.html',
    isEntry: true,
    css: ['assets/index.css'],
    assets: fonts.map((font) => font.file),
  };
  if (f.svgKb !== undefined) {
    write(root, 'assets/logo.svg', blob(f.svgKb));
    entry.assets = [...(entry.assets ?? []), 'assets/logo.svg'];
  }
  manifest['index.html'] = entry;

  if (f.sharedJsKb !== undefined) {
    write(root, 'assets/shared.js', blob(f.sharedJsKb));
    manifest['_shared.js'] = { file: 'assets/shared.js' };
    entry.imports = ['_shared.js'];
  }
  for (const [i, lazy] of (f.lazy ?? []).entries()) {
    write(root, `assets/lazy${i}.js`, blob(lazy.kb));
    manifest[lazy.src] = { file: `assets/lazy${i}.js`, src: lazy.src, isDynamicEntry: true };
  }
  if (f.lazyInInitial === true) {
    manifest['src/pages/progress/index.ts'] = {
      file: 'assets/index.js',
      src: 'src/pages/progress/index.ts',
      isDynamicEntry: true,
    };
  }
  const sync = f.sync ?? 'lazy';
  if (sync !== 'absent') {
    write(root, 'assets/sync.js', blob(2));
    manifest[SYNC_ENTRY] = {
      file: sync === 'initial' ? 'assets/index.js' : 'assets/sync.js',
      src: SYNC_ENTRY,
      isDynamicEntry: sync !== 'initial',
    };
    write(root, 'assets/panel.js', blob(1));
    manifest['src/pages/settings/ui/account-panel.tsx'] = {
      file: 'assets/panel.js',
      src: 'src/pages/settings/ui/account-panel.tsx',
      isDynamicEntry: true,
      imports: [SYNC_ENTRY],
    };
    write(root, 'assets/settings.js', blob(1));
    manifest['src/pages/settings/index.ts'] = {
      file: 'assets/settings.js',
      src: 'src/pages/settings/index.ts',
      isDynamicEntry: true,
      imports: sync === 'route' ? [SYNC_ENTRY] : [],
    };
  }
  const details = f.details ?? 'lazy';
  if (details !== 'absent') {
    write(root, 'assets/details.js', blob(1));
    manifest[DETAILS_ENTRY] = {
      file: details === 'initial' ? 'assets/index.js' : 'assets/details.js',
      src: DETAILS_ENTRY,
      isDynamicEntry: details !== 'initial',
    };
    if (details === 'route') {
      write(root, 'assets/progress.js', blob(1));
      manifest['src/pages/progress/index.ts'] = {
        file: 'assets/progress.js',
        src: 'src/pages/progress/index.ts',
        isDynamicEntry: true,
        imports: [DETAILS_ENTRY],
      };
    }
  }
  const wordCard = f.wordCard ?? 'lazy';
  if (wordCard !== 'absent') {
    write(root, 'assets/word-card.js', blob(1));
    manifest[WORD_CARD_ENTRY] = {
      file: wordCard === 'initial' ? 'assets/index.js' : 'assets/word-card.js',
      src: WORD_CARD_ENTRY,
      isDynamicEntry: wordCard !== 'initial',
    };
    if (wordCard === 'route') {
      write(root, 'assets/progress.js', blob(1));
      manifest['src/pages/progress/index.ts'] = {
        file: 'assets/progress.js',
        src: 'src/pages/progress/index.ts',
        isDynamicEntry: true,
        imports: [WORD_CARD_ENTRY],
      };
    }
  }
  const sentences = f.sentences ?? 'lazy';
  if (sentences !== 'absent') {
    write(root, 'assets/sentences.js', blob(1));
    manifest[SENTENCES_ENTRY] = {
      file: sentences === 'initial' ? 'assets/index.js' : 'assets/sentences.js',
      src: SENTENCES_ENTRY,
      isDynamicEntry: sentences !== 'initial',
    };
    if (sentences === 'route') {
      write(root, 'assets/progress.js', blob(1));
      manifest['src/pages/progress/index.ts'] = {
        file: 'assets/progress.js',
        src: 'src/pages/progress/index.ts',
        isDynamicEntry: true,
        imports: [SENTENCES_ENTRY],
      };
    }
  }
  if (f.cycle === true) {
    for (const [name, other] of [
      ['stream', 'runtime'],
      ['runtime', 'stream'],
    ]) {
      write(root, `assets/${name}.js`, blob(1));
      manifest[`_${name}.js`] = { file: `assets/${name}.js`, imports: [`_${other}.js`] };
    }
  }
  const mnemonics = f.mnemonics ?? 'lazy';
  if (mnemonics !== 'absent') {
    for (const [i, entry] of MNEMONICS_ENTRIES.entries()) {
      write(root, `assets/mnemonics${i}.js`, blob(1));
      manifest[entry] = {
        file: mnemonics === 'initial' ? 'assets/index.js' : `assets/mnemonics${i}.js`,
        src: entry,
        isDynamicEntry: mnemonics !== 'initial',
      };
    }
    if (mnemonics === 'route') {
      write(root, 'assets/about.js', blob(1));
      manifest['src/pages/about/index.ts'] = {
        file: 'assets/about.js',
        src: 'src/pages/about/index.ts',
        isDynamicEntry: true,
        imports: [...MNEMONICS_ENTRIES],
      };
    }
  }
  const model = f.model ?? 'lazy';
  if (model !== 'absent') {
    write(root, 'assets/model.js', blob(2));
    manifest['_model.js'] = {
      file: model === 'initial' ? 'assets/index.js' : 'assets/model.js',
      name: MODEL_CHUNK,
      imports: ['index.html'],
    };
    if (model === 'route') {
      write(root, 'assets/learn.js', blob(1));
      manifest['src/pages/learn/index.ts'] = {
        file: 'assets/learn.js',
        src: 'src/pages/learn/index.ts',
        isDynamicEntry: true,
        imports: ['_model.js'],
      };
    }
  }
  const plan = f.sessionPlan ?? 'lazy';
  if (plan !== 'absent') {
    write(root, 'assets/session-plan.js', blob(1));
    manifest['_session-plan.js'] = {
      file: plan === 'initial' ? 'assets/index.js' : 'assets/session-plan.js',
      name: SESSION_PLAN_CHUNK,
      imports: model === 'absent' ? ['index.html'] : ['index.html', '_model.js'],
    };
    write(root, 'assets/session-runtime.js', blob(1));
    manifest['src/pages/learn/ui/session-runtime.tsx'] = {
      file: 'assets/session-runtime.js',
      src: 'src/pages/learn/ui/session-runtime.tsx',
      isDynamicEntry: true,
      imports: ['_session-plan.js'],
    };
    if (plan === 'route') {
      write(root, 'assets/about.js', blob(1));
      manifest['src/pages/about/index.ts'] = {
        file: 'assets/about.js',
        src: 'src/pages/about/index.ts',
        isDynamicEntry: true,
        imports: ['_session-plan.js'],
      };
    }
    const modelChunk = manifest['_model.js'];
    if (plan === 'model' && modelChunk !== undefined) {
      modelChunk.imports = [...(modelChunk.imports ?? []), '_session-plan.js'];
    }
  }
  if (f.content !== undefined) {
    const src = 'src/entities/prompt/content/words-hiragana.json';
    write(root, 'assets/words.js', blob(1));
    manifest[src] = {
      file: f.content === 'initial' ? 'assets/index.js' : 'assets/words.js',
      src,
    };
    if (f.content === 'route') {
      write(root, 'assets/about.js', blob(1));
      manifest['src/pages/about/index.ts'] = {
        file: 'assets/about.js',
        src: 'src/pages/about/index.ts',
        isDynamicEntry: true,
        imports: [src],
      };
    }
  }
  for (const [i, sound] of (f.sounds ?? [{ voice: 'calm', kb: 1 }]).entries()) {
    const src = `src/entities/prompt/content/sounds/${sound.voice}/kana${i}.mp3`;
    const file = `assets/kana${i}.mp3`;
    write(root, file, blob(sound.kb));
    manifest[src] = { file, src };
    if (sound.initial === true) {
      entry.assets = [...(entry.assets ?? []), file];
    } else {
      write(root, `assets/${sound.voice}.js`, blob(1));
      const addresses = `src/entities/prompt/model/sounds/${sound.voice}.ts`;
      manifest[addresses] = {
        file: `assets/${sound.voice}.js`,
        src: addresses,
        isDynamicEntry: true,
        assets: [...(manifest[addresses]?.assets ?? []), file],
      };
    }
  }
  if (f.manifest !== false) write(root, '.vite/manifest.json', JSON.stringify(manifest));
  return root;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const failuresFor = (f: Fixture): readonly string[] => checkBudget(makeDist(f)).failures;

describe('check-budget', () => {
  it('passes a build within every budget', () => {
    const { failures, lines } = checkBudget(
      makeDist({
        lazy: [{ src: 'src/pages/progress/index.ts', kb: 20 }],
      }),
    );
    expect(failures).toEqual([]);
    expect(lines.join('\n')).toContain('Total First Load');
  });

  it('reports gzip and brotli for JS and CSS', () => {
    const { lines } = checkBudget(makeDist({}));
    const text = lines.join('\n');
    expect(text).toMatch(/assets\/index\.js: .*\(gzip\), .*\(brotli\)/);
    expect(text).toMatch(/assets\/index\.css: .*\(gzip\), .*\(brotli\)/);
    expect(text).toMatch(/Initial JS \(gzip\).*brotli/);
  });

  it('fails when the build holds no sound', () => {
    const { failures } = checkBudget(makeDist({ sounds: [] }));

    expect(failures).toEqual(['No sound is in the manifest: the sounds cannot be checked']);
  });

  it('passes with the kana font preloaded and reports it', () => {
    const { failures, lines } = checkBudget(makeDist({}));
    expect(failures).toEqual([]);
    expect(lines.join('\n')).toContain('[preload] assets/NotoSansJP-400-test.woff2');
  });

  it('fails when the kana font is not preloaded', () => {
    expect(failuresFor({ preload: 'absent' })).toEqual([
      expect.stringContaining('does not preload the kana font'),
    ]);
  });

  it('fails when the preload names a file that is not in dist', () => {
    const failures = failuresFor({ preload: 'dangling' });
    expect(failures.some((f) => f.includes('not in dist'))).toBe(true);
  });

  it('fails when the font preload has no crossorigin', () => {
    expect(failuresFor({ preload: 'no-crossorigin' })).toEqual([
      expect.stringContaining('no crossorigin'),
    ]);
  });

  it('fails when the production build contains the latency probe', () => {
    const failures = failuresFor({ probe: true });
    expect(failures).toEqual([expect.stringContaining('latency probe')]);
    expect(failures[0]).toContain('assets/index.js');
  });

  it('passes a build without the probe', () => {
    expect(failuresFor({ probe: false })).toEqual([]);
  });

  it('fails when the HTML is over 5 KB', () => {
    expect(failuresFor({ htmlKb: 6 })).toEqual([expect.stringContaining('Initial HTML')]);
  });

  it('fails when initial JS is over 35 KB, counting statically imported chunks', () => {
    expect(failuresFor({ jsKb: 36 })).toEqual([expect.stringContaining('Initial JS')]);
    // 20 + 20 KB: each file is under the limit, together they are not
    expect(failuresFor({ jsKb: 20, sharedJsKb: 20 })).toEqual(
      expect.arrayContaining([expect.stringContaining('Initial JS exceeded budget')]),
    );
  });

  it('fails when the initial JS is more than one file', () => {
    expect(failuresFor({ sharedJsKb: 1 })).toEqual([
      expect.stringContaining('Initial JS is 2 files'),
    ]);
  });

  it('fails when the initial JS lacks the Preact integration of signals', () => {
    expect(failuresFor({ signals: false })).toEqual([expect.stringContaining('@preact/signals')]);
  });

  it('fails when a lazily imported module is folded into the initial chunk', () => {
    expect(failuresFor({ lazyInInitial: true })).toEqual([
      expect.stringContaining('src/pages/progress/index.ts is imported lazily'),
    ]);
  });

  it('passes when the sync engine is a chunk that only the account panel imports', () => {
    expect(failuresFor({ sync: 'lazy' })).toEqual([]);
  });

  it('fails when the sync engine is in the initial chunk', () => {
    const failures = failuresFor({ sync: 'initial' });
    expect(failures.some((f) => f.includes('sync engine') && f.includes('initial chunk'))).toBe(
      true,
    );
  });

  it('fails when a route chunk imports the sync engine statically', () => {
    expect(failuresFor({ sync: 'route' })).toEqual([
      expect.stringContaining('static import of the route chunk assets/settings.js'),
    ]);
  });

  it('passes when the kana details are a chunk that only the host imports', () => {
    expect(failuresFor({ details: 'lazy' })).toEqual([]);
  });

  it('fails when the kana details are in the initial chunk', () => {
    const failures = failuresFor({ details: 'initial' });
    expect(
      failures.some((f) => f.includes('kana details dialog') && f.includes('initial chunk')),
    ).toBe(true);
  });

  it('fails when a route chunk imports the kana details statically', () => {
    expect(failuresFor({ details: 'route' })).toEqual([
      'The kana details dialog is a static import of the route chunk assets/progress.js',
    ]);
  });

  it('fails when the kana details are missing from the manifest', () => {
    expect(failuresFor({ details: 'absent' })).toEqual([
      `${DETAILS_ENTRY} is not in the manifest: its lazy loading cannot be checked`,
    ]);
  });

  it('fails when the word card is in the initial chunk, in a route chunk or missing', () => {
    expect(failuresFor({ wordCard: 'initial' })).toContain(
      `The word card (${WORD_CARD_ENTRY}) is in the initial chunk: a first visit would load it`,
    );
    expect(failuresFor({ wordCard: 'route' })).toEqual([
      'The word card is a static import of the route chunk assets/progress.js',
    ]);
    expect(failuresFor({ wordCard: 'absent' })).toEqual([
      `${WORD_CARD_ENTRY} is not in the manifest: its lazy loading cannot be checked`,
    ]);
  });

  it('fails when the code of the sentences is in the initial chunk, in a route chunk or missing', () => {
    expect(failuresFor({ sentences: 'initial' })).toContain(
      `The code of the sentences (${SENTENCES_ENTRY}) is in the initial chunk: a first visit would load it`,
    );
    expect(failuresFor({ sentences: 'route' })).toEqual([
      'The code of the sentences is a static import of the route chunk assets/progress.js',
    ]);
    expect(failuresFor({ sentences: 'absent' })).toEqual([
      `${SENTENCES_ENTRY} is not in the manifest: its lazy loading cannot be checked`,
    ]);
  });

  it('fails when two chunks import each other statically', () => {
    expect(failuresFor({ cycle: true })).toEqual([
      'Chunks import each other statically: _stream.js -> _runtime.js -> _stream.js',
    ]);
  });

  it('fails when a mnemonics part is in the initial chunk', () => {
    const failures = failuresFor({ mnemonics: 'initial' });
    for (const entry of MNEMONICS_ENTRIES) {
      expect(failures).toContain(
        `A mnemonics part (${entry}) is in the initial chunk: a first visit would load it`,
      );
    }
  });

  it('fails when a route chunk imports a mnemonics part statically', () => {
    expect(failuresFor({ mnemonics: 'route' })).toEqual(
      MNEMONICS_ENTRIES.map(
        () => 'A mnemonics part is a static import of the route chunk assets/about.js',
      ),
    );
  });

  it('fails when the mnemonics are missing from the manifest', () => {
    expect(failuresFor({ mnemonics: 'absent' })).toEqual(
      MNEMONICS_ENTRIES.map(
        (entry) => `${entry} is not in the manifest: its lazy loading cannot be checked`,
      ),
    );
  });

  it('passes when the model is a chunk of its own', () => {
    expect(failuresFor({ model: 'lazy' })).toEqual([]);
  });

  it('fails when the model is in the initial chunk', () => {
    const failures = failuresFor({ model: 'initial' });
    expect(failures.some((f) => f.includes('model') && f.includes('initial chunk'))).toBe(true);
  });

  it('fails when a route chunk imports the model statically', () => {
    expect(failuresFor({ model: 'route' })).toEqual([
      'The model is a static import of the route chunk assets/learn.js',
    ]);
  });

  it('fails when the model is missing from the manifest', () => {
    expect(failuresFor({ model: 'absent' })).toEqual([
      `No chunk named ${MODEL_CHUNK} is in the manifest: its lazy loading cannot be checked`,
    ]);
  });

  it('passes when the session plan is a chunk that the session runtime imports', () => {
    expect(failuresFor({ sessionPlan: 'lazy' })).toEqual([]);
  });

  it('fails when the session plan is in the initial chunk', () => {
    const failures = failuresFor({ sessionPlan: 'initial' });
    expect(
      failures.some((f) => f.startsWith('The session plan') && f.includes('initial chunk')),
    ).toBe(true);
  });

  it('fails when a route chunk imports the session plan statically', () => {
    // The model comes with it, and is named too.
    expect(failuresFor({ sessionPlan: 'route' })).toContain(
      'The session plan is a static import of the route chunk assets/about.js',
    );
  });

  it('fails when the model imports the session plan statically: the home would load it', () => {
    // The session plan imports the model, so this is a cycle too.
    expect(failuresFor({ sessionPlan: 'model' })).toEqual([
      'Chunks import each other statically: _model.js -> _session-plan.js -> _model.js',
      'The session plan is a static import of the model: the home would load it',
    ]);
  });

  it('fails when the session plan is missing from the manifest', () => {
    expect(failuresFor({ sessionPlan: 'absent' })).toEqual([
      `No chunk named ${SESSION_PLAN_CHUNK} is in the manifest: its lazy loading cannot be checked`,
    ]);
  });

  it('fails when the sync engine is missing from the manifest', () => {
    expect(failuresFor({ sync: 'absent' })).toEqual([
      expect.stringContaining('lazy loading cannot be checked'),
    ]);
  });

  it('fails when initial CSS is over 10 KB', () => {
    expect(failuresFor({ cssKb: 11 })).toEqual([expect.stringContaining('Initial CSS')]);
  });

  it('fails for a font over 45 KB, using the files in dist', () => {
    expect(failuresFor({ fontsKb: [10, 46] })).toEqual([expect.stringContaining('font1.woff2')]);
  });

  it('counts the SVG of the initial chunk in the first load', () => {
    // 3 x 44 KB of fonts + 24 KB of JS + 3 KB of CSS is under 160 KB; a 6 KB logo is not
    const without = failuresFor({ fontsKb: [44, 44, 44], jsKb: 24 });
    expect(without).toEqual([]);
    const withSvg = failuresFor({ fontsKb: [44, 44, 44], jsKb: 24, svgKb: 6 });
    expect(withSvg).toEqual([expect.stringContaining('Total first load')]);
  });

  it('fails when the total first load is over 160 KB', () => {
    // every part is within its own budget: 3 fonts x 44 + 30 + 3 + 0.3 is about 165 KB
    const failures = failuresFor({ fontsKb: [44, 44, 44], jsKb: 30 });
    expect(failures).toEqual([expect.stringContaining('Total first load')]);
  });

  it('does not count lazy chunks in the initial JS', () => {
    const failures = failuresFor({
      jsKb: 30,
      lazy: [{ src: 'src/pages/progress/index.ts', kb: 24 }],
    });
    expect(failures).toEqual([]);
  });

  it('applies 25 KB to a lazy route chunk', () => {
    const failures = failuresFor({ lazy: [{ src: 'src/pages/progress/index.ts', kb: 26 }] });
    expect(failures).toEqual([expect.stringContaining('Lazy route chunk')]);
  });

  it('applies 40 KB to a content chunk, found by its source and not by file name', () => {
    for (const src of [
      'src/entities/prompt/content/words-hiragana.json',
      'src/entities/prompt/content/strokes-katakana.json',
      'content/n5-words.ts',
    ]) {
      // Over the limit of a route chunk and within that of content.
      expect(failuresFor({ lazy: [{ src, kb: 39 }] }), src).toEqual([]);
      expect(failuresFor({ lazy: [{ src, kb: 41 }] }), src).toEqual([
        expect.stringContaining('Content chunk'),
      ]);
    }
  });

  it('fails when content is in the first load or a static import of a route', () => {
    expect(failuresFor({ content: 'initial' })).toEqual([
      expect.stringContaining('is in the initial chunk'),
    ]);
    expect(failuresFor({ content: 'route' })).toEqual([
      expect.stringContaining('static import of the route chunk'),
    ]);
  });

  it('a route chunk is not mistaken for content because of its file name', () => {
    // the old check looked for "words" or "phrases" in the file name
    expect(failuresFor({ lazy: [{ src: 'src/pages/wordsmith/index.ts', kb: 30 }] })).toEqual([
      expect.stringContaining('Lazy route chunk'),
    ]);
  });

  it('reports the sounds of each voice: their number and the largest', () => {
    const { failures, lines } = checkBudget(
      makeDist({
        sounds: [
          { voice: 'calm', kb: 4 },
          { voice: 'calm', kb: 9 },
          { voice: 'male', kb: 2 },
        ],
      }),
    );
    expect(failures).toEqual([]);
    expect(lines.filter((line) => line.startsWith('[sound]'))).toEqual([
      '[sound] calm: 2 files, the largest 9.00 KB',
      '[sound] male: 1 files, the largest 2.00 KB',
    ]);
  });

  it('fails for a sound over 10 KB and names it', () => {
    expect(
      failuresFor({
        sounds: [
          { voice: 'calm', kb: 10 },
          { voice: 'male', kb: 11 },
        ],
      }),
    ).toEqual([
      'Sound src/entities/prompt/content/sounds/male/kana1.mp3 exceeded budget (11.00 KB > 10 KB)',
    ]);
  });

  it('fails when a sound is in the initial chunk', () => {
    expect(failuresFor({ sounds: [{ voice: 'calm', kb: 4, initial: true }] })).toEqual([
      'The sound assets/kana0.mp3 is in the initial chunk: no sound is in the first load',
    ]);
  });

  it('fails clearly when the Vite manifest is missing', () => {
    expect(failuresFor({ manifest: false })).toEqual([expect.stringContaining('manifest.json')]);
  });

  it('fails clearly when dist does not exist', () => {
    expect(checkBudget(join(tmpdir(), 'nekotype-no-such-dist')).failures).toEqual([
      expect.stringContaining('does not exist'),
    ]);
  });
});
