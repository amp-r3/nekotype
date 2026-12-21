// Checks the previews of a working copy of the design system in Chromium (docs/design/workflow.md,
// "Changing the design system"): every state, phase and language of each preview, for page errors,
// and the 280 px the phone keyboard leaves to a task.
// Usage: node scripts/design-stand.mjs <project folder> [--serve] [--shots <folder>] [Preview …]
//   <project folder>  a copy of the artifact's `project/`, with its fonts and `screens/`
//   --serve           only serves the previews, to look at them by hand
//   --shots <folder>  also saves a screenshot of every state
// React comes from jsDelivr, so the check needs the network.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { serve: { type: 'boolean' }, shots: { type: 'string' } },
});
const [folder, ...names] = positionals;
if (folder === undefined || !existsSync(join(folder, 'tokens.json'))) {
  console.error('Give a folder that holds a copy of `project/` with its tokens.json.');
  process.exit(1);
}
const root = resolve(folder);

const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};
const REACT = ['react@18.3.1/umd/react', 'react-dom@18.3.1/umd/react-dom']
  .map((path) => `<script src="https://cdn.jsdelivr.net/npm/${path}.production.min.js"></script>`)
  .join('');
// What the Design System type adds to a preview when it shows it.
const HEAD =
  '<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/components/bundle.css">' +
  '<style>html,body{margin:0}body{background:var(--bg);color:var(--fur);font-family:var(--font-ui)}</style>' +
  `${REACT}<script src="/components/bundle.js"></script>`;

/** The tokens as CSS variables, `@font-face` rules and one class per text style. */
function tokensCss() {
  const tokens = JSON.parse(readFileSync(join(root, 'tokens.json'), 'utf8'));
  const { color, type, ...families } = tokens;
  const theme = color.themes[0].id;
  const fonts = type.fonts.map(
    (font) =>
      `@font-face { font-family: '${font.family}'; src: url('/${font.file}') format('woff2'); font-weight: ${font.weight}; font-style: ${font.style ?? 'normal'}; }`,
  );
  const colors = color.tokens.map(({ name, value }) => {
    const raw = typeof value === 'object' ? value[theme] : value;
    return `--${name}: ${raw.replace(/^\{(.+)\}$/, 'var(--$1)')};`;
  });
  const others = Object.values(families)
    .flatMap((family) => family?.tokens ?? [])
    .map(({ name, value }) => `--${name}: ${value};`);
  const stacks = Object.entries(type.families).map(([key, stack]) => `--font-${key}: ${stack};`);
  const styles = type.groups.flatMap((group) =>
    group.styles.map((style) => {
      const rules = [
        `font-family: var(--font-${style.family ?? group.family})`,
        `font-size: ${style.fontSize}`,
        style.lineHeight !== undefined && `line-height: ${style.lineHeight}`,
        style.fontWeight !== undefined && `font-weight: ${style.fontWeight}`,
        style.letterSpacing !== undefined && `letter-spacing: ${style.letterSpacing}`,
      ];
      return `.${style.name} { ${rules.filter(Boolean).join('; ')}; }`;
    }),
  );
  const variables = `:root { color-scheme: dark; ${[...colors, ...others, ...stacks].join(' ')} }`;
  return [...fonts, variables, ...styles].join('\n');
}

const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  const send = (type, body) => response.writeHead(200, { 'content-type': type }).end(body);
  if (path === '/tokens.css') return send('text/css', tokensCss());
  if (path === '/favicon.ico') return response.writeHead(204).end();
  const file = resolve(join(root, path));
  if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
    return response.writeHead(404).end();
  }
  const type = TYPES[extname(file)] ?? 'text/plain';
  if (!file.endsWith('preview.html')) return send(type, readFileSync(file));
  return send(type, readFileSync(file, 'utf8').replace('<head>', `<head>${HEAD}`));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

const components = join(root, 'components');
const all = readdirSync(components).filter((name) =>
  existsSync(join(components, name, 'preview.html')),
);
const unknown = names.filter((name) => !all.includes(name));
if (unknown.length > 0) {
  console.error(`No preview: ${unknown.join(', ')}. There are: ${all.join(', ')}`);
  process.exit(1);
}
const previews = names.length > 0 ? names : all;
const url = (name) => `${origin}/components/${name}/preview.html`;

