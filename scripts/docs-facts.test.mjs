import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkBudgets,
  checkConstants,
  checkFacts,
  checkSchema,
  checkTimeBudget,
} from './docs-facts.mjs';

/** Runs one comparison on a made-up repository: path → text. */
function run(compare, repo) {
  const errors = [];
  compare({ files: Object.keys(repo), read: (file) => repo[file], errors });
  return errors;
}

const CODE = 'packages/model/src/constants.ts';
const constants = (doc, code, file = 'docs/spec/a.md') =>
  run(checkConstants, { [file]: doc, [CODE]: code });

test('a constant is stated with its value, in any of the forms the documents use', () => {
  const code = [
    'export const MAX = 5;',
    'const SHARE = 0.9;',
    'export const CAP_MS = 10_000;',
    'export const WAIT_MS: number = 60_000;',
  ].join('\n');
  const right =
    '`MAX` = 5 kana, the `MAX` = 5th, `MAX` − 1 = 4, `MAX` (5), `SHARE` = 0.90, `CAP_MS` = 10,000, `WAIT_MS` = 1 min, `WAIT_MS` (60 s)';
  assert.deepEqual(constants(right, code), []);
  const wrong =
    '`MAX` = 6 kana, `MAX` − 1 = 5, `MAX` (50), `SHARE` = 0.95, `CAP_MS` = 10, `WAIT_MS` = 2 min, `WAIT_MS` (6 s)';
  assert.equal(constants(wrong, code).length, 7);
  assert.deepEqual(constants('\n`MAX` = 6', code), [
    `docs/spec/a.md:2: \`MAX\` = 6: MAX is 5 in ${CODE}`,
  ]);
});

test('a constant the code does not define is an error; one named without a value is not', () => {
  assert.equal(constants('`GONE` = 5', 'export const MAX = 5;').length, 1);
  assert.deepEqual(constants('`GONE` is raised, `GONE` ([ADR 061](x.md))', ''), []);
});

test('every definition of a name must agree, tests aside', () => {
  const repo = {
    'docs/spec/a.md': '`MAX` = 5',
    [CODE]: 'export const MAX = 5;',
    'packages/sim/src/a.test.ts': 'const MAX = 7;',
  };
  assert.deepEqual(run(checkConstants, repo), []);
  assert.equal(
    run(checkConstants, { ...repo, 'packages/sim/src/a.ts': 'const MAX = 7;' }).length,
    1,
  );
});

test('a definition that is not a plain number is an error, even beside one that is', () => {
  const other = 'packages/sim/src/a.ts';
  const repo = { 'docs/spec/a.md': '`MAX` = 5', [CODE]: 'export const MAX = 5;' };
  for (const text of ['const MAX = 5 as const;', 'const MAX = BASE + 1;', 'const MAX =\n  5;']) {
    const errors = run(checkConstants, { ...repo, [other]: text });
    assert.deepEqual(errors, [
      `docs/spec/a.md:1: \`MAX\` = 5: MAX is not a plain number in ${other}`,
    ]);
  }
  assert.deepEqual(constants('`PAGE` = 262,144', 'const PAGE = 256 * 1024;'), []);
});

test('the values of dated documents and of the history are not compared', () => {
  for (const file of ['docs/history/p9.md', 'docs/adr/001-a.md', 'docs/research/2026-01-01-a.md']) {
    assert.deepEqual(constants('`MAX` = 6', 'export const MAX = 5;', file), [], file);
  }
});

const SPEC_ROWS = [
  ['HTML', 'htmlGzipKb'],
  ['Initial JS (gzip)', 'initialJsGzipKb'],
  ['Initial CSS (gzip)', 'initialCssGzipKb'],
  ['Noto Sans JP (kana only)', 'fontKb'],
  ['JetBrains Mono', 'fontKb'],
  ['Golos Text', 'fontKb'],
  ['Total first load', 'totalFirstLoadKb'],
  ['Lazy route chunk (gzip)', 'lazyRouteGzipKb'],
  ['Content chunk (gzip)', 'contentGzipKb'],
  ['Kana sound file', 'kanaSoundKb'],
  ['Word sound file', 'wordSoundKb'],
  ['Sentence sound file', 'sentenceSoundKb'],
];
const ROWS = SPEC_ROWS.map(([item]) => `| ${item} | ≤ 5 KB | \`check-budget.mjs\` |`).join('\n');
const LIMITS = [...new Set(SPEC_ROWS.map(([, key]) => `  ${key}: 5,`))].join('\n');
const budgets = (rows, limits) =>
  run(checkBudgets, {
    'docs/spec/quality.md': `| Item | Budget | Checked by |\n| --- | --- | --- |\n${rows}`,
    'apps/web/scripts/check-budget.mjs': `export const BUDGETS = {\n${limits}\n};`,
  });

