import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { learnedLog, romajiOf } from './lib/kana';
import { answer, FIELD } from './lib/learn';

// The fluency run (P9 plan, PR 20; decision 173): at the 15th task, the slowest accurate kana in one
// line, typed in a row. The unit tests hold its rules; this one needs the browser's layout and focus.

const MONTH_MS = 30 * 864e5;
const EIGHT = Array.from('あいうえおかきく');

async function toRun(page: Page): Promise<void> {
  await seedLog(page, '/', learnedLog(EIGHT, MONTH_MS));
  await page.getByRole('button', { name: 'continue' }).click();
  await expect(page.locator(FIELD)).toBeFocused();
  for (let n = 1; n < 15; n++) {
    await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
    await answer(page, false);
  }
  await expect(page.getByTestId('task-session')).toHaveText('learning · 15 of 30');
  await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'word');
}

async function runRomaji(page: Page): Promise<string> {
  const kana = await page.locator('.nk-word__t').allTextContents();
  return kana.map((each) => romajiOf.get(each.trim()) ?? '').join('');
}

test.describe('the fluency run', () => {
  test.beforeEach(({ page }) => ownClock(page));

  test('is the 15th task: the slowest kana in one line, typed to its end with no timer or count', async ({
    page,
  }) => {
    await toRun(page);
    await expect(page.locator('.nk-task__caption')).toHaveText('run: type them in a row');
    const tokens = page.locator('.nk-word__t');
    const count = await tokens.count();
    expect(count).toBeGreaterThanOrEqual(8);
    expect(count).toBeLessThanOrEqual(12);
    // One line at 1120: every kana stands at the same height.
    const tops = await tokens.evaluateAll((all) =>
      all.map((each) => each.getBoundingClientRect().top),
    );
    expect(new Set(tops.map(Math.round)).size).toBe(1);
    expect(await page.locator('.nk-word').textContent()).not.toMatch(/\d/);

    const romaji = await runRomaji(page);
    await page.keyboard.type(romaji.slice(0, -1));
    await expect(page.locator('.nk-word__t.is-typed')).not.toHaveCount(0);
    await expect(page.getByTestId('kana-task')).not.toHaveClass(/is-held/);
    await page.keyboard.type(romaji.slice(-1));
    await expect(page.getByTestId('kana-task')).toHaveClass(/is-held/);
    await expect(page.locator('.nk-task__fb-pair')).toHaveText('done');
    // The end waits for Enter.
    await page.keyboard.type('a');
    await expect(page.getByTestId('task-session')).toHaveText('learning · 15 of 30');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-session')).toHaveText('learning · 16 of 30');
  });

  test('marks a wrong kana and promises it for the round', async ({ page }) => {
    await toRun(page);
    const first = ((await page.locator('.nk-word__t').first().textContent()) ?? '').trim();
    // Two keys that begin no kana: the first kana is wrong.
    await page.keyboard.type(`qq${await runRomaji(page)}`);
    await expect(page.getByTestId('kana-task')).toHaveClass(/is-held/);
    await expect(page.locator('.nk-word__t.is-wrong')).toHaveText(first);
    await expect(page.locator('.nk-task__promise')).toContainText(first);
  });

  test('fits a phone above its keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 280 });
    await toRun(page);
    const box = await page.locator('.nk-word__kana').boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(360);
    const foot = await page.locator('.nk-task__foot').boundingBox();
    expect((foot?.y ?? 0) + (foot?.height ?? 0)).toBeLessThanOrEqual(280);

    // A revealed kana shows its mnemonic in the notice line, kept two lines high (decision 210).
    await page.keyboard.press('Escape');
    await expect(page.locator('.nk-task__notice .nk-mnemo').filter({ visible: true })).toHaveCount(
      1,
    );
    const revealed = await page.locator('.nk-task__foot').boundingBox();
    expect((revealed?.y ?? 0) + (revealed?.height ?? 0)).toBeLessThanOrEqual(280);
    // Its end after a revealed kana is the tallest: the pair, the mnemonic and the key line.
    await page.keyboard.type(await runRomaji(page));
    await expect(page.locator('.nk-task__feedback .nk-mnemo')).toBeVisible();
    await expect
      .poll(async () => {
        const held = await page.locator('.nk-task__foot').boundingBox();
        return held === null ? null : held.y + held.height;
      })
      .toBeLessThanOrEqual(280);
  });
});
