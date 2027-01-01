import { test, expect } from '@playwright/test';
import { seedLog } from '../lib/app';
import { ownClock } from '../lib/clock';
import { learnedLog, romajiOfWord } from '../lib/kana';
import { answer } from '../lib/learn';
import { BASIC_HIRAGANA, rulesLog } from '../lib/words';

const MONTH_MS = 30 * 864e5;

// Cloudflare's script stood in for: the widget passes its check at once, with a token the server of
// these tests refuses the first time and takes after a reset. The real widget is checked by hand.
const TURNSTILE = `
  let given = null;
  window.turnstile = {
    render: (_place, options) => { given = options; setTimeout(() => options.callback('e2e-refused'), 0); return 'w'; },
    reset: () => { setTimeout(() => given.callback('e2e-pass'), 0); },
    remove: () => {},
  };
`;

test.describe('a report from a word task (P9 plan, PR 17; decision 167)', () => {
  test('is sent with Turnstile and answered by the server; the session waits', async ({ page }) => {
    let scripts = 0;
    await ownClock(page);
    await page.route('https://challenges.cloudflare.com/**', (route) => {
      scripts += 1;
      return route.fulfill({ contentType: 'text/javascript', body: TURNSTILE });
    });
    await seedLog(page, '/', [
      ...rulesLog(MONTH_MS + 1000),
      ...learnedLog(BASIC_HIRAGANA, MONTH_MS),
    ]);
    await page.getByRole('button', { name: 'continue' }).click();
    for (let n = 1; n <= 5; n++) {
      await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
      await answer(page, false);
    }
    await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'word');
    const report = page.getByRole('button', { name: 'report a problem' });
    await expect(report).toHaveCount(0);
    const text = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    await page.keyboard.type(romajiOfWord(text));
    const meaning = (await page.locator('.nk-word__meaning').textContent()) ?? '';
    expect(scripts).toBe(0);
    await report.click();

    const dialog = page.getByRole('dialog', { name: 'Report a problem with this word' });
    await expect(dialog).toContainText(text);
    await expect(dialog).toContainText(meaning);
    expect(scripts).toBe(1);
    const send = dialog.getByRole('button', { name: 'send' });
    await expect(send).toBeDisabled();
    await dialog.getByRole('radio', { name: 'wrong reading' }).check();
    await send.click();
    // The server's own answer to a token that did not pass.
    await expect(dialog.getByRole('status')).toHaveText('verification failed. try again.');
    const sent = page.waitForRequest('**/api/reports');
    await send.click();
    expect((await sent).postDataJSON()).toMatchObject({
      itemId: `w:hiragana:${text}`,
      reason: 'wrong_reading',
      contentVersion: expect.stringMatching(/^[0-9a-f]{12}$/),
    });
    await expect(dialog).toContainText('Report sent.');

    // The session waited, and has the keyboard again.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Kana answer input')).toBeFocused();
    await expect(page.getByTestId('task-session')).toHaveText('learning · 6 of 30');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-session')).toHaveText('learning · 7 of 30');
  });
});
