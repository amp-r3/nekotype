// The rules of `docs:check` as functions of a set of files, so that the tests run them on small
// made-up repositories. The rules themselves are in docs/README.md, "Conventions"; the command is
// `check-docs.mjs`.
import { posix } from 'node:path';

const { dirname, join, normalize } = posix;

export const MAX_FILE_BYTES = 20 * 1024;
export const MAX_BLOCK_CHARS = 1000;
export const DEBT_FILE = 'scripts/docs-debt.json';
// Agent instructions are loaded into every agent session: keep them short (ADR 105).
export const MAX_AGENT_LINES = 100;
const AGENT_FILE = /(^|\/)(AGENTS|CLAUDE)\.md$/;

const ADR_INDEX = 'docs/adr/README.md';
// Older entries may have no Status line (docs/adr/README.md).
const STATUS_REQUIRED_FROM = 133;
const ADR_FILE = /^docs\/adr\/(\d{3})-[^/]+\.md$/;
// Every file of these folders is linked from the folder's index.
const INDEXED = ['docs/research/', 'docs/reports/', 'docs/archive/'];

const PLAN = /[\w./-]*\bp\d+-plan\.md\b/g;
// Applied migrations are never edited, comments included.
const APPLIED = 'apps/api/migrations/';

// Paths that a maintained document may name although no tracked file has them. Add one only for a
// path that is missing on purpose; a file that moved is a reference to fix.
const PATH_EXCEPTIONS = [
  // Made on the machine and ignored by git.
  /(^|\/)(dist|node_modules|coverage|test-results|playwright-report|\.cache|\.wrangler|font-src|[\w-]+\.local)(\/|$)/,
  // Planned: the documentation audit, step 6, and the sounds of P10.
  /^(docs\/)?history\//,
  /^apps\/web\/src\/shared\/lib\/audio$/,
  // The example of a recipe (docs/architecture/input.md).
  /^apps\/web\/src\/pages\/learn\/ui\/touch-keyboard\.tsx$/,
  // Files of the design system's artifact (docs/design/workflow.md).
  /^(project|screens|Screen\*)\//,
  // Removed, and named as removed.
  /^pages\/stats$/,
  /^scripts\/p9-jmdict\.py$/,
];
// A line that says so may name a file that does not exist yet (docs/README.md, "Content").
const PLANNED = /\bplanned \((P\d|audit)/i;
// `<name>`, `NNNN`, `pN` and `...` stand for any name: the path is an example.
const PLACEHOLDER = /[<>{}$]|\.\.\.|NNN|\bpN\b/;
const FILE_EXTENSION = /\.(md|[cm]?[jt]sx?|json|css|html|toml|ya?ml|sql|py|sh|svg|woff2)$/;

/** The class of a Markdown file (docs/README.md, "Classes of documents"); `null`: not checked. */
export function classOf(file) {
  if (file.startsWith('docs/design/source/')) return null;
  if (file.startsWith('docs/adr/')) return 'log';
  // The index of a folder of dated files changes with every new one.
  if (INDEXED.some((folder) => file === `${folder}README.md`)) return 'maintained';
  if (file.startsWith('docs/research/') || file.startsWith('docs/reports/')) return 'dated';
  if (file.startsWith('docs/archive/') || /^p\d+-plan\.md$/.test(file)) return 'archived';
  if (/^packages\/content\/audit-[^/]+\.md$/.test(file)) return 'generated';
  return 'maintained';
}

const emptyInlineCode = (text) => text.replace(/`[^`]*`/g, '``');

/** Text outside fenced code blocks, line by line; inline code is emptied unless kept. */
export function proseLines(text, keepInlineCode = false) {
  let fence = null;
  return text.split('\n').map((line) => {
    const [, mark, rest] = /^\s*(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (fence !== null) {
      // Only a bare mark closes a block: "```js" inside one is its text.
      if (mark?.startsWith(fence) && rest.trim() === '') fence = null;
      return '';
    }
    // "```code```" on one line is inline code and opens nothing.
    if (mark !== undefined && !(mark.startsWith('`') && rest.includes('`'))) {
      fence = mark;
      return '';
    }
    return keepInlineCode ? line : emptyInlineCode(line);
  });
}

