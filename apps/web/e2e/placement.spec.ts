import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { romajiOf } from './lib/kana';
import { ownClock, passPause } from './lib/clock';
import { FIELD } from './lib/learn';

// The placement test from its two entries (P11 plan, D7): the first visit of `/` and "Progress".

/** The kana of the row on screen, in the order of the line. */
async function rowKana(page: Page, n: number): Promise<string[]> {
  await expect(page.getByTestId('task-session')).toContainText(`row ${String(n)} of`);
  await expect(page.locator(FIELD)).toBeFocused();
  const tokens = await page.locator('.nk-word__kana.is-place .nk-word__t').allTextContents();
  return tokens.map((token) => token.trim());
}

async function typeRow(page: Page, n: number): Promise<void> {
  for (const kana of await rowKana(page, n)) {
    await page.keyboard.type(romajiOf.get(kana) ?? '');
  }
  await passPause(page);
}

/** A row the learner does not know: Esc shows the romaji of each kana, which is then typed. */
async function skipRow(page: Page, n: number): Promise<void> {
  for (const kana of await rowKana(page, n)) {
    await page.keyboard.press('Escape');
    await page.keyboard.type(romajiOf.get(kana) ?? '');
  }
  await passPause(page);
}

test.describe('the placement test', () => {
  test('from a first visit: two rows known, two not, the result and "Progress"', async ({
    page,
  }) => {
    await ownClock(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'take the test' }).click();
    await page.getByRole('button', { name: /^start/ }).click();
    await typeRow(page, 1);
    await typeRow(page, 2);
    await skipRow(page, 3);
    await skipRow(page, 4);

    const result = page.getByTestId('test-result');
    await expect(result).toBeVisible();
    await expect(page.getByTestId('test-result-count')).toHaveText('10 kana');
    await expect(page.getByTestId('test-result-start')).toHaveText('from the s row');
    await expect(page.getByTestId('test-result-unchecked')).toContainText('The rows from n on');
    await expect(
      page.getByRole('button', { name: 'continue the test from the n row' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'progress', exact: true }).click();
    const learned = page.locator('[data-testid="kana-cell"][data-state="learned"]');
    await expect(learned).toHaveCount(10);
    for (const kana of ['あ', 'お', 'か', 'こ']) {
      await expect(page.locator(`[data-testid="kana-cell"][data-kana="${kana}"]`)).toHaveAttribute(
        'data-state',
        'learned',
      );
    }
    await expect(page.getByTestId('test-entry')).toContainText(
      'The last test stopped at the t row',
    );
  });

  test('of katakana starts from "Progress"', async ({ page }) => {
    await page.goto('/progress');
    await page.getByRole('radio', { name: 'katakana' }).click();
    await page.getByRole('button', { name: 'take the test' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Test: katakana' })).toBeVisible();
    await page.getByRole('button', { name: /^start/ }).click();
    const kana = await rowKana(page, 1);
    expect([...kana].sort()).toEqual(['ア', 'イ', 'ウ', 'エ', 'オ'].sort());
  });
});
