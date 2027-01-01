import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ciScope } from '../../scripts/ci-scope.mjs';

const repoRoot = join(import.meta.dirname, '../../../..');
const everything = { docsOnly: false, webE2e: true, syncE2e: true };

describe('what a change needs from CI (ADR 097)', () => {
  it('Markdown files only: nothing is built, deployed or run in a browser', () => {
    expect(ciScope(['docs/spec/metrics.md', 'README.md', 'apps/web/src/x/README.md'])).toEqual({
      docsOnly: true,
      webE2e: false,
      syncE2e: false,
    });
  });

  it('the API alone reaches the sync tests only', () => {
    expect(ciScope(['apps/api/src/routes/sync.ts', 'docs/spec/backend.md'])).toEqual({
      docsOnly: false,
      webE2e: false,
      syncE2e: true,
    });
  });

  it('the measurement tool, the content tool and the design tool reach no browser test', () => {
    const tools = [
      'apps/bench/scripts/seed.ts',
      'packages/content/src/words.ts',
      'apps/web/design/build.mjs',
    ];
    expect(ciScope(tools)).toEqual({
      docsOnly: false,
      webE2e: false,
      syncE2e: false,
    });
  });

  it('anything the web application is built from runs everything', () => {
    for (const file of [
      'apps/web/src/pages/learn/ui/session-screen.tsx',
      'apps/web/e2e/sync/two-tabs.spec.ts',
      'apps/web/public/_redirects',
      'packages/shared/src/sync-runtime.ts',
      'packages/engine/src/matcher/compile.ts',
      'pnpm-lock.yaml',
      'package.json',
      'wrangler.toml',
      '.github/workflows/deploy.yml',
      'docs/design/source/tokens.json',
    ]) {
      expect(ciScope([file]), file).toEqual(everything);
    }
  });

  it('a single file of the web application in a mixed change runs everything', () => {
    expect(ciScope(['docs/a.md', 'apps/api/src/app.ts', 'packages/shared/src/types.ts'])).toEqual(
      everything,
    );
  });

  it('an empty list of files runs everything', () => {
    expect(ciScope([])).toEqual(everything);
  });
});

