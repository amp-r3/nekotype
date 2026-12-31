import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Puts the design system together (docs/design/workflow.md): the texts, the tokens and the marks of
// `docs/design/source`, the stylesheet of the app, and the snapshots of its screens and components.
// `dist-design/project` is then what the artifact holds, file for file.

const web = join(import.meta.dirname, '..');
const source = join(web, '../../docs/design/source');
const shots = join(web, 'dist-design/shots');
const out = join(web, 'dist-design/project');
const VIEWS = {
  desktop: { group: 'Screens', width: 1120, name: (card) => card },
  phone: { group: 'Screens · 360', width: 360, name: (card) => `${card}Mobile` },
};
const GROUPS = {
  Actions: ['Button'],
  Cat: ['Cat', 'EmptyState'],
  Choice: ['Input', 'RadioGroup', 'Segmented', 'Switch'],
  Dialogs: ['Dialog'],
  Hints: ['Tooltip'],
  Learning: [
    'KanaChart',
    'KanaTask',
    'KanaWord',
    'Mnemonic',
    'OptionCard',
    'SoundSwitch',
    'StrokeOrder',
  ],
  Navigation: ['Footer', 'Nav'],
  Stats: ['ActivityMap', 'ResultChart', 'Stat'],
  Status: ['Kbd', 'Notice'],
};
const groupOf = (component) =>
  Object.keys(GROUPS).find((group) => GROUPS[group].includes(component)) ?? 'Other';

const read = (...path) => readFileSync(join(...path), 'utf8');
const list = (...path) => readdirSync(join(...path)).sort();
function write(path, text) {
  mkdirSync(join(out, path, '..'), { recursive: true });
  writeFileSync(join(out, path), text);
}

/** The size of a PNG, from its header. */
function sizeOf(...path) {
  const png = readFileSync(join(...path));
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/**
 * The height of parts that wrap in a card of this width (`.parts` in card.css), or a little less.
 * The frame of a card grows to fit and never shrinks, and the cards below it move as it grows.
 */
function heightOf(sizes, cardWidth) {
  const [padding, gap, caption] = [32, 48, 44];
  let [total, x, row] = [2 * padding, 0, 0];
  for (const { width, height } of sizes) {
    if (x > 0 && x + width > cardWidth - 2 * padding) {
      total += row + gap;
      [x, row] = [0, 0];
    }
    x += width + gap;
    row = Math.max(row, caption + height);
  }
  return total + row;
}

/** The tokens as CSS variables, a class for each text style and the `@font-face` rules. */
function tokensCss({ color, type, ...families }) {
  const theme = color.themes[0].id;
  const alias = (value) => value.replace(/^\{(.+)\}$/, 'var(--$1)');
  const variables = [
    ...color.tokens.map(({ name, value }) => `--${name}: ${alias(value[theme] ?? value)};`),
    ...Object.values(families)
      .flatMap((family) => family?.tokens ?? [])
      .map(({ name, value }) => `--${name}: ${value};`),
    ...Object.entries(type.families).map(([key, stack]) => `--font-${key}: ${stack};`),
  ];
  const styles = type.groups.flatMap((group) =>
    group.styles.map(({ name, family = group.family, ...style }) => {
      const rules = [
        `font-family: var(--font-${family})`,
        `font-size: ${style.fontSize}`,
        `line-height: ${style.lineHeight}`,
        `font-weight: ${style.fontWeight}`,
        `letter-spacing: ${style.letterSpacing ?? 'normal'}`,
      ];
      return `.${name} { ${rules.join('; ')}; }`;
    }),
  );
  const fonts = type.fonts.map(
    ({ family, file, weight }) =>
      `@font-face { font-family: '${family}'; src: url('${file}') format('woff2'); font-weight: ${weight}; font-display: swap; }`,
  );
  return [
    '/* Nekotype: generated from tokens.json */',
    `:root, [data-theme='${theme}'] { color-scheme: dark; ${variables.join(' ')} }`,
    ...styles,
    ...fonts,
    '',
  ].join('\n');
}

/** The stylesheets of the build in one: the fonts come from tokens.css, a kept focus is drawn. */
function appCss() {
  const assets = join(web, 'dist/assets');
  const sheets = list(assets).filter((file) => file.endsWith('.css'));
  const entry = sheets.find((file) => file.startsWith('index-'));
  const css = [entry, ...sheets.filter((file) => file !== entry)].map((file) => read(assets, file));
  return css
    .join('\n')
    .replace(/@font-face\s*\{[^}]*\}/g, '')
    .replaceAll(':focus-visible', ':is(:focus-visible,[data-focus])');
}

