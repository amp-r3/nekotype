import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blocksOf,
  checkDocs,
  classOf,
  pathMatcher,
  statusKeyword,
  statusOf,
  unpaddedBytes,
} from './docs-rules.mjs';

/** Runs the check on a made-up repository: path → text. */
function check(repo, { only, debt } = {}) {
  const files = Object.keys(repo);
  return checkDocs({
    files,
    read: (file) => repo[file],
    exists: (path) => files.some((file) => file === path || file.startsWith(`${path}/`)),
    only,
    debt,
  });
}
const row = (number, file, status) => `| [${number}](${file}) | Title | data | ${status} |`;
// Put together here, so that the check does not read it as a reference in this file.
const plan = (number) => ['p', number, '-plan', '.md'].join('');

test('classes follow the table of docs/README.md', () => {
  assert.equal(classOf('docs/spec/engine.md'), 'maintained');
  assert.equal(classOf('docs/history/budgets.md'), 'maintained');
  assert.equal(classOf('docs/adr/README.md'), 'log');
  assert.equal(classOf('docs/research/2026-01-01-x.md'), 'dated');
  assert.equal(classOf('docs/reports/2026-01-01-x.md'), 'dated');
  for (const folder of ['research', 'reports', 'archive']) {
    assert.equal(classOf(`docs/${folder}/README.md`), 'maintained');
  }
  assert.equal(classOf(`docs/archive/${plan(5)}`), 'archived');
  assert.equal(classOf(plan(16)), 'archived');
  assert.equal(classOf('packages/content/audit-words.md'), 'generated');
  assert.equal(classOf('docs/design/source/README.md'), null);
});

test('a missing file and a missing anchor are errors, a link inside code is not', () => {
  const { errors } = check({
    'a.md': '[x](b.md#one) [y](b.md#two) [z](c.md) `[q](d.md)`\n\n```\n[w](e.md)\n```\n',
    'b.md': '# One\n',
  });
  assert.deepEqual(errors, [
    'a.md:1: b.md#two: no heading for #two in b.md',
    'a.md:1: c.md: no such file',
  ]);
});

test('AGENTS.md has a line limit', () => {
  assert.equal(check({ 'AGENTS.md': 'x\n'.repeat(100) }).errors.length, 0);
  assert.equal(check({ 'AGENTS.md': 'x\n'.repeat(101) }).errors.length, 1);
});

test('the size leaves out the padding of tables, not of code', () => {
  const tight = '| a | b |\n| --- | --- |\n| c | d |\n';
  const padded = '| a      | b   |\n| ------ | --- |\n| c      | d   |\n';
  assert.equal(unpaddedBytes(padded), Buffer.byteLength(tight));
  const code = `\`\`\`\n${padded}\`\`\`\n`;
  assert.equal(unpaddedBytes(code), Buffer.byteLength(code));
});

test('code markup hides no prose after it', () => {
  const broken = '[x](gone.md)';
  const errorsIn = (text) => check({ 'a.md': text }).errors.length;
  assert.equal(errorsIn(`\`\`\`pnpm test\`\`\`\n\n${broken}`), 1);
  assert.equal(errorsIn(`\`\`\`\n\`\`\`js\n${broken}\n\`\`\`\n\n${broken}`), 1);
  const wrapped = `Run \`pnpm\nfoo\` ${'word '.repeat(300)} \`x\``;
  assert.ok(blocksOf(wrapped)[0].length > 1500);
});

test('a block joins its wrapped lines and ends at the next item, row, heading or blank line', () => {
  const text = [
    'one',
    'two',
    '- item',
    '  wrapped',
    '- next',
    '',
    '## Heading',
    '| head | b |',
    '| ---- | - |',
    '| cell \\| same | `code` |',
  ].join('\n');
  assert.deepEqual(
    blocksOf(text).map(({ kind, line, text: block }) => [kind, line, block]),
    [
      ['paragraph', 1, 'one two'],
      ['list item', 3, '- item wrapped'],
      ['list item', 5, '- next'],
      ['table cell', 8, 'head'],
      ['table cell', 8, 'b'],
      ['table cell', 10, 'cell \\| same'],
      ['table cell', 10, '``'],
    ],
  );
});

const LONG = `${'word '.repeat(150)}\n${'word '.repeat(150)}\n`;
/** A file of `bytes` bytes with no long block. */
const sized = (bytes) => 'word\n\n'.repeat(Math.ceil(bytes / 6)).slice(0, bytes);

