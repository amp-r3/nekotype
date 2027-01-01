import { test, expect } from '@playwright/test';
import type { EventDraft } from '@nekotype/shared/types';
import { seedLog } from './lib/app';
import { learnedLog } from './lib/kana';

// The learning home on `/` (docs/spec/learning-home.md, "`/` screen"): where its parts stand and the
// way of Tab through them. What they say and do is in the unit tests of the page.

/** A session that started a day ago and taught the five vowels, so the home has a "since". */
function vowelsSession(): EventDraft[] {
  const learned = learnedLog(['あ', 'い', 'う', 'え', 'お'], 20 * 3_600_000);
  const first = learned[0];
  if (first === undefined) throw new Error('no seed events');
  return [{ t: 'start', at: first.at - 1000, tz: 0 }, ...learned];
}

test.describe('the learning home', () => {
  test('on a desktop three bands: the action beside since the last session, the words, the path, and the home stands high', async ({
    page,
  }) => {
    // Tall enough for the three bands, so there is free space to share.
    await page.setViewportSize({ width: 1440, height: 1300 });
    await seedLog(page, '/', vowelsSession());
    await expect(page.getByTestId('home-words')).toBeVisible();
    const act = await page.locator('.nk-home__act').boundingBox();
    const since = await page.locator('.nk-home__since').boundingBox();
    const words = await page.locator('.nk-home__words').boundingBox();
    const path = await page.locator('.nk-home__path').boundingBox();
    if (act === null || since === null || words === null || path === null) {
      throw new Error('no boxes');
    }
    expect(since.x).toBeGreaterThan(act.x + act.width / 2);
    expect(Math.abs(since.y - act.y)).toBeLessThan(40);
    expect(words.y).toBeGreaterThan(Math.max(act.y + act.height, since.y + since.height) - 1);
    expect(words.width).toBeGreaterThan(act.width + since.width - 1);
    expect(path.y).toBeGreaterThan(words.y + words.height - 1);
    // The page of the home fills the window between the navigation and the footer, and the free
    // space is shared 2 : 3 above and below the content.
    const free = await page.evaluate(() => {
      const main = document.querySelector('main');
      return main === null ? null : main.getBoundingClientRect();
    });
    const home = await page.locator('.nk-home-page').boundingBox();
    const content = await page.locator('.nk-home-page > div').boundingBox();
    if (free === null || home === null || content === null) throw new Error('no layout');
    expect(Math.abs(home.height - free.height)).toBeLessThan(2);
    const above = content.y - free.top;
    const below = free.bottom - (content.y + content.height);
    expect(above).toBeGreaterThan(0);
    expect(above / (above + below)).toBeGreaterThan(0.35);
    expect(above / (above + below)).toBeLessThan(0.45);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight),
    ).toBe(true);
  });

  test('Tab goes the way the eye does: continue, learn words, the kana of since, the words, the blocks; the blocks are one stop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedLog(page, '/', vowelsSession());
    await expect(page.getByTestId('home-words')).toBeVisible();
    await expect(page.getByRole('button', { name: /^continue/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: /^learn words/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('since-cell').first()).toBeFocused();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
    // The vowels spell fewer words than a list shows: no `and N more` after the tiles.
    const tiles = page.getByTestId('word-tile');
    await expect(tiles.first()).toBeFocused();
    for (let i = await tiles.count(); i > 0; i -= 1) await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: /^basic: / })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: /^voiced: / })).toBeFocused();
    await expect(page.getByRole('radio', { name: /^voiced: / })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('on a phone the order is the action, the blocks, since the last session, the words, with no scroll sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await seedLog(page, '/', vowelsSession());
    await expect(page.getByTestId('home-words')).toBeVisible();
    const path = await page.locator('.nk-home__path').boundingBox();
    const since = await page.locator('.nk-home__since').boundingBox();
    const words = await page.locator('.nk-home__words').boundingBox();
    if (path === null || since === null || words === null) throw new Error('no boxes');
    expect(since.y).toBeGreaterThan(path.y);
    expect(words.y).toBeGreaterThan(since.y + since.height - 1);
    await expect(page.getByRole('button', { name: /^continue/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: /^learn words/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: /^basic: / })).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});