test('the budget table holds each limit of the script', () => {
  const planned = '| Sound | ≤ 10 KB | planned (P10): `check-budget.mjs` |';
  assert.deepEqual(budgets(`${ROWS}\n${planned}`, `  // KB\n${LIMITS}`), []);
  const spec = (from, to) => budgets(ROWS.replace(from, to), LIMITS);
  const code = (from, to) => budgets(ROWS, LIMITS.replace(from, to));
  assert.match(code('htmlGzipKb: 5', 'htmlGzipKb: 6')[0], /≤ 5 KB, but htmlGzipKb is 6 KB/);
  assert.match(code('htmlGzipKb: 5,', 'htmlGzipKb: 5 + 1,')[0], /not a plain limit/);
  assert.match(code('htmlGzipKb: 5,', 'htmlGzipKb: 6, // was htmlGzipKb: 5')[0], /is 6 KB/);
  assert.match(code('  htmlGzipKb', '  imageKb: 5,\n  htmlGzipKb')[0], /imageKb has no row/);
  assert.match(spec('≤ 5 KB', 'small')[0], /small/);
  assert.match(spec('| HTML', '| Images')[0], /BUDGET_ROWS/);
  // Three fonts share a limit, and each keeps its row.
  assert.match(spec(/\| Golos.*\n/, '')[0], /no row "Golos Text"/);
});

test('the time budget of the checks is one number in the spec and the workflow', () => {
  const time = (row, step) =>
    run(checkTimeBudget, {
      'docs/spec/quality.md': row,
      '.github/workflows/deploy.yml': `        env:\n          ${step}\n`,
    });
  const row = '| Checks of a pull request, from `scope` | ≤ 240 s   | `deploy.yml` |';
  assert.deepEqual(time(row, 'BUDGET: 240'), []);
  assert.match(time(row, 'BUDGET: 300')[0], /have 240 s, but 300 s/);
  assert.match(time(row.replace('240 s', '4 min'), 'BUDGET: 240')[0], /no row/);
  assert.match(time(row, 'LIMIT: 240')[0], /no BUDGET/);
});

const schema = (sql, migrations) =>
  run(checkSchema, {
    'docs/spec/backend.md': `## D1 schema\n\n\`\`\`sql\n${sql}\n\`\`\`\n\n## API\n\n\`\`\`sql\nSELECT ?;\n\`\`\`\n`,
    ...Object.fromEntries(
      migrations.map((text, index) => [`apps/api/migrations/000${index + 1}_a.sql`, text]),
    ),
  });
const MIGRATIONS = [
  'CREATE TABLE a (\n  id TEXT PRIMARY KEY, -- the key\n  old TEXT,\n  n INTEGER NOT NULL\n);\nCREATE TABLE b (id TEXT);',
  'ALTER TABLE a DROP COLUMN old;\nDROP TABLE b;\nCREATE INDEX a_n ON a(n);',
];

test('the schema of the spec is what all the migrations leave', () => {
  const table = 'CREATE TABLE a (id TEXT PRIMARY KEY, n INTEGER NOT NULL); -- comment';
  const index = 'CREATE INDEX a_n ON a (n);';
  assert.deepEqual(schema(`${table}\n${index}`, MIGRATIONS), []);
  assert.match(schema(table, MIGRATIONS)[0], /no index a_n/);
  assert.match(
    schema(`${table}\n${index}\nCREATE TABLE b (id TEXT);`, MIGRATIONS)[0],
    /table b is not in/,
  );
  assert.match(
    schema(`${table.replace(' NOT NULL', '')}\n${index}`, MIGRATIONS)[0],
    /table a is .*; the migrations leave /,
  );
  assert.match(schema('CREATE TABLE a (', MIGRATIONS)[0], /does not run/);
});

test('a fact whose source has moved is an error, not a check that stops', () => {
  assert.equal(checkFacts({ files: [], read: () => '' }).length, 4);
  assert.match(budgets(ROWS, '')[0], /no limits found/);
});