/** GitHub's heading anchors: lower case, punctuation removed, spaces as hyphens, repeats numbered. */
export function anchorsOf(text) {
  const anchors = new Set();
  const seen = new Map();
  for (const line of proseLines(text, true)) {
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const title = heading[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    const base = title
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  return anchors;
}

const isTableRow = (line) => line.trimStart().startsWith('|');
const cellsOf = (row) =>
  row
    .trim()
    .replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());
const isSeparator = (cells) => cells.every((cell) => /^:?-+:?$/.test(cell));

/** The size of a file without the padding that Prettier adds to its tables. */
export function unpaddedBytes(text) {
  const prose = proseLines(text, true);
  const lines = text.split('\n').map((line, index) => {
    if (!isTableRow(prose[index])) return line;
    const cells = cellsOf(line);
    const content = isSeparator(cells) ? cells.map((cell) => cell.replace(/-+/, '---')) : cells;
    return `| ${content.join(' | ')} |`;
  });
  return Buffer.byteLength(lines.join('\n'));
}

/**
 * The paragraphs, list items and table cells of a file with their first line and length. The lines
 * of a block are joined, so that a hard wrap hides nothing. The text of inline code is not counted.
 */
export function blocksOf(text) {
  const blocks = [];
  // Inline code is emptied after the lines are joined: a hard wrap may fall inside it.
  const add = (block) => {
    const content = emptyInlineCode(block.text);
    blocks.push({ ...block, text: content, length: content.length });
  };
  let open = null;
  const close = () => {
    if (open !== null) add(open);
    open = null;
  };
  proseLines(text, true).forEach((raw, index) => {
    const line = raw.replace(/^\s*(>\s?)+/, '').trim();
    if (isTableRow(line)) {
      close();
      const cells = cellsOf(line);
      if (isSeparator(cells)) return;
      for (const cell of cells) {
        add({ kind: 'table cell', line: index + 1, text: cell });
      }
      return;
    }
    if (line === '' || /^#{1,6}\s/.test(line)) {
      close();
      return;
    }
    const isItem = /^([-*+]|\d+[.)])\s/.test(line);
    if (isItem) close();
    if (open === null) {
      open = { kind: isItem ? 'list item' : 'paragraph', line: index + 1, text: line };
    } else open.text += ` ${line}`;
  });
  close();
  return blocks;
}

/**
 * `superseded`, `amended` or `in force`, from a Status line or a row of the index. "Superseded"
 * counts only where a clause starts with it: "Point 4 superseded by ADR 135" amends the decision.
 */
export function statusKeyword(status) {
  if (/(^|[.;:]\s+)(partially )?superseded\b/i.test(status)) return 'superseded';
  if (/\b(amended|narrowed|superseded by (\[|(ADR )?\d)|replaced by)/i.test(status))
    return 'amended';
  return 'in force';
}

const STATUS_LINE = /^\s*-?\s*\*\*Status:?\*\*:?\s*/;

/** The Status item of an ADR with its wrapped lines; an old ADR without one is in force. */
export function statusOf(text) {
  const lines = proseLines(text, true);
  const start = lines.findIndex((line) => STATUS_LINE.test(line));
  if (start === -1) return 'In force.';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^(- \*\*|#)/.test(line));
  const item = [lines[start], ...(end === -1 ? rest : rest.slice(0, end))].join(' ');
  return item.replace(STATUS_LINE, '').trim();
}

/** The relative links of a file, with their line. */
function linksOf(text) {
  return proseLines(text).flatMap((line, index) =>
    [...line.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)]
      .map((match) => ({ target: match[1], line: index + 1 }))
      .filter(({ target }) => !/^[a-z][a-z0-9+.-]*:/i.test(target)),
  );
}

const resolveLink = (file, target) => {
  const path = target.split('#')[0];
  return path === '' ? file : normalize(join(dirname(file), decodeURI(path)));
};

/**
 * Whether a backticked path names a tracked file or folder. Documents shorten paths (`ui/home/`,
 * `model/log.ts`), so a path matches from any folder, with or without `src/` and the extension
 * (`shared/runtime` is `packages/shared/src/runtime.ts`); `*` stands for a part of a name.
 */
export function pathMatcher(files) {
  const paths = new Set();
  for (const file of files) {
    for (let path = file; path !== '.'; path = dirname(path)) paths.add(path);
  }
  const suffixes = new Set();
  const folders = new Set();
  for (const path of paths) {
    path
      .split('/')
      .slice(0, -1)
      .forEach((folder) => folders.add(folder));
    const stem = path.replace(/(?<=[^/])\.\w+$/, '');
    for (const form of new Set([
      path,
      stem,
      path.replace('/src/', '/'),
      stem.replace('/src/', '/'),
    ])) {
      const parts = form.split('/');
      parts.forEach((_, index) => suffixes.add(parts.slice(index).join('/')));
    }
  }
  return {
    /** A path of the repository, not a route, a package name, a URL or a fraction. */
    isPath: (token) =>
      /^[\w.*-]+\//.test(token) &&
      !/^\.\.?\//.test(token) &&
      // A host: `tanos.co.uk/…`.
      !/^[\w-]+(\.[\w-]+)+\//.test(token) &&
      !PLACEHOLDER.test(token) &&
      (FILE_EXTENSION.test(token) || token.endsWith('/') || folders.has(token.split('/')[0])),
    exists: (token) => {
      const path = token.replace(/\/$/, '');
      if (!path.includes('*')) return suffixes.has(path);
      const pattern = path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '[^/]*');
      const regex = new RegExp(`^${pattern}$`);
      return [...suffixes].some((suffix) => regex.test(suffix));
    },
  };
}

