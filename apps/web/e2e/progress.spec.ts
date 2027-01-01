import { test, expect } from '@playwright/test';
import type { EventDraft } from '@nekotype/shared/types';
import { seedLog } from './lib/app';
import { endAnimations } from './lib/clock';
import { learnedLog } from './lib/kana';

const DAY_MS = 864e5;

/**
 * A log of hiragana recall answers: `counts[back]` answers of あ at noon `back` days ago (the
 * device's zone is the page's), after a session start that gives the zone.
 */
function recallLog(counts: Readonly<Record<number, number>>, started = 1): EventDraft[] {
  const offset = -new Date().getTimezoneOffset();
  const today = Math.floor((Date.now() + offset * 60_000) / DAY_MS);
  const noon = (back: number): number => (today - back) * DAY_MS + DAY_MS / 2 - offset * 60_000;
  const backs = Object.keys(counts)
    .map(Number)
    .sort((x, y) => y - x);
  const first = noon(backs[0] ?? 0);
  const events: EventDraft[] = [];
  for (let i = 0; i < started; i++)
    events.push({ t: 'start', at: Math.min(first, Date.now()) - 1000, tz: offset });
  for (const back of backs) {
    for (let i = 0; i < (counts[back] ?? 0); i++) {
      events.push({
        t: 'answer',
        at: Math.min(noon(back) + i, Date.now()),
        task: 'recall',
        k: 'hiragana:あ',
        ok: true,
        ms: 1000 + 10 * i,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
        w: null,
      });
    }
  }
  return events;
}

test.describe('the progress page', () => {
  test('the activity map fits a phone without a horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    const counts: Record<number, number> = {};
    for (let back = 0; back < 120; back += 2) counts[back] = 1 + (back % 7);
    await seedLog(page, '/progress', recallLog(counts));
    await expect(page.getByTestId('activity-map')).toBeVisible();
    // As many weeks as fit at 16 px: 15 columns at 375 px, the last cell is today.
    expect(await page.getByTestId('activity-cell').count()).toBeLessThanOrEqual(15 * 7);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('the activity map fills the width of its columns on a desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await seedLog(page, '/progress', recallLog({ 0: 5 }));
    const map = page.getByTestId('activity-map');
    await expect(map).toBeVisible();
    // 26 weeks, 7 rows; cells of at most 28 px reach the right edge of the figure.
    const cells = page.getByTestId('activity-cell');
    expect(await cells.count()).toBeGreaterThan(25 * 7);
    const box = await map.boundingBox();
    const first = await cells.first().boundingBox();
    expect(first?.width).toBeLessThanOrEqual(28);
    expect(first?.width).toBeGreaterThan(16);
    const lastColumn = await cells.nth(25 * 7).boundingBox();
    expect(
      (box?.x ?? 0) + (box?.width ?? 0) - ((lastColumn?.x ?? 0) + (lastColumn?.width ?? 0)),
    ).toBeLessThan(8);
  });

  test('shows the streak, the activity, the totals and the answer time of the log', async ({
    page,
  }) => {
    await seedLog(page, '/progress', recallLog({ 0: 4, 1: 3, 2: 2, 5: 1 }, 2));
    await expect(page.getByTestId('stats-streak')).toHaveText('3');
    await expect(page.getByTestId('stats-active-30')).toContainText('4');
    await expect(page.getByTestId('stats-started')).toHaveText('2');
    await expect(page.getByTestId('stats-finished')).toHaveText('0');
    await expect(page.getByTestId('stats-median-chart')).toBeVisible();
    await expect(page.getByTestId('chart-range')).toHaveCount(4);
    // The days of the current streak carry the dot.
    await expect(page.locator('[data-testid="activity-cell"].is-run')).toHaveCount(3);
  });
});

