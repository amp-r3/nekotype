// Checks the documentation: the rules are in docs/README.md, "Conventions", their code in
// `docs-rules.mjs`. Errors fail the command; warnings are old breaches that a step of the
// documentation audit's plan removes. External URLs are not fetched.
// Usage: node scripts/check-docs.mjs [file.md …]; with arguments, only those Markdown files and not
// the checks of the whole repository (the indexes, the references in the code).
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { checkDocs, DEBT_FILE } from './docs-rules.mjs';

const ROOT = join(import.meta.dirname, '..');

// Symlinks (CLAUDE.md -> AGENTS.md) are checked through their target.
const files = execFileSync('git', ['ls-files', '-z'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
  .split('\0')
  .filter((file) => {
    if (file === '') return false;
    const stat = lstatSync(join(ROOT, file), { throwIfNoEntry: false });
    return stat?.isFile() === true;
  });

const listed = process.argv
  .slice(2)
  .filter((file) => file.endsWith('.md'))
  .map((file) => relative(ROOT, resolve(file)));
const { documents, errors, warnings } = checkDocs({
  files,
  read: (file) => {
    const bytes = readFileSync(join(ROOT, file));
    return bytes.includes(0) ? null : bytes.toString('utf8');
  },
  exists: (path) => existsSync(join(ROOT, path)),
  only: listed.length > 0 ? listed : undefined,
  debt: JSON.parse(readFileSync(join(ROOT, DEBT_FILE), 'utf8')),
});

if (warnings.length > 0) {
  console.log(`check-docs: ${warnings.length} old breaches (docs/README.md, "Conventions"):`);
  for (const warning of warnings) console.log(`  ${warning}`);
}
if (errors.length > 0) {
  console.error(`check-docs: ${errors.length} errors:`);
  for (const error of errors) console.error(`  ${error}`);
  process.exit(1);
}
console.log(`check-docs: ${documents.length} files, no errors`);