function checkLinks({ file, text, exists, anchorsIn, errors }) {
  for (const { target, line } of linksOf(text)) {
    const where = `${file}:${line}`;
    const resolved = resolveLink(file, target);
    const anchor = target.split('#')[1];
    if (!exists(resolved)) {
      errors.push(`${where}: ${target}: no such file`);
    } else if (anchor && resolved.endsWith('.md')) {
      if (!anchorsIn(resolved).has(decodeURIComponent(anchor).toLowerCase())) {
        errors.push(`${where}: ${target}: no heading for #${anchor} in ${resolved}`);
      }
    }
  }
}

/**
 * The limits of a maintained file. `allowed` is its entry in `scripts/docs-debt.json`, the files that
 * broke them when the check began to fail. A listed figure must be what the file measures now, so a
 * listed file gets worse only together with a raised figure, which the review rejects.
 */
function checkSize({ file, text, allowed, errors }) {
  const bytes = unpaddedBytes(text);
  const long = blocksOf(text).filter((block) => block.length > MAX_BLOCK_CHARS);
  // A file within a limit owes nothing there, and may grow up to it.
  const owed = { bytes: bytes > MAX_FILE_BYTES ? bytes : 0, longBlocks: long.length };

  if (allowed === undefined) {
    if (owed.bytes > 0) {
      errors.push(
        `${file}: ${bytes} bytes, the limit is ${MAX_FILE_BYTES}: split it by topic and update the index`,
      );
    }
    for (const { kind, line, length } of long) {
      errors.push(
        `${file}:${line}: a ${kind} of ${length} characters, the limit is ${MAX_BLOCK_CHARS}: shorten it or split it into a list`,
      );
    }
    return;
  }
  if (owed.bytes === 0 && owed.longBlocks === 0) {
    errors.push(`${DEBT_FILE}: ${file} is within the limits now: remove its entry`);
    return;
  }
  for (const key of ['bytes', 'longBlocks']) {
    if (owed[key] === allowed[key]) continue;
    if (owed[key] > allowed[key]) {
      const where =
        key === 'longBlocks' ? ` (lines ${long.map(({ line }) => line).join(', ')})` : '';
      errors.push(
        `${file}: ${key} ${owed[key]}${where}, over the ${allowed[key]} in ${DEBT_FILE}: a listed file does not get worse; shorten it or split it first`,
      );
    } else errors.push(`${DEBT_FILE}: ${file}: lower ${key} to ${owed[key]}`);
  }
}

/** An entry of the list for a file that is gone or that has no limits. */
function checkDebtFiles({ debt, documents, errors }) {
  for (const file of Object.keys(debt)) {
    if (!documents.includes(file) || classOf(file) !== 'maintained') {
      errors.push(`${DEBT_FILE}: ${file} is not a maintained document: remove its entry`);
    }
  }
}

function checkPaths({ file, text, matcher, errors }) {
  proseLines(text, true).forEach((line, index) => {
    if (PLANNED.test(line)) return;
    for (const [, code] of line.matchAll(/`([^`\s]+)`/g)) {
      const token = code.replace(/(:\d+(-\d+)?(,\d+(-\d+)?)*|#.*)$/, '');
      if (!matcher.isPath(token) || matcher.exists(token)) continue;
      if (PATH_EXCEPTIONS.some((exception) => exception.test(token))) continue;
      errors.push(`${file}:${index + 1}: \`${code}\`: no such path in the repository`);
    }
  });
}

/** A phase plan moves to `docs/archive/` when its phase closes: a reference names where it is now. */
function checkPlanReferences({ file, text, exists, warnings }) {
  text.split('\n').forEach((line, index) => {
    for (const [reference] of line.matchAll(PLAN)) {
      if (exists(normalize(reference)) || exists(join(dirname(file), reference))) continue;
      warnings.push(`${file}:${index + 1}: ${reference}: no such file; name the plan by its path`);
    }
  });
}

