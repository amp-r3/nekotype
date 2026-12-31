import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

// Headless Chromium hides the scrollbars, so no other test sees the width a desktop one takes from
// the page. The option belongs to the browser, hence a file of its own.
test.use({
  launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
  // About is some 1350 px tall and Progress 2500: neither is near the line between the two cases.
  viewport: { width: 1280, height: 1800 },
});

const scrolls = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const { scrollHeight, clientHeight } = document.documentElement;
    return scrollHeight > clientHeight;
  });

test('the bar stays in place between a page that fits the window and one that scrolls', async ({
  page,
}) => {
  const logo = page.getByRole('link', { name: 'Nekotype', exact: true });

  await page.goto('/about');
  await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
  expect(await scrolls(page)).toBe(false);
  const fits = await logo.boundingBox();
  expect(fits).not.toBeNull();

  await page.getByRole('link', { name: 'progress' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  await expect.poll(() => scrolls(page)).toBe(true);
  // The scrollbar takes room here: without it the page would have nothing to be moved by.
  expect(
    await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth),
  ).toBeGreaterThan(0);
  expect(await logo.boundingBox()).toEqual(fits);
});
