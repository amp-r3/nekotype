import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';
import { execSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';

// The version of the build, which the sync compares (docs/spec/storage-sync.md,
// `syncBlockedAtVersion`): the first 12 characters of the commit, from CI or from git, and `dev` when
// neither is there.
function appVersion() {
  const sha = process.env['GITHUB_SHA'];
  if (sha) return sha.slice(0, 12);
  try {
    const out = execSync('git rev-parse --short=12 HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.toString().trim() || 'dev';
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [tailwindcss(), preact()],
  define: {
    // The test build (`pnpm run build:probe`) carries the latency probe; the production build does
    // not: the constant is false, and the probe is dead code the minifier removes.
    __APP_VERSION__: JSON.stringify(appVersion()),
    __LATENCY_PROBE__: JSON.stringify(process.env['VITE_LATENCY_PROBE'] === 'true'),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // `pnpm run dev:api` serves the Functions on 8788 (wrangler pages dev); the browser keeps one
    // origin, http://localhost:5173, which is also the APP_ORIGIN of the local configuration.
    proxy: { '/api': 'http://localhost:8788' },
  },
  build: {
    target: 'es2022',
    manifest: true,
    // Every sound is a file of its own: one under 4 KB would go into the JavaScript (P10 plan, D8).
    assetsInlineLimit: (file) => (file.endsWith('.mp3') ? false : undefined),
    // Every target browser but Safari 16 supports `modulepreload`; there the chunks still load,
    // only without the parallel prefetch. The polyfill would cost every visitor ~0.3 KB.
    modulePreload: { polyfill: false },
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Everything the entry loads statically is one chunk: one gzip stream and no export
          // lists between chunks (about 1.8 KB less than the default split). A barrel that holds
          // code of its own keeps every module it re-exports in this chunk, so barrels stay
          // re-exports only (packages/engine/src/data/index.ts).
          // The model is a chunk of its own (P7 plan, D22): the learn store loads it by a dynamic
          // import and the session runtime shares it. `check-budget.mjs` finds it by this name.
          groups: [
            { name: 'index', tags: ['$initial'] },
            // The kana table with the small and archaic rows, which `/progress` reads (the romaji
            // of a kana) and the model reads (`readingTokens`), and what reads its rows for a
            // track: before the model's group, or the model would take them and the route would
            // import the model.
            {
              name: 'kana-table',
              test: /packages[\\/]engine[\\/]src[\\/]data[\\/](tables|tracks)\.ts$|entities[\\/]learn[\\/]lib[\\/]rows\.ts$/,
            },
            // The session plan (`@nekotype/model/session`), which only a session runs: a chunk the
            // session runtime imports, out of the model the home loads (P9 plan, D29). Its own three
            // modules only: the planner, the fold's types and the tables it reads stay in `model`,
            // and so does `words.ts`, which the home and the word index read (P12 plan, D1).
            {
              name: 'session-plan',
              test: /packages[\\/]model[\\/]src[\\/](session|placement|word-plan)\.ts$/,
              includeDependenciesRecursively: false,
            },
            { name: 'model', test: /packages[\\/]model[\\/]src[\\/]/ },
            // The wrapper of `fetch`, which the sync engine and the report dialog share, next to the
            // sync request: a chunk of its own would be one more file in the preload lists of the
            // initial chunk.
            {
              name: 'sync-request',
              test: /src[\\/]shared[\\/](api[\\/]|lib[\\/]idb[\\/]sync-request)/,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
});
