import { test, expect } from '@playwright/test';
import { seedLog } from './lib/app';
import { learnedLog } from './lib/kana';
import { answer, homeReady, startFromHome } from './lib/learn';

// "Back" closes what is on top and never leaves the site from there (P16 plan, D12; acceptance:
// "Back"). It needs a real history: the router undoes a move over a layer with `history.go`.

// A page before the app: a fresh tab of some browsers (Firefox) keeps no entry of `about:blank`.
const BEFORE = 'data:text/html,before';

test.describe('"Back"', () => {
  test('leaves a session for the home and keeps its answers @mobile', async ({
    page,
    isMobile,
  }) => {
    await page.goto(BEFORE);
    await page.goto('/');
    await expect(page.getByTestId('home-first')).toBeVisible();
    await startFromHome(page);
    await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
    await answer(page, isMobile);
    await expect(page.getByTestId('task-session')).toHaveText('learning · 2 of 30');

    await page.goBack();
    // The kana introduced stays: the home is no longer a first visit's.
    await expect(page.getByTestId('home-reason')).toBeVisible();
    await expect(page.getByTestId('home-first')).toHaveCount(0);
    await expect(page.getByRole('navigation')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);

    // The entry the session held is spent: the next "Back" leaves for the page before the app.
    await page.goBack();
    await expect(page).toHaveURL(BEFORE);
  });

  test('after a reload on the entry of a session, the next session is closed in the same page', async ({
    page,
  }) => {
    await page.goto('/');
    await startFromHome(page);
    await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
    await answer(page, false);
    await expect(page.getByTestId('task-session')).toHaveText('learning · 2 of 30');
    await page.reload();
    await expect(page.getByTestId('home-reason')).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.dataset['mark'] = 'kept';
    });
    await startFromHome(page);
    await expect(page.getByTestId('kana-task')).toBeVisible();

    await page.goBack();
    await expect(page.getByTestId('home-reason')).toBeVisible();
    // No load: the page that held the session is still there.
    await expect(page.locator('html')).toHaveAttribute('data-mark', 'kept');
  });

  test('closes a dialog over the summary, then the summary for the home', async ({
    page,
    isMobile,
  }) => {
    // The one whole session in real time (`lib/clock.ts`), in a file that starts early: its thirty
    // tasks take 25–27 s in CI.
    test.setTimeout(60_000);
    await page.goto('/');
    await expect(homeReady(page)).toBeVisible();
    await startFromHome(page);
    for (let n = 1; n <= 30; n++) {
      await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
      await answer(page, isMobile);
    }
    await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();

    await page.getByTestId('summary-introduced').getByTestId('summary-cell').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    // The page under the dialog keeps its scroll: "Back" lands on the route entry under the layer
    // before it returns, and that entry restores none.
    await page.evaluate(() => {
      document.body.style.minHeight = '5000px';
      window.scrollTo(0, 800);
    });
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(800);

    await page.goBack();
    await expect(page.getByTestId('home-reason')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'session summary' })).toHaveCount(0);
  });

  test('closes a dialog on "Progress", then leaves for the page before the app', async ({
    page,
  }) => {
    await page.goto(BEFORE);
    await seedLog(page, '/progress', learnedLog(['あ'], 20 * 60_000));
    const cell = page.getByTestId('kana-cell').first();
    await expect(cell).toHaveAttribute('data-state', 'learned');
    await cell.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/progress$/);
    await expect(cell).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(BEFORE);
  });
});
