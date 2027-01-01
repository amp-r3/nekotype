import { test, expect } from '@playwright/test';
import { homeReady, startFromHome } from './lib/learn';

test.describe('routes: direct visits, navigation without a reload, profile', () => {
  // The other screens and the unknown path are covered without a browser (app/App.test.tsx,
  // app/init.test.ts); one direct visit is left to show that the production bundle and the server's
  // fallback to the entry page work together.
  test('/profile opens from its address', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
    await expect(page).toHaveTitle('Profile — Nekotype');
  });

  // The preview server ignores `_redirects`; the router follows `ROUTE_REDIRECTS` on its own, which
  // also covers a stale copy of the entry page at the edge. The 301 itself is the smoke test's.
  test('/stats leads to /progress, with and without the trailing slash', async ({ page }) => {
    for (const path of ['/stats', '/stats/']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/progress$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    }
  });

  test('/settings leads to /profile, with and without the trailing slash', async ({ page }) => {
    for (const path of ['/settings', '/settings/']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/profile$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
    }
  });

  // On Pages an unknown path is answered with the static 404.html, not the application (ADR 077).
  test('the static 404 page shows the cat, follows the saved language and links home', async ({
    page,
  }) => {
    await page.goto('/404.html');
    await expect(page.getByRole('heading', { level: 1, name: 'Broken on purpose' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^go home/ })).toHaveAttribute('href', '/');

    await page.evaluate(() => {
      localStorage.setItem('nekotype:locale', 'ru');
    });
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Страница не найдена' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  });

  test('navigation does not reload the page, and Back returns to a working learning screen', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(homeReady(page)).toBeVisible();
    await page.evaluate(() => {
      Object.assign(window, { navigationMarker: 'kept' });
    });

    await page.getByRole('navigation').getByRole('link', { name: 'progress' }).click();
    await expect(page).toHaveURL(/\/progress$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'progress' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.getByRole('link', { name: 'about' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(homeReady(page)).toBeVisible();

    // No document load happened on the way.
    expect(await page.evaluate(() => Reflect.get(window, 'navigationMarker'))).toBe('kept');

    // The learning screen works after coming back: a session starts and takes the keyboard.
    await startFromHome(page);
    await expect(page.getByTestId('kana-task')).toBeVisible();
    await expect(page.locator('input[aria-label="Kana answer input"]')).toBeFocused();
  });
});