test('a size or a long block over the limit is an error in a maintained document only', () => {
  const { errors, warnings } = check({
    'docs/guides/README.md': sized(20 * 1024),
    'docs/guides/big.md': sized(20 * 1024 + 1),
    'docs/guides/x.md': LONG,
    'docs/research/README.md': '[x](x.md)',
    'docs/research/x.md': LONG + sized(30 * 1024),
  });
  assert.deepEqual(warnings, []);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /^docs\/guides\/big\.md: 20481 bytes/);
  assert.match(errors[1], /^docs\/guides\/x\.md:1: a paragraph of 1\d{3} characters/);
});

test('a listed file passes only with the figures of the list', () => {
  const repo = { 'a.md': `${LONG}\n${sized(21_000)}` };
  const bytes = repo['a.md'].length;
  const errorsWith = (entry) => check(repo, { debt: { 'a.md': entry } }).errors;

  assert.deepEqual(errorsWith({ bytes, longBlocks: 1 }), []);
  assert.match(errorsWith({ bytes: bytes - 1, longBlocks: 1 })[0], /^a\.md: bytes \d+, over the/);
  assert.match(errorsWith({ bytes, longBlocks: 0 })[0], /^a\.md: longBlocks 1 \(lines 1\), over/);
  assert.deepEqual(errorsWith({ bytes: bytes + 1, longBlocks: 2 }), [
    `scripts/docs-debt.json: a.md: lower bytes to ${bytes}`,
    'scripts/docs-debt.json: a.md: lower longBlocks to 1',
  ]);
  // A figure that is missing or not a number never passes.
  assert.equal(errorsWith({}).length, 2);
  assert.equal(errorsWith({ bytes: String(bytes), longBlocks: 1 }).length, 1);
});

test('a listed file under one limit owes nothing there', () => {
  const debt = { 'a.md': { bytes: 0, longBlocks: 1 } };
  assert.deepEqual(check({ 'a.md': LONG }, { debt }).errors, []);
  assert.deepEqual(check({ 'a.md': LONG + sized(5000) }, { debt }).errors, []);
});

test('an entry leaves the list with its last breach or with its file', () => {
  const entry = { bytes: 30_000, longBlocks: 0 };
  const debt = { 'a.md': entry, 'gone.md': entry, 'docs/reports/x.md': entry };
  const repo = { 'a.md': 'short', 'docs/reports/x.md': '' };
  assert.deepEqual(check(repo, { debt }).errors, [
    'scripts/docs-debt.json: a.md is within the limits now: remove its entry',
    'scripts/docs-debt.json: gone.md is not a maintained document: remove its entry',
    'scripts/docs-debt.json: docs/reports/x.md is not a maintained document: remove its entry',
  ]);
  assert.equal(check(repo, { debt, only: ['a.md'] }).errors.length, 1);
});

test('the keyword of a Status', () => {
  for (const [status, keyword] of [
    ['In force.', 'in force'],
    ['In force. Amends [ADR 059](x.md). Supersedes [ADR 010](y.md).', 'in force'],
    ['In force until the release, then superseded by a new ADR', 'in force'],
    ['In force. Amended by [ADR 061](x.md): one key.', 'amended'],
    ['In force; point 3 is narrowed by [ADR 097](x.md)', 'amended'],
    ['In force. Point 4 superseded by [ADR 135](x.md).', 'amended'],
    ['In force; point 4 superseded by 135', 'amended'],
    ['In force; pass line replaced by 082', 'amended'],
    ['Superseded', 'superseded'],
    ['Partially superseded by the spec', 'superseded'],
    ['In force until P7; superseded by 100', 'superseded'],
    ['Amended by [ADR 028](x.md): a. Superseded by [ADR 058](y.md).', 'superseded'],
  ]) {
    assert.equal(statusKeyword(status), keyword, status);
  }
});

test('a Status item is read with its wrapped lines, wherever it stands', () => {
  assert.equal(
    statusOf('# T\n\n- **Status:** In force.\n  Amended by x.\n- **Context:** Superseded.\n'),
    'In force.   Amended by x.',
  );
  assert.equal(statusOf('# T\n\n- **Context:** c\n'), 'In force.');
});

test('every ADR has one row with its Status', () => {
  const { errors } = check({
    'docs/adr/README.md': [
      row('001', '001-a.md', 'In force'),
      row('002', '002-b.md', 'In force'),
      row('003', '003-c.md', 'In force'),
      row('003', '003-c.md', 'In force'),
      row('009', '004-d.md', 'In force'),
    ].join('\n'),
    'docs/adr/001-a.md': '- **Status:** In force.',
    'docs/adr/002-b.md': '- **Status:** Superseded by x.',
    'docs/adr/003-c.md': '- **Status:** In force.\n- **Status:** In force.',
    'docs/adr/004-d.md': '',
    'docs/adr/005-e.md': '',
  });
  assert.equal(errors.length, 5);
  assert.match(errors[0], /a second row for docs\/adr\/003-c\.md/);
  assert.match(errors[1], /row 009 links docs\/adr\/004-d\.md/);
  assert.match(errors[2], /"In force" reads as in force.*002-b\.md as superseded/);
  assert.match(errors[3], /003-c\.md: 2 Status lines/);
  assert.match(errors[4], /005-e\.md: no row/);
});