test.describe('the kana table on /progress', () => {
  test('a fresh start draws every kana locked, and a locked kana opens nothing', async ({
    page,
  }) => {
    await page.goto('/progress');
    await expect(page.getByTestId('kana-chart')).toBeVisible();
    await expect(page.locator('[data-testid="kana-cell"]:not([data-state="locked"])')).toHaveCount(
      0,
    );
    await page.getByTestId('kana-cell').first().click({ force: true });
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  });

  test('a cell opens the details by mouse and by keys, Esc and ✕ return the focus to it', async ({
    page,
  }) => {
    await seedLog(page, '/progress', learnedLog(['あ'], 20 * 60_000));
    const cell = page.getByTestId('kana-cell').first();
    await expect(cell).toHaveAttribute('data-state', 'learned');
    await expect(cell).toHaveAttribute('aria-haspopup', 'dialog');

    await cell.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('あ a');
    await expect(page.getByTestId('kana-details')).toContainText('learned');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(cell).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.getByRole('button', { name: 'close' }).click();
    await expect(dialog).toBeHidden();
    await expect(cell).toBeFocused();

    await page.keyboard.press('Space');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cell).toBeFocused();
  });

  test('the details open a word, its card a kana, and Esc returns the focus to the first opener', async ({
    page,
  }) => {
    await seedLog(page, '/progress', learnedLog(['い', 'う', 'が'], 20 * 60_000));
    const cell = page.locator('[data-testid="kana-cell"][data-state="learned"]').first();
    await cell.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleName('い i');
    await dialog.getByRole('button', { name: 'うがい' }).press('Enter');

    // One dialog at a time: the card is alone, its reading hidden and its button focused.
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toHaveAccessibleName('うがい');
    await expect(page.getByTestId('word-card-answer')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'show the reading' })).toBeFocused();
    await page.keyboard.press('Space');
    const answer = page.getByTestId('word-card-answer');
    await expect(answer).toContainText('ugai');
    await expect(answer).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'う, u, learned: details' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toHaveAccessibleName('う u');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(cell).toBeFocused();
  });

  test('the details draw the stroke order, long strokes taking longer, and draw draws it again', async ({
    page,
  }) => {
    await seedLog(page, '/progress', learnedLog(['あ'], 20 * 60_000));
    await page.getByTestId('kana-cell').first().click();
    const dialog = page.getByRole('dialog');
    const image = dialog.getByRole('img', { name: 'stroke order: あ' });
    const strokes = image.locator('.nk-strokes__s');
    await expect(strokes).toHaveCount(3);
    await expect(image.locator('.nk-strokes__n')).toHaveText(['1', '2', '3']);
    await expect(image.locator('svg')).toHaveCSS('width', '112px');
    // The browser measures each path: the loop of あ takes longer than its first stroke.
    const durations = await strokes.evaluateAll((paths) =>
      paths.map((path) => Number.parseFloat(getComputedStyle(path).animationDuration)),
    );
    expect(durations[2]).toBeGreaterThan(durations[0] ?? Infinity);
    // The stylesheet is linked: the drawing ends with every stroke in place.
    await endAnimations(page);
    await expect(strokes.last()).toHaveCSS('stroke-dashoffset', '0px');

    const running = (): Promise<number> =>
      image.evaluate(
        (element) =>
          element
            .getAnimations({ subtree: true })
            .filter((animation) => animation.playState === 'running').length,
      );
    await expect.poll(running).toBe(0);
    await dialog.getByRole('button', { name: 'draw' }).click();
    expect(await running()).toBeGreaterThan(0);

    // Opening the dialog again draws them again.
    await endAnimations(page);
    await expect.poll(running).toBe(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('kana-cell').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(image).toBeVisible();
    expect(await running()).toBeGreaterThan(0);
  });

  test('under reduced motion every stroke is there at once, in a smaller box on a phone, and draw still draws them', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 800 });
    await seedLog(page, '/progress', learnedLog(['あ'], 20 * 60_000));
    await page.getByTestId('kana-cell').first().click();
    const image = page.getByRole('dialog').getByRole('img', { name: 'stroke order: あ' });
    await expect(image.locator('.nk-strokes__s')).toHaveCount(3);
    await expect(image.locator('svg')).toHaveCSS('width', '88px');
    for (const stroke of await image.locator('.nk-strokes__s').all()) {
      await expect(stroke).toHaveCSS('animation-name', 'none');
      await expect(stroke).toHaveCSS('opacity', '1');
      await expect(stroke).toHaveCSS('stroke-dashoffset', '0px');
    }

    // The learner asked for the motion: the drawing is what the button teaches (decision 188).
    await page.getByRole('dialog').getByRole('button', { name: 'draw' }).click();
    const last = image.locator('.nk-strokes__s').last();
    await expect(last).toHaveCSS('animation-name', 'nk-stroke');
    // At the pen's speed, not cut to nothing by the global reduced-motion rule: the loop of あ
    // takes over a second, and a moment after the press it is not drawn yet, while the first stroke
    // moves. (`endAnimations` would end a drawing that stands still, too.)
    const duration = await last.evaluate((path) =>
      Number.parseFloat(getComputedStyle(path).animationDuration),
    );
    expect(duration).toBeGreaterThan(1);
    await page.waitForTimeout(300);
    await expect(image.locator('.nk-strokes__s').first()).not.toHaveCSS('stroke-dashoffset', '1px');
    await expect(last).not.toHaveCSS('stroke-dashoffset', '0px');
    await endAnimations(page);
    await expect(last).toHaveCSS('stroke-dashoffset', '0px');
  });

  test('the tooltip does not stay after the details are closed with the mouse', async ({
    page,
  }) => {
    await seedLog(page, '/progress', learnedLog(['あ'], 20 * 60_000));
    const cell = page.getByTestId('kana-cell').first();
    await expect(cell).toHaveAttribute('data-state', 'learned');
    await cell.click();
    await page.getByRole('button', { name: 'close' }).click();
    await page.mouse.move(5, 5);
    await expect(page.getByTestId('kana-tooltip')).toHaveCount(0);
    await page.mouse.move(5, 500);
    await expect(page.getByTestId('kana-tooltip')).toHaveCount(0);
  });

  test('the switch shows the other track and leaves the learning track alone', async ({ page }) => {
    await seedLog(page, '/progress', learnedLog(['あ'], 20 * 60_000));
    await expect(page.getByTestId('kana-cell').first()).toHaveText('あ');
    await page.getByRole('radio', { name: 'katakana' }).click();
    await expect(page.getByTestId('kana-cell').first()).toHaveText('ア');
    await expect(page.getByText('no katakana answers yet')).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'learn' }).click();
    // The learning track is still hiragana: the home's path says so.
    await expect(page.locator('#home-path-title')).toHaveText('path · hiragana');
  });
});