/** A snapshot with the pictures it shows beside it. */
function local(html, up) {
  return html.replace(/(src|href)="\/assets\/([\w-]+)-[\w-]{8}\.svg"/g, (_, name, file) => {
    const picture = list(web, 'dist/assets').find((each) => each.startsWith(`${file}-`));
    cpSync(join(web, 'dist/assets', picture), join(out, `screens/${file}.svg`));
    return `${name}="${up}screens/${file}.svg"`;
  });
}

const page = (marker, title, links, body) =>
  `<!-- @dsCard ${marker} -->
<!doctype html>
<html lang="en" data-theme="dark">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
${links.map((href) => `<link rel="stylesheet" href="../../screens/${href}">`).join('')}</head>
<body>
${body}
</body>
</html>
`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// What is written by hand.
const tokens = JSON.parse(read(source, 'tokens.json'));
for (const file of ['README.md', 'tokens.json', 'assets', 'components']) {
  cpSync(join(source, file), join(out, file), { recursive: true });
}
write('tokens.css', tokensCss(tokens));
const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const lastChange = {
  at: new Date().toISOString(),
  by: 'Claude',
  via: 'Claude Code',
  note: `Built from the app at ${commit}.`,
};
const index = { ...JSON.parse(read(source, 'design-system.json')), lastChange };
write('design-system.json', `${JSON.stringify(index, null, 2)}\n`);
for (const { family, weight, file } of tokens.type.fonts) {
  const font = `${family.replaceAll(' ', '')}-${weight}.woff2`;
  cpSync(join(web, 'src/assets/fonts', font), join(out, file));
}

// What the app gives.
const css = appCss();
write('components/bundle.css', css);
// A card is a snapshot and needs no code, but beside no bundle the artifact runs no script and
// finds no file that a card names.
write('components/bundle.js', 'window.Nekotype = {};\n');
write('screens/phone.css', css.replaceAll('(pointer:coarse)', '(min-width:0)'));
for (const file of ['card.css', 'card.js'])
  cpSync(join(import.meta.dirname, file), join(out, 'screens', file));

const bytes = {};
for (const card of list(shots, 'screens')) {
  const files = list(shots, 'screens', card).filter((file) => file.endsWith('.en.json'));
  const states = files.map((file) => {
    const [en, ru] = ['en', 'ru'].map((lang) =>
      JSON.parse(read(shots, 'screens', card, file.replace('.en.', `.${lang}.`))),
    );
    return { state: en.state, en: en.html, ru: ru.html };
  });
  for (const [view, { group, width, name }] of Object.entries(VIEWS)) {
    const first = sizeOf(shots, 'screens', card, files[0].replace('.json', `.${view}.png`));
    const data = states.map(({ state, en, ru }) => ({
      state,
      en: local(en[view], '../../'),
      ru: local(ru[view], '../../'),
    }));
    write(`screens/${name(card)}.js`, `window.card = ${JSON.stringify(data)};\n`);
    write(
      `components/${name(card)}/preview.html`,
      page(
        `group="${group}" height=${first.height + 48} width=${width} page`,
        name(card),
        view === 'phone' ? ['phone.css', 'card.css'] : ['card.css'],
        `<div id="card" data-view="${view}"></div>
<script src="../../screens/${name(card)}.js"></script><script src="../../screens/card.js"></script>`,
      ),
    );
  }
  bytes[card] = states.length;
}
for (const component of list(shots, 'parts')) {
  const files = list(shots, 'parts', component).filter((file) => file.endsWith('.json'));
  const parts = files.map((file) => JSON.parse(read(shots, 'parts', component, file)));
  const sizes = files.map((file) =>
    sizeOf(shots, 'parts', component, file.replace('.json', '.png')),
  );
  const figures = parts.map(({ caption, html, width, left, top, ground }) => {
    const style = [
      `--ground:${ground}`,
      `padding:${top}px 0 0 ${left}px`,
      ...(width === null ? [] : [`width:${width}px`]),
    ].join(';');
    return `<figure><figcaption class="text-ui-caption">${caption}</figcaption>
<div class="part" style="${style}">${local(html, '../../')}</div></figure>`;
  });
  const widest = Math.ceil(Math.max(...parts.map(({ width }) => width ?? 0))) + 64;
  const width = Math.max(widest, 640);
  write(
    `components/${component}/preview.html`,
    page(
      `group="${groupOf(component)}" height=${heightOf(sizes, width)} width=${width}`,
      component,
      ['card.css'],
      `<main class="parts bg-bg text-fur">${figures.join('\n')}</main>`,
    ),
  );
  bytes[component] = parts.length;
}
console.log(bytes);
