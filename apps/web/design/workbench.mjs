import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

// Puts states of the app on the page of a design session (docs/design/workflow.md):
//   pnpm run design:workbench <session> "ScreenLesson: recall" …            the app as it is
//   pnpm run design:workbench <session> --as a "ScreenLesson: recall" …     as variant `a`
// The states are those of the last `pnpm run design:build`, so a variant is the changed code of a
// branch, or a copy of a frame edited by hand. The page is `.workbench/<session>/index.html`.

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { as: { type: 'string', default: 'now' } },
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
const css = join(out, 'css', variant);
mkdirSync(css, { recursive: true });
// Each variant draws with the stylesheet of its own code.
cpSync(join(project, 'tokens.css'), join(css, 'tokens.css'));
cpSync(join(project, 'fonts'), join(css, 'fonts'), { recursive: true });
cpSync(join(project, 'components/bundle.css'), join(css, 'bundle.css'));
for (const file of ['phone.css', 'card.css'])
  cpSync(join(project, 'screens', file), join(css, file));
cpSync(join(project, 'screens/lockup.svg'), join(out, 'lockup.svg'));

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
      const file = join(out, 'frames', slug, `${variant}.${view}.${lang}.html`);
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(
        file,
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
  const has = new RegExp(`data-state="${slug}" data-variants="([^"]*)"`);
  const kept = has.exec(html)?.[1]?.split(' ');
  if (kept === undefined) {
    const section = `<section data-state="${slug}" data-variants="${variant}">
        <h2>${name}</h2>
        <p>Что решаем и что держит рамки.</p>
      </section>
      <!-- the next question -->`;
    html = html.replace('<!-- the next question -->', section);
  } else if (!kept.includes(variant)) {
    html = html.replace(
      has,
      `data-state="${slug}" data-variants="${[...kept, variant].join(' ')}"`,
    );
  }
}
writeFileSync(page, html);
console.log(page);
