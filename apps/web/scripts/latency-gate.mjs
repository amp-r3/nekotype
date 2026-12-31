import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Paths whose change can move keystroke latency, or what the latency test measures through: the
// input source, the sound a key starts, the learning session and the screen the test answers on (recall), the prompts, the
// lazy loading of the dictionary and the routes, the engine, the test itself and the build. A pull request that touches one runs the latency gate in CI; the others do not
// (ADR 074, narrowed by ADR 075). Prefixes of repository paths. Stylesheets, unit tests and
// documents under them never count (`LATENCY_IGNORED`).
export const LATENCY_PATHS = [
  'apps/web/src/shared/lib/input/',
  'apps/web/src/shared/lib/audio/',
  'apps/web/src/entities/prompt/model/sounds/',
  'apps/web/src/pages/learn/',
  'apps/web/src/shared/ui/kana-task.tsx',
  'apps/web/src/shared/ui/task-controller.ts',
  'apps/web/src/entities/learn/model/',
  'apps/web/src/shared/lib/idb/',
  'apps/web/src/shared/i18n/dictionary.ts',
  'apps/web/src/shared/i18n/translate.ts',
  'apps/web/src/shared/i18n/locale.ts',
  'apps/web/src/app/prefetch.ts',
  'apps/web/src/app/routes.tsx',
  'apps/web/src/app/route-view.tsx',
  'apps/web/src/app/main.tsx',
  'apps/web/src/app/init.ts',
  'apps/web/src/app/sync-bootstrap.ts',
  'apps/web/e2e/latency.spec.ts',
  'apps/web/e2e/model-cost.spec.ts',
  'apps/web/e2e/home-cost.spec.ts',
  'apps/web/src/app/model-probe.ts',
  'apps/web/e2e/lib/',
  'apps/web/e2e/fixtures/reference-fold.js',
  'apps/web/playwright.latency.config.ts',
  'apps/web/scripts/latency-gate.mjs',
  'apps/web/scripts/latency-gate.d.mts',
  'apps/web/vite.config.ts',
  'packages/engine/',
  'packages/model/',
  'pnpm-lock.yaml',
  '.github/workflows/deploy.yml',
];

// Files that cannot move keystroke latency wherever they are: unit tests, stylesheets, documents.
const LATENCY_IGNORED = /(\.test\.tsx?|\.css|\.md)$/;

/** Which of the changed files (repository paths) make the latency gate necessary. */
export function latencyRelevant(files) {
  return files.filter(
    (file) =>
      !LATENCY_IGNORED.test(file) && LATENCY_PATHS.some((prefix) => file.startsWith(prefix)),
  );
}

/** The files a pull request changes, from its merge commit: against the first parent (the base). */
function changedFiles(base, head) {
  const out = execFileSync('git', ['diff', '--name-only', base, head], { encoding: 'utf8' });
  return out.split('\n').filter((line) => line !== '');
}

// CLI: node scripts/latency-gate.mjs <base> <head>. Prints what it found and writes
// `needed=true|false` to $GITHUB_OUTPUT. When the changes cannot be listed the gate runs: skipping
// it is the unsafe answer.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base = 'HEAD^1', head = 'HEAD'] = process.argv.slice(2);
  let needed = true;
  try {
    const matches = latencyRelevant(changedFiles(base, head));
    needed = matches.length > 0;
    console.log(
      needed
        ? `Latency gate needed, changed: ${matches.join(', ')}`
        : 'Latency gate not needed: no changed file can move keystroke latency.',
    );
  } catch (error) {
    console.log(`Cannot list the changed files (${String(error)}): the latency gate runs.`);
  }
  if (process.env['GITHUB_OUTPUT'] !== undefined) {
    appendFileSync(process.env['GITHUB_OUTPUT'], `needed=${String(needed)}\n`);
  }
}
