import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { test } from './app';

// Every card of the assembled design system, opened as the artifact opens it: a screen draws exactly
// what the app drew, and no card reports an error.

const project = join(import.meta.dirname, '../dist-design/project');
const shots = join(import.meta.dirname, '../dist-design/shots');
const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** Letters may move by a part of a pixel: the parser joins the pieces of text that the app draws. */
const TOLERANCE = { maxDiffPixels: 100 };

/** The size of a PNG, from its header. */
function sizeOf(file: string): { width: number; height: number } {
  const png = readFileSync(file);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/** The frame of a card grows to fit it, so its height says nothing of the window of the app. */
const FRAME = 1000;

/** Serves the project; a preview gets the head the type adds to it, and runs only beside a bundle. */
async function open(page: Page, card: string, hash = ''): Promise<void> {
  await page.route('http://design.test/**', (route) => {
    const path = join(project, new URL(route.request().url()).pathname);
    if (!existsSync(path)) {
      errors.push(`missing: ${path}`);
      return route.fulfill({ status: 404 });
    }
    const contentType = TYPES[extname(path)] ?? 'text/plain';
    if (!path.endsWith('preview.html')) return route.fulfill({ path, contentType });
    const head = ['tokens.css', 'components/bundle.css']
      .map((href) => `<link rel="stylesheet" href="/${href}">`)
      .join('');
    const bundle = '<script src="/components/bundle.js"></script>';
    const body = `<!doctype html><html data-theme="dark"><head>${head}${bundle}</head><body>${readFileSync(path, 'utf8')}</body></html>`;
    return route.fulfill({ body, contentType });
  });
  await page.goto(`http://design.test/components/${card}/preview.html${hash}`);
}

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

const cards = readdirSync(join(project, 'components')).filter((card) =>
  existsSync(join(project, 'components', card, 'preview.html')),
);
for (const card of cards.filter((name) => !name.startsWith('Screen'))) {
  test(card, async ({ page }) => {
    await page.setViewportSize({ width: 1120, height: 800 });
    await open(page, card);
    if (card === 'Cover') return;
    const parts = readdirSync(join(shots, 'parts', card)).filter((file) => file.endsWith('.png'));
    for (const [at, live] of parts.entries()) {
      const { width, height } = sizeOf(join(shots, 'parts', card, live));
      const { x = 0, y = 0 } = (await page.locator('.part').nth(at).boundingBox()) ?? {};
      const clip = { x, y, width, height };
      const image = await page.screenshot({ animations: 'disabled', fullPage: true, clip });
      // In the app a part may stand between two pixels.
      expect.soft(image, live).toMatchSnapshot(['parts', card, live], { maxDiffPixelRatio: 0.02 });
    }
  });
}
for (const name of cards.filter((card) => card.startsWith('Screen'))) {
  const phone = name.endsWith('Mobile');
  const card = name.replace(/Mobile$/, '');
  test(name, async ({ page, lang }) => {
    await page.setViewportSize({ width: phone ? 360 : 1120, height: FRAME });
    await open(page, name, `#|${lang}`);
    const states = readdirSync(join(shots, 'screens', card));
    for (const file of states.filter((each) => each.endsWith(`.${lang}.json`))) {
      const live = file.replace('.json', `.${phone ? 'phone' : 'desktop'}.png`);
      const { width, height } = sizeOf(join(shots, 'screens', card, live));
      const view = await page.locator('.view').boundingBox();
      // A page may end within a pixel, which the picture of the app rounds.
      expect.soft(Math.abs((view?.height ?? 0) - height), live).toBeLessThanOrEqual(1);
      const clip = { x: 0, y: view?.y ?? 0, width, height };
      await page.mouse.move(0, 0);
      const image = await page.screenshot({ animations: 'disabled', fullPage: true, clip });
      expect.soft(image, live).toMatchSnapshot(['screens', card, live], TOLERANCE);
      await page.getByRole('button', { name: 'next state' }).click();
    }
  });
}
