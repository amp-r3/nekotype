import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

// Puts states of the app on the page of a design session (docs/design/workflow.md):
//   pnpm run design:workbench <session> "ScreenLesson: recall" …            the app as it is
//   pnpm run design:workbench <session> --as a "ScreenLesson: recall" …     as variant `a`
// The states are those of the last `pnpm run design:build`, so a variant is the changed code of a
// branch, or a copy of a frame edited by hand. So the files a variant already has are kept, unless
// `--replace` takes them from the build again. The page is `.workbench/<session>/index.html`, and
// `#screenlesson-recall` is its card of that state.

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    as: { type: 'string', default: 'now' },
    replace: { type: 'boolean', default: false },
  },
});
const [session, ...wanted] = positionals;
const variant = values.as;
const project = join(import.meta.dirname, '../dist-design/project');
if (!existsSync(join(project, 'screens'))) {
  console.error('No screens to take: run `pnpm run design:build` first.');
  process.exit(1);
}

const read = (path) =>
  JSON.parse(readFileSync(path, 'utf8').replace(/^window\.card = |;\s*$/g, ''));
const states = new Map();
for (const file of readdirSync(join(project, 'screens'))) {
  if (!file.endsWith('Mobile.js')) continue;
  const card = file.replace('Mobile.js', '');
  const [desktop, phone] = [`${card}.js`, file].map((name) => read(join(project, 'screens', name)));
  desktop.forEach(({ state, en, ru }, at) => {
    const views = { desktop: { en, ru }, phone: { en: phone[at].en, ru: phone[at].ru } };
    states.set(`${card}: ${state}`, views);
  });
}
const unknown = wanted.filter((name) => !states.has(name));
const named = session !== undefined && /^[\w-]+$/.test(session + variant);
if (!named || wanted.length === 0 || unknown.length > 0) {
  console.error(
    `Give a session and states of this list. Not in it: ${unknown.join(' | ') || 'none'}`,
  );
  console.error([...states.keys()].join('\n'));
  process.exit(1);
}

const out = join(import.meta.dirname, '../../../.workbench', session);
const kept = [];

/** Writes a file of the page, but not over one of a variant, which may be edited by hand. */
function put(path, content) {
  const file = join(out, path);
  if (variant !== 'now' && !values.replace && existsSync(file)) {
    if (!readFileSync(file).equals(Buffer.from(content))) kept.push(path);
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// Each variant draws with the stylesheet of its own code.
const css = `css/${variant}`;
const fonts = readdirSync(join(project, 'fonts')).map((file) => `fonts/${file}`);
for (const path of ['tokens.css', 'components/bundle.css', 'screens/phone.css', 'screens/card.css'])
  put(`${css}/${path.split('/').at(-1)}`, readFileSync(join(project, path)));
for (const path of fonts) put(`${css}/${path}`, readFileSync(join(project, path)));
put('lockup.svg', readFileSync(join(project, 'screens/lockup.svg')));

const page = join(out, 'index.html');
let html = existsSync(page)
  ? readFileSync(page, 'utf8')
  : readFileSync(join(import.meta.dirname, 'workbench.html'), 'utf8').replaceAll(
      'SESSION',
      session,
    );
for (const name of wanted) {
  const slug = name.replace(/\W+/g, '-').toLowerCase();
  const views = states.get(name);
  for (const [view, langs] of Object.entries(views)) {
    const sheets = [
      'tokens.css',
      'bundle.css',
      ...(view === 'phone' ? ['phone.css'] : []),
      'card.css',
    ];
    for (const [lang, body] of Object.entries(langs)) {
      put(
        `frames/${slug}/${variant}.${view}.${lang}.html`,
        `<!doctype html>
<html lang="${lang}" data-theme="dark">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${name}</title>
${sheets.map((sheet) => `<link rel="stylesheet" href="../../css/${variant}/${sheet}">`).join('')}</head>
<body><div class="view" style="--window:100vh">${body.replaceAll('../../screens/', '../../')}</div></body>
</html>
`,
      );
    }
  }
  const has = new RegExp(`id="${slug}" data-variants="([^"]*)"`);
  const variants = has.exec(html)?.[1]?.split(' ');
  if (variants === undefined) {
    const section = `<section id="${slug}" data-variants="${variant}">
        <h2>${name}</h2>
        <p>Что решаем и что держит рамки.</p>
      </section>
      <!-- the next question -->`;
    html = html.replace('<!-- the next question -->', section);
  } else if (!variants.includes(variant)) {
    html = html.replace(has, `id="${slug}" data-variants="${[...variants, variant].join(' ')}"`);
  }
}
writeFileSync(page, html);
console.log(page);
if (kept.length > 0) {
  console.log(
    `Kept as they were, though the build has them otherwise (--replace takes the build's):`,
  );
  console.log(kept.join('\n'));
}