if (values.serve) {
  for (const name of previews) console.log(url(name));
} else {
  const failed = await check();
  server.close();
  process.exitCode = failed ? 1 : 0;
}

async function check() {
  if (values.shots !== undefined) mkdirSync(values.shots, { recursive: true });
  // Playwright is a dependency of apps/web only.
  const require = createRequire(join(import.meta.dirname, '../apps/web/package.json'));
  const { chromium } = require('@playwright/test');
  const browser = await chromium.launch();
  let failed = false;
  const queue = [...previews];
  const worker = async () => {
    for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
      if (await checkPreview(browser, name)) failed = true;
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  await browser.close();
  return failed;
}

/** Opens every view of a preview and prints its result; true when it has errors. */
async function checkPreview(browser, name) {
  const phone = /Mobile$|Keyboard$/.test(name);
  const page = await browser.newPage({
    viewport: { width: phone ? 360 : 1120, height: 900 },
    hasTouch: phone,
  });
  page.setDefaultTimeout(10_000);
  const errors = new Set();
  page.on('pageerror', (error) => errors.add(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.add(message.text());
  });
  await page.goto(url(name), { waitUntil: 'networkidle' });
  if ((await page.locator('#root:empty').count()) > 0) errors.add('nothing is rendered');
  let shown = 0;
  let highest = 0;
  for (const later of await optionsOf(page, 'later')) {
    await choose(page, 'later', later);
    for (const state of await optionsOf(page, 'state')) {
      await choose(page, 'state', state);
      for (const lang of ['en', 'ru']) {
        await page.evaluate(clickLanguage, lang);
        await page.waitForTimeout(50);
        shown += 1;
        for (const [height, caption] of await page.evaluate(keyboardHeights)) {
          highest = Math.max(highest, height);
          if (height > 280) errors.add(`${height}px of 280 above the keyboard: ${caption}`);
        }
        if (values.shots !== undefined) {
          const parts = [name, later, state, lang].filter((part) => part !== null);
          const file = `${parts.join('-').replace(/[^\w-]+/g, '_')}.png`;
          await page.screenshot({ path: join(values.shots, file), fullPage: true });
        }
      }
    }
  }
  const height = highest > 0 ? `, at most ${highest}px of 280 above the keyboard` : '';
  console.log(`${errors.size > 0 ? 'FAIL' : 'ok  '} ${name}: ${shown} views${height}`);
  for (const error of errors) console.log(`     ${error}`);
  await page.close();
  return errors.size > 0;
}

/** The options of a preview's switch; `[null]` when it has no such switch. */
async function optionsOf(page, label) {
  const options = await page.locator('label.demo__sel').evaluateAll((labels, text) => {
    const found = labels.find((item) => item.querySelector('span')?.textContent === text);
    return [...(found?.querySelectorAll('option') ?? [])].map((option) => option.value);
  }, label);
  return options.length > 0 ? options : [null];
}

async function choose(page, label, value) {
  if (value === null) return;
  const text = page.locator('span').and(page.getByText(label, { exact: true }));
  await page.locator('label.demo__sel').filter({ has: text }).locator('select').selectOption(value);
}

// The two functions below run in the page.

function clickLanguage(lang) {
  const buttons = document.querySelectorAll('[aria-label="language"] button');
  [...buttons].find((button) => button.textContent === lang)?.click();
}

/** The lowest visible edge of the task in each frame of the keyboard screen. */
function keyboardHeights() {
  return [...document.querySelectorAll('.kb')].map((frame) => {
    const view = frame.querySelector('.kb__view');
    const top = view.getBoundingClientRect().top;
    let bottom = 0;
    for (const element of view.querySelectorAll('.nk-task, .nk-task *')) {
      const box = element.getBoundingClientRect();
      const visible = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      if (box.height <= 1 || box.width <= 1 || !visible) continue;
      if (element.closest('.sr-only, .nk-task__blur')) continue;
      bottom = Math.max(bottom, box.bottom - top);
    }
    return [Math.round(bottom), frame.querySelector('.kb__cap').textContent];
  });
}
