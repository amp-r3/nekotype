// The facts that the spec states and the code holds, compared by `docs:check`: the constants, the
// size budgets and the D1 schema (docs/README.md, "The check"). A unit test could not do it: none
// runs on a pull request that changes only Markdown (ADR 097).
import { DatabaseSync } from 'node:sqlite';
import { classOf, proseLines } from './docs-rules.mjs';

const BUDGET_SPEC = 'docs/spec/quality.md';
const BUDGET_CODE = 'apps/web/scripts/check-budget.mjs';
const WORKFLOW = '.github/workflows/deploy.yml';
const SCHEMA_SPEC = 'docs/spec/backend.md';
const MIGRATION = /^apps\/api\/migrations\/\d{4}_[^/]+\.sql$/;

// The rows of the budget table that `check-budget.mjs` checks, by the start of their first cell.
const BUDGET_ROWS = new Map([
  ['HTML', 'htmlGzipKb'],
  ['Initial JS', 'initialJsGzipKb'],
  ['Initial CSS', 'initialCssGzipKb'],
  ['Noto Sans JP', 'fontKb'],
  ['JetBrains Mono', 'fontKb'],
  ['Golos Text', 'fontKb'],
  ['Total first load', 'totalFirstLoadKb'],
  ['Lazy route chunk', 'lazyRouteGzipKb'],
  ['Content chunk', 'contentGzipKb'],
  ['Kana sound file', 'kanaSoundKb'],
  ['Word sound file', 'wordSoundKb'],
  ['Sentence sound file', 'sentenceSoundKb'],
]);

const SOURCE = /^(apps|packages)\/.*\.([cm]?[jt]s|tsx)$/;
const TEST = /\.(test|spec)\.\w+$|\/e2e\//;
const DEFINITION = /^(?:export )?const ([A-Z][A-Z0-9_]*)(?:: [^=\n]+)? =(.*)$/gm;
// A number or a product of numbers: `10_000;`, `256 * 1024;`.
const PLAIN = /^ (-?[\d_.]+(?: \* [\d_.]+)*);/;
// `NAME` = 5, `NAME` − 1 = 3, `NAME` = 10,000, `NAME` = 1 min, `NAME` (60 s).
const NUMBER = String.raw`(\d+(?:,\d{3})*(?:\.\d+)?)(?: (ms|s|min|h)\b)?`;
const STATED = new RegExp(
  String.raw`\`([A-Z][A-Z0-9_]*)\`(?:(?: [−-] (\d+))? = ${NUMBER}| \(${NUMBER}\))`,
  'g',
);
const UNIT_MS = { ms: 1, s: 1000, min: 60_000, h: 3_600_000 };

/** The value of a definition, or `null` when it is not a plain number. */
function valueOf(definition) {
  const product = PLAIN.exec(definition)?.[1];
  if (product === undefined) return null;
  return product
    .replaceAll('_', '')
    .split(' * ')
    .reduce((value, factor) => value * Number(factor), 1);
}

/** A constant that a maintained document names with its value has that value in the code. */
export function checkConstants({ files, read, errors }) {
  const defined = new Map();
  for (const file of files) {
    if (!SOURCE.test(file) || TEST.test(file)) continue;
    for (const [, name, value] of (read(file) ?? '').matchAll(DEFINITION)) {
      const known = defined.get(name) ?? [];
      defined.set(name, [...known, { file, value: valueOf(value) }]);
    }
  }
  for (const file of files) {
    if (!file.endsWith('.md') || classOf(file) !== 'maintained') continue;
    // What was true when a phase closed.
    if (file.startsWith('docs/history/')) continue;
    proseLines(read(file) ?? '', true).forEach((line, index) => {
      for (const match of line.matchAll(STATED)) {
        const [text, name, minus = '0'] = match;
        const number = match[3] ?? match[5];
        const unit = match[4] ?? match[6];
        const scale = unit !== undefined && name.endsWith('_MS') ? UNIT_MS[unit] : 1;
        const stated = Number(number.replaceAll(',', '')) * scale;
        const where = `${file}:${index + 1}: ${text}`;
        const definitions = defined.get(name);
        if (definitions === undefined) {
          errors.push(`${where}: no constant of that name in the code`);
          continue;
        }
        for (const definition of definitions) {
          if (definition.value === null) {
            errors.push(`${where}: ${name} is not a plain number in ${definition.file}`);
          } else if (Math.abs(definition.value - Number(minus) - stated) > 1e-9) {
            errors.push(`${where}: ${name} is ${definition.value} in ${definition.file}`);
          }
        }
      }
    });
  }
}