describe('the workflow', () => {
  const workflow = readFileSync(join(repoRoot, '.github/workflows/deploy.yml'), 'utf-8');
  const readScripts = (path: string): Record<string, string> => {
    const parsed: unknown = JSON.parse(readFileSync(join(repoRoot, path), 'utf-8'));
    if (typeof parsed !== 'object' || parsed === null || !('scripts' in parsed)) return {};
    const { scripts } = parsed;
    if (typeof scripts !== 'object' || scripts === null) return {};
    return Object.fromEntries(
      Object.entries(scripts).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  };

  it('runs the steps of `verify` one by one, so the steps and the script say the same', () => {
    const root = readScripts('package.json');
    const web = readScripts('apps/web/package.json');
    expect(root['verify']).toBe('pnpm run verify:quick && pnpm run e2e');
    expect(root['e2e']).toBe('pnpm -r --if-present run e2e');
    expect(web['e2e']).toBe('playwright test && playwright test -c playwright.sync.config.ts');
    expect(root['verify:static']).toBe('pnpm run "/^(lint|verify:rest)$/"');
    expect(root['verify:quick']).toBe('pnpm run "/^(lint|verify:rest|test)$/"');
    // pnpm runs the scripts that match and says nothing of a name that matches none.
    expect(root['lint']).toBe('pnpm -r --if-present run lint');
    expect(root['verify:rest']).toBe(
      'pnpm run typecheck && pnpm run format:check && pnpm run docs:check && pnpm run build && pnpm run budget',
    );
    // CI runs the unit tests by package and not by this script: a step added here must go there too.
    expect(root['test']).toBe('pnpm -r --workspace-concurrency=1 --if-present run test');
    expect(workflow).toContain('run: pnpm run verify:static\n');
    expect(workflow).toContain(
      'run: pnpm $PACKAGES --workspace-concurrency=1 --if-present run test\n',
    );
    expect(workflow).toContain('run: pnpm --filter @nekotype/web exec playwright test --shard=');
    expect(workflow).toContain('run: pnpm run e2e:sync\n');
    expect(workflow).toContain('run: pnpm run e2e:latency --shard=');
  });

  /** The text of each job, by its name. */
  const jobs = new Map(
    workflow
      .slice(workflow.indexOf('\njobs:\n'))
      .split(/\n(?= {2}[a-z][a-z0-9-]*:\n)/)
      .slice(1)
      .map((text) => [text.slice(2, text.indexOf(':')), text]),
  );

  it('leaves no part out of a job that it splits (ADR 144)', () => {
    // The unit tests: the second part is every package but the first and the root.
    expect(jobs.get('unit-1')).toContain("PACKAGES: '--filter @nekotype/web'\n");
    expect(jobs.get('unit-2')).toContain(
      "PACKAGES: '--filter !@nekotype/web --filter !nekotype'\n",
    );
    // The browser tests: part n of the name runs shard n, and the total is the number of the parts.
    for (const name of ['e2e-web', 'latency']) {
      const parts = [...jobs].filter(([job]) => job.startsWith(`${name}-`));
      expect(parts.length).toBeGreaterThan(1);
      parts.forEach(([job, text], at) => {
        expect(job).toBe(`${name}-${String(at + 1)}`);
        expect(text).toContain(`PART: ${String(at + 1)}\n`);
        if (at > 0) expect(text).toContain(`steps: *${name}-steps\n`);
      });
      expect(parts[0]?.[1]).toContain(`--shard=$PART/${String(parts.length)}\n`);
    }
    // GitHub has reported a matrix with a failed part as successful.
    expect(workflow).not.toMatch(/^ +matrix:/m);
  });

  it('starts no run for a push of Markdown files only, so it cancels no deployment', () => {
    // A run of a Markdown push to `main` deploys nothing, and it cancelled the deployment of the
    // code merged 17 s before it (#316, #317): such a push must not start one. The filter is the
    // `docsOnly` rule, and a pull request keeps every run for its checks.
    const triggers = workflow.slice(
      workflow.indexOf('\non:\n'),
      workflow.indexOf('\npermissions:'),
    );
    const push = triggers.slice(triggers.indexOf('  push:'), triggers.indexOf('  pull_request:'));
    const others = triggers.slice(triggers.indexOf('  pull_request:'));
    expect(push).toContain('branches: [main]');
    expect(push).toContain("paths-ignore: ['**.md']");
    expect(others).not.toContain('paths');
    expect(workflow).toContain('cancel-in-progress: true');
  });

  it('decides the scope from the files, and judges a push by every commit it brings', () => {
    expect(workflow).toContain('node apps/web/scripts/ci-scope.mjs "$BASE" HEAD');
    expect(workflow).toContain(
      "github.event_name == 'pull_request' && 'HEAD^1' || github.event.before",
    );
  });

  it('skips the checks of a tree only for an artifact of a run of this repository', () => {
    expect(workflow).toContain('verified-${TREE}');
    expect(workflow).toContain('.expired == false');
    expect(workflow).toContain('.workflow_run.head_repository_id == ${REPO_ID}');
    // Only a push to `main` looks for it; a pull request never skips its checks this way.
    expect(workflow).toContain(
      "if: github.event_name == 'push' && github.ref == 'refs/heads/main'",
    );
  });

  it('keeps every browser and latency step on `main` unless the tree is verified', () => {
    // On `main` the scope of the files does not apply: only a verified tree skips the tests.
    expect(workflow).toContain(
      "(github.event_name != 'pull_request' || needs.scope.outputs.web_e2e == 'true')",
    );
    expect(workflow).toContain(
      "(github.event_name != 'pull_request' || needs.scope.outputs.sync_e2e == 'true')",
    );
    expect(workflow).toContain(
      "(github.event_name != 'pull_request' || needs.scope.outputs.latency == 'true')",
    );
    expect(workflow).toContain(
      "latency: ${{ github.event_name != 'pull_request' && 'true' || steps.latency.outputs.needed || 'true' }}",
    );
  });

  it('deploys only after every check job, and a skipped one does not stop it (ADR 098)', () => {
    // Every job but itself: a job that is missing here cannot stop the deployment.
    const needs = /needs: \[(.*)\]/.exec(jobs.get('deploy') ?? '')?.[1]?.split(', ');
    expect(needs).toEqual([...jobs.keys()].filter((job) => job !== 'deploy'));
    expect(needs).toHaveLength(9);
    // The whole condition: a clause more could deploy a tree that did not pass. A job out of its
    // `timeout-minutes` is cancelled, not failed.
    const condition = /\n {4}if: >-\n([\s\S]*?)\n {4}runs-on:/.exec(jobs.get('deploy') ?? '')?.[1];
    expect(condition?.trim().replace(/\s+/g, ' ')).toBe(
      "${{ !cancelled() && (needs.scope.result == 'success' && !contains(needs.*.result, 'failure') && " +
        "!contains(needs.*.result, 'cancelled') && needs.scope.outputs.docs_only != 'true' || " +
        "github.ref != 'refs/heads/main' && (contains(needs.*.result, 'failure') || " +
        "contains(needs.*.result, 'cancelled'))) }}",
    );
  });

  it('fails the required check when another one is red, before any other step (ADR 145)', () => {
    // `main` requires `deploy` alone, and GitHub counts a skipped job as passed.
    const deploy = jobs.get('deploy') ?? '';
    const [first, ...others] = deploy
      .slice(deploy.indexOf('    steps:\n'))
      .split(/\n(?= {6}- )/)
      .slice(1);
    expect(first?.trim().split(/\n\s*/)).toEqual([
      '- name: Every check has passed',
      "if: contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled')",
      'run: |',
      'echo "::error::A check did not pass: see the red jobs of the run."',
      'exit 1',
    ]);
    // No other step runs after it: each has the `success()` GitHub adds to a condition without one.
    for (const step of others) expect(step).not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
    expect(deploy).not.toContain('continue-on-error');
  });

  it('measures the time of a pull request from the start of its `scope` (ADR 145)', () => {
    const scope = jobs.get('scope') ?? '';
    expect(scope).toContain('started: ${{ steps.started.outputs.at }}\n');
    expect(scope).toMatch(
      /\n {8}id: started\n {8}run: echo "at=\$\(date \+%s\)" >> "\$GITHUB_OUTPUT"\n/,
    );
    expect(jobs.get('deploy')).toContain('STARTED: ${{ needs.scope.outputs.started }}\n');
  });

  it('gives the traces of each browser job an artifact name of its own', () => {
    const names = [...workflow.matchAll(/name: (playwright-test-results.*)$/gm)].map(
      (match) => match[1],
    );
    expect(names).toEqual([
      'playwright-test-results-web-${{ env.PART }}',
      'playwright-test-results-sync',
      'playwright-test-results-latency-${{ env.PART }}',
    ]);
  });
});