function checkAdrIndex({ files, read, errors }) {
  const adrs = files.filter((file) => ADR_FILE.test(file));
  const numbers = new Map();
  for (const file of files) {
    if (!file.startsWith('docs/adr/') || file === ADR_INDEX) continue;
    const number = ADR_FILE.exec(file)?.[1];
    if (number === undefined) errors.push(`${file}: not named NNN-short-title.md`);
    else if (numbers.has(number)) {
      errors.push(`${file}: the number ${number} is taken by ${numbers.get(number)}`);
    } else numbers.set(number, file);
  }
  if (adrs.length === 0) return;
  if (!files.includes(ADR_INDEX)) {
    errors.push(`${ADR_INDEX}: missing`);
    return;
  }
  const rows = new Map();
  proseLines(read(ADR_INDEX), true).forEach((line, index) => {
    const link = /^\|\s*\[(\d+)\]\(([^)]+)\)/.exec(line);
    if (!link) return;
    const file = resolveLink(ADR_INDEX, link[2]);
    const where = `${ADR_INDEX}:${index + 1}`;
    if (rows.has(file)) errors.push(`${where}: a second row for ${file}`);
    if (ADR_FILE.exec(file)?.[1] !== link[1]) {
      errors.push(`${where}: row ${link[1]} links ${file}`);
    }
    rows.set(file, { where, status: cellsOf(line).at(-1) });
  });
  for (const file of adrs) {
    const row = rows.get(file);
    if (row === undefined) {
      errors.push(`${file}: no row in ${ADR_INDEX}`);
      continue;
    }
    const text = read(file);
    const statusLines = proseLines(text).filter((line) => STATUS_LINE.test(line)).length;
    if (statusLines === 0 && Number(ADR_FILE.exec(file)[1]) >= STATUS_REQUIRED_FROM) {
      errors.push(`${file}: no Status line`);
    }
    if (statusLines > 1) errors.push(`${file}: ${statusLines} Status lines, one is allowed`);
    const inFile = statusKeyword(statusOf(text));
    const inRow = statusKeyword(row.status);
    if (inFile !== inRow) {
      errors.push(
        `${row.where}: "${row.status}" reads as ${inRow}, the Status of ${file} as ${inFile}`,
      );
    }
  }
}

function checkFolderIndexes({ files, read, errors }) {
  const documents = files.filter((file) => file.startsWith('docs/') && classOf(file) !== null);
  const folders = new Map();
  for (const file of documents) {
    const folder = `${dirname(file)}/`;
    folders.set(folder, (folders.get(folder) ?? 0) + 1);
  }
  for (const [folder, count] of folders) {
    if (count > 1 && !documents.includes(`${folder}README.md`)) {
      errors.push(`${folder}: ${count} files and no README.md`);
    }
  }
  for (const folder of INDEXED) {
    const index = `${folder}README.md`;
    if (!documents.includes(index)) continue;
    const linked = new Set(linksOf(read(index)).map(({ target }) => resolveLink(index, target)));
    for (const file of documents) {
      if (file.startsWith(folder) && file !== index && !linked.has(file)) {
        errors.push(`${file}: not linked from ${index}`);
      }
    }
  }
}

/**
 * Checks a set of files. `files`: every tracked path; `read`: the text of one, `null` when it is
 * binary; `exists`: whether a path, file or folder, exists; `only`: the Markdown files to check,
 * without the checks of the whole repository; `debt`: the content of `DEBT_FILE`. `errors` fail the
 * command, `warnings` are reported: the old references to phase plans, an error once they are gone
 * (docs/reports/2026-12-16-docs-audit-plan.md, step 8).
 */
export function checkDocs({ files, read, exists, only, debt = {} }) {
  const errors = [];
  const warnings = [];
  const anchors = new Map();
  const anchorsIn = (file) => {
    if (!anchors.has(file)) anchors.set(file, anchorsOf(read(file)));
    return anchors.get(file);
  };
  const matcher = pathMatcher(files);
  const documents = (only ?? files).filter((file) => file.endsWith('.md') && classOf(file));

  for (const file of documents) {
    const text = read(file);
    checkLinks({ file, text, exists, anchorsIn, errors });
    const lines = text.trimEnd().split('\n').length;
    if (AGENT_FILE.test(file) && lines > MAX_AGENT_LINES) {
      errors.push(
        `${file}: ${lines} lines, the limit is ${MAX_AGENT_LINES}: move details into docs/ and link them`,
      );
    }
    if (classOf(file) !== 'maintained') continue;
    checkSize({ file, text, allowed: debt[file], errors });
    checkPaths({ file, text, matcher, errors });
    checkPlanReferences({ file, text, exists, warnings });
  }

  if (only === undefined) {
    for (const file of files) {
      if (file.endsWith('.md') || file.startsWith('docs/design/source/')) continue;
      if (file.startsWith(APPLIED)) continue;
      const text = read(file);
      if (text !== null) checkPlanReferences({ file, text, exists, warnings });
    }
    checkDebtFiles({ debt, documents, errors });
    checkAdrIndex({ files, read, errors });
    checkFolderIndexes({ files, read, errors });
  }
  return { documents, errors, warnings };
}