test('an ADR has its own number, a regular name and, from 133 on, a Status', () => {
  const { errors } = check({
    'docs/adr/README.md': [
      row('132', '132-a.md', 'In force'),
      row('132', '132-b.md', 'In force'),
      row('133', '133-c.md', 'In force'),
    ].join('\n'),
    'docs/adr/0139-x.md': '',
    'docs/adr/132-a.md': '',
    'docs/adr/132-b.md': '',
    'docs/adr/133-c.md': '',
  });
  assert.deepEqual(errors, [
    'docs/adr/0139-x.md: not named NNN-short-title.md',
    'docs/adr/132-b.md: the number 132 is taken by docs/adr/132-a.md',
    'docs/adr/133-c.md: no Status line',
  ]);
});

test('a missing index and a file missing from an index are errors', () => {
  const { errors } = check({
    'docs/guides/only.md': '',
    'docs/history/README.md': '[a](a.md)',
    'docs/history/a.md': '',
    'docs/history/b.md': '',
    'docs/reports/a.md': '',
    'docs/reports/b.md': '',
    'docs/research/README.md': '[a](a.md)',
    'docs/research/a.md': '',
    'docs/research/b.md': '',
    'docs/research/sub/c.md': '',
  });
  assert.deepEqual(errors, [
    'docs/reports/: 2 files and no README.md',
    'docs/history/b.md: not linked from docs/history/README.md',
    'docs/research/b.md: not linked from docs/research/README.md',
    'docs/research/sub/c.md: not linked from docs/research/README.md',
  ]);
});

test('which backticked tokens are paths, and which of them exist', () => {
  const { isPath, exists } = pathMatcher([
    '.github/workflows/deploy.yml',
    'apps/web/src/pages/learn/model/log.ts',
    'apps/web/src/assets/Golos-400.woff2',
    'packages/shared/src/runtime.ts',
  ]);
  for (const path of [
    'apps/web/src/pages/learn/model/log.ts',
    'model/log.ts',
    'pages/learn',
    'learn/model/',
    'shared/runtime',
    'assets/Golos-*.woff2',
    '.github/workflows/',
  ]) {
    assert.ok(isPath(path) && exists(path), path);
  }
  for (const path of [
    'model/gone.ts',
    'gone/',
    'apps/gone',
    'odel/log.ts',
    'assets/Inter-*.woff2',
  ]) {
    assert.ok(isPath(path) && !exists(path), path);
  }
  for (const token of [
    '/about',
    '@nekotype/shared/runtime',
    'https://x.dev/a.md',
    'x.dev/a/',
    'origin/main',
    '1/5',
    'apps/web/src/<slice>/',
    'docs/...',
    'log.ts',
  ]) {
    assert.ok(!isPath(token), token);
  }
});

test('a path that names nothing is an error in a maintained document only', () => {
  const text = 'See `src/gone.ts:12,14` and `src/here.ts:1,2`.\n\n`src/next.ts`, planned (P15).';
  const { errors } = check({
    'README.md': text,
    'docs/reports/x.md': text,
    'src/here.ts': '',
  });
  assert.deepEqual(errors, ['README.md:1: `src/gone.ts:12,14`: no such path in the repository']);
});

test('a plan is named by the path where it is now', () => {
  const moved = plan(5);
  const { warnings } = check({
    [plan(16)]: moved,
    [`docs/archive/${moved}`]: '',
    'README.md': `${moved}, ${plan(16)} and docs/archive/${moved}`,
    'apps/api/migrations/0001_init.sql': moved,
    'apps/bench/README.md': `../../docs/archive/${moved}`,
    'apps/web/a.ts': `// ${moved}, D3`,
    'apps/web/image.png': null,
  });
  assert.deepEqual(warnings, [
    `README.md:1: ${moved}: no such file; name the plan by its path`,
    `apps/web/a.ts:1: ${moved}: no such file; name the plan by its path`,
  ]);
});

test('with files listed, only those are checked', () => {
  const repo = { 'a.md': '[x](gone.md)', 'b.md': '[x](gone.md)', 'docs/adr/001-a.md': '' };
  const { documents, errors } = check(repo, { only: ['a.md'] });
  assert.deepEqual(documents, ['a.md']);
  assert.equal(errors.length, 1);
});