/** The budget table of the spec holds the limits of `check-budget.mjs`, each of them. */
export function checkBudgets({ files, read, errors }) {
  for (const file of [BUDGET_SPEC, BUDGET_CODE]) {
    if (files.includes(file)) continue;
    errors.push(`${file}: missing, the budgets are not compared (scripts/docs-facts.mjs)`);
    return;
  }
  const block = /export const BUDGETS = \{([^}]*)\}/.exec(read(BUDGET_CODE))?.[1] ?? '';
  const limits = new Map();
  for (const line of block.split('\n').map((text) => text.trim())) {
    if (line === '' || line.startsWith('//')) continue;
    const [, key, value] = /^(\w+): ([\d.]+),(?:\s*\/\/.*)?$/.exec(line) ?? [];
    if (key === undefined) errors.push(`${BUDGET_CODE}: not a plain limit: ${line}`);
    else limits.set(key, Number(value));
  }
  if (limits.size === 0) errors.push(`${BUDGET_CODE}: no limits found in BUDGETS`);
  const stated = new Set();
  proseLines(read(BUDGET_SPEC), true).forEach((line, index) => {
    const [, item, budget, checkedBy] = line.split('|').map((cell) => cell.trim());
    if (checkedBy !== '`check-budget.mjs`') return;
    const where = `${BUDGET_SPEC}:${index + 1}: ${item}`;
    const [start, key] = [...BUDGET_ROWS].find(([prefix]) => item.startsWith(prefix)) ?? [];
    if (start === undefined) {
      errors.push(`${where}: add the row to BUDGET_ROWS of scripts/docs-facts.mjs`);
      return;
    }
    stated.add(start);
    const limit = /^≤ ([\d.]+) KB$/.exec(budget)?.[1];
    if (limit === undefined || Number(limit) !== limits.get(key)) {
      errors.push(`${where}: ${budget}, but ${key} is ${limits.get(key)} KB in ${BUDGET_CODE}`);
    }
  });
  for (const start of BUDGET_ROWS.keys()) {
    if (stated.has(start)) continue;
    errors.push(`${BUDGET_SPEC}: no row "${start}" checked by \`check-budget.mjs\` alone`);
  }
  const known = new Set(BUDGET_ROWS.values());
  for (const key of limits.keys()) {
    if (!known.has(key)) errors.push(`${BUDGET_CODE}: ${key} has no row in ${BUDGET_SPEC}`);
  }
}

/** The time budget of the checks is one number in the spec and in the workflow that measures it. */
export function checkTimeBudget({ files, read, errors }) {
  const numberIn = (file, pattern) =>
    files.includes(file) ? pattern.exec(read(file))?.[1] : undefined;
  const stated = numberIn(BUDGET_SPEC, /^\| Checks of a pull request[^|]*\| ≤ (\d+) s +\|/m);
  const measured = numberIn(WORKFLOW, /^ +BUDGET: (\d+)$/m);
  if (stated === undefined) errors.push(`${BUDGET_SPEC}: no row "Checks of a pull request" in s`);
  if (measured === undefined) errors.push(`${WORKFLOW}: no BUDGET of the time of the checks`);
  if (stated !== undefined && measured !== undefined && stated !== measured) {
    errors.push(`${BUDGET_SPEC}: the checks have ${stated} s, but ${measured} s in ${WORKFLOW}`);
  }
}

/** The tables and indexes that SQL statements leave: name → definition without its layout. */
function schemaOf(statements) {
  const database = new DatabaseSync(':memory:');
  try {
    for (const sql of statements) database.exec(sql);
    const rows = database
      .prepare('SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL')
      .all();
    return new Map(
      rows.map(({ type, name, sql }) => [
        `${type} ${name}`,
        sql
          .replace(/--.*$/gm, '')
          .replace(/"/g, '')
          .replace(/\s+/g, ' ')
          .replace(/ ?([(),]) ?/g, '$1'),
      ]),
    );
  } finally {
    database.close();
  }
}

/** Other sections may show queries. */
const schemaSection = (text) =>
  /^## D1 schema\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1] ?? '';

/** The schema in the spec is the one that all the migrations leave. */
export function checkSchema({ files, read, errors }) {
  const migrations = files.filter((file) => MIGRATION.test(file)).sort();
  const blocks = files.includes(SCHEMA_SPEC)
    ? [...schemaSection(read(SCHEMA_SPEC)).matchAll(/^```sql\n([\s\S]*?)^```$/gm)].map(
        ([, sql]) => sql,
      )
    : [];
  if (migrations.length === 0 || blocks.length === 0) {
    errors.push(
      `${SCHEMA_SPEC}: no SQL block or no migrations, the D1 schema is not compared (scripts/docs-facts.mjs)`,
    );
    return;
  }
  let inSpec;
  let inCode;
  try {
    inSpec = schemaOf(blocks);
  } catch (error) {
    errors.push(`${SCHEMA_SPEC}: the SQL of the schema does not run: ${error.message}`);
    return;
  }
  try {
    inCode = schemaOf(migrations.map(read));
  } catch (error) {
    errors.push(`apps/api/migrations: the migrations do not run: ${error.message}`);
    return;
  }
  for (const name of new Set([...inSpec.keys(), ...inCode.keys()])) {
    const spec = inSpec.get(name);
    const code = inCode.get(name);
    if (spec === code) continue;
    if (spec === undefined) errors.push(`${SCHEMA_SPEC}: no ${name}, which the migrations create`);
    else if (code === undefined) errors.push(`${SCHEMA_SPEC}: ${name} is not in the migrations`);
    else errors.push(`${SCHEMA_SPEC}: ${name} is ${spec}; the migrations leave ${code}`);
  }
}

/** Compares the facts; `files` and `read` are those of `checkDocs`. Returns the errors. */
export function checkFacts({ files, read }) {
  const errors = [];
  checkConstants({ files, read, errors });
  checkBudgets({ files, read, errors });
  checkTimeBudget({ files, read, errors });
  checkSchema({ files, read, errors });
  return errors;
}
