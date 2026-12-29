import { test, expect } from '@playwright/test';
import { seedLog } from '../lib/app';
import { learnedLog } from '../lib/kana';
import { signIn, uniqueUser } from '../lib/sync';

test.describe('sign-out with unsent progress (storage-sync.md, "Guest, sign-in and sign-out")', () => {
  test('holds its dialog while the request runs, shows a failure in it and tries again', async ({
    page,
  }) => {
    // The progress of the guest cannot be sent, so sign-out asks first.
    await page.route(/\/api\/sync(\?|$)/, (route) => route.fulfill({ status: 500, json: {} }));
    await seedLog(page, '/', learnedLog(['あ', 'い', 'う'], 864e5));
    const user = uniqueUser('sign-out');
    await signIn(page, user);

    let fail: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      fail = resolve;
    });
    await page.route(
      '**/api/auth/logout',
      async (route) => {
        await held;
        await route.fulfill({ status: 500, json: {} });
      },
      { times: 1 },
    );
    await page.getByRole('button', { name: 'sign out' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'sign out' }).click();
    await expect(dialog.getByRole('button', { name: 'signing out…' })).toBeDisabled();
    // Chromium lets a page refuse the first `Esc` in a row, not the later ones.
    for (let i = 0; i < 4; i++) await page.keyboard.press('Escape');
    await page.goBack();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(dialog).toBeVisible();

    fail();
    await expect(dialog.getByRole('status')).toHaveText(
      'failed to sign out. check the connection and try again.',
    );
    await expect(page.getByTestId('account-name')).toHaveText(user);

    // The route is spent: the same action reaches the server.
    await dialog.getByRole('button', { name: 'sign out' }).click();
    await expect(page.getByRole('button', { name: 'sign in with Google' })).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
});
