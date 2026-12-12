import { test, expect } from '@playwright/test';
import { seedLog } from './lib/app';
import { learnedLog } from './lib/kana';
import { FIELD, answer, homeReady, openRecall, startFromHome } from './lib/learn';

test.describe('learning session on /', () => {
  test('a full session of 30 tasks ends on the summary, `home` shows what got stronger @mobile', async ({
    page,
    isMobile,
  }) => {
    // Thirty tasks with their pauses take 25–27 s in CI, too close to the 30 s of the config.
    test.setTimeout(60_000);
    await page.goto('/');
    await expect(homeReady(page)).toBeVisible();
    // The forecast is the summary's "before": it is kept only when it was ready at the click. A
    // first visit draws none, so the test waits for the path, which comes with the same parts.
    await expect(page.getByTestId('home-block-basic')).toBeVisible();
    await startFromHome(page);

    // The navigation is not drawn during a session.
    await expect(page.getByRole('navigation')).toHaveCount(0);

    for (let n = 1; n <= 30; n++) {
      await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
      // Keys pressed before the task is shown are ignored; the task is on screen now.
      await answer(page, isMobile);
    }

    await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();
    await expect(page.getByRole('navigation')).toBeVisible();
    // The first session opened the vowels: the forecast change names them, and what it introduced
    // is a row of cells that open the details.
    await expect(page.getByTestId('summary-forecast')).toContainText('the vowels are fully open');
    await expect(page.getByRole('button', { name: /^continue/ })).toBeVisible();
    const introduced = page.getByTestId('summary-introduced').getByTestId('summary-cell');
    await expect(introduced.first()).toBeVisible();
    await introduced.first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(introduced.first()).toBeFocused();

    // The words the session made readable (decision 199): a card, its reading on Space, then the
    // details of one of its kana. The card closes first, so the focus comes back to the word.
    const words = page.getByTestId('summary-words').getByTestId('word-tile');
    await words.first().click();
    await expect(page.getByTestId('word-card')).toBeVisible();
    await expect(page.getByTestId('word-card-answer')).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(page.getByTestId('word-card-answer')).toBeVisible();
    await page.getByTestId('word-card-kana').first().click();
    await expect(page.getByTestId('word-card')).toBeHidden();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(words.first()).toBeFocused();

    // `home` returns to `/`: the kana the session raised are under "since the last session".
    await page.getByRole('button', { name: 'home' }).click();
    await expect(page.getByTestId('home-reason')).toBeVisible();
    const stronger = page.getByTestId('home-stronger').getByTestId('since-cell');
    await expect(stronger.first()).toBeVisible();
    await stronger.first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Continue starts the next session, and leaving it shows the home again.
    await page.getByRole('button', { name: /^continue/ }).click();
    await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
    await page.getByRole('button', { name: 'leave session' }).click();
    await expect(page.getByTestId('home-reason')).toBeVisible();
  });

  test('leaving a session returns home and keeps the introduced kana', async ({ page }) => {
    await page.goto('/');
    await startFromHome(page);
    await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'introduction');
    await answer(page, false);
    await expect(page.getByTestId('task-session')).toHaveText('learning · 2 of 30');
    await page.getByRole('button', { name: 'leave session' }).click();
    await expect(page.getByTestId('home-reason')).toBeVisible();
    await expect(page.getByRole('navigation')).toBeVisible();
  });
});

test.describe('an error in a session (P9 plan, D23; decisions 160, 162)', () => {
  test('a session with an error ends with its round, which brings the kana back', async ({
    page,
  }) => {
    await openRecall(page, 'は');
    // `ho`: the `o` is rejected, and `ho` is ほ: the answer compares the two and waits.
    await page.keyboard.type('hoa');
    const task = page.getByTestId('kana-task');
    await expect(task).toHaveClass(/is-held/);
    await expect(page.locator('.nk-task__yours')).toContainText('ほ');
    await expect(page.locator('.nk-task__right-r')).toHaveText('ha');
    await expect(page.locator('.nk-task__fb-line')).toBeVisible();
    await expect(page.locator('.nk-task__promise')).toHaveText(
      'は comes back at the end of the session',
    );
    // Keys before Enter do nothing.
    await page.keyboard.type('ha');
    await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
    await page.keyboard.press('Enter');

    for (let n = 2; n <= 30; n++) {
      await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
      await answer(page, false);
    }

    // The round's screen lists the kana, then the round brings it back once.
    await expect(task).toHaveAttribute('data-kind', 'break');
    await expect(page.getByTestId('task-session')).toHaveText('round · 1 kana');
    await expect(
      page.getByRole('heading', { name: 'once more: the kana you missed' }),
    ).toBeVisible();
    await expect(page.locator('.nk-break__k')).toHaveText('は');
    await expect(page.locator(FIELD)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-session')).toHaveText('round · 1 of 1');
    await expect(page.locator('.nk-task__ticks-round .nk-task__tick')).toHaveCount(1);
    await answer(page, false);
    await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();
  });

  test('on a phone over its keyboard a held error keeps its key line in view @mobile', async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width: 360, height: 280 });
    await openRecall(page, 'は');
    if (isMobile) for (const char of 'hoa') await page.keyboard.insertText(char);
    else await page.keyboard.type('hoa');
    await expect(page.getByTestId('kana-task')).toHaveClass(/is-held/);
    await expect(page.locator('.nk-task__yours')).toContainText('ほ');
    // The promise stands in the key line, left of `next`.
    await expect(page.locator('.nk-task__foot-promise')).toBeVisible();
    await expect
      .poll(async () => {
        const box = await page.locator('.nk-task__foot').boundingBox();
        return box === null ? null : box.y + box.height;
      })
      .toBeLessThanOrEqual(280);
  });
});

test.describe('the mnemonic of a revealed kana', () => {
  test('on a phone over its keyboard leaves the key line in view @mobile', async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width: 360, height: 280 });
    await openRecall(page, 'は');
    // A phone has no Esc: it reveals with the button.
    if (isMobile) await page.locator('.nk-task__show').tap();
    else await page.keyboard.press('Escape');
    if (isMobile) for (const char of 'ha') await page.keyboard.insertText(char);
    else await page.keyboard.type('ha');
    await expect(page.locator('.nk-task__feedback .nk-mnemo')).toBeVisible();
    await expect
      .poll(async () => {
        const box = await page.locator('.nk-task__foot').boundingBox();
        return box === null ? null : box.y + box.height;
      })
      .toBeLessThanOrEqual(280);
  });
});

test.describe('the frame of a task', () => {
  test('on a phone over its keyboard each kind keeps its key line in view @mobile', async ({
    page,
    isMobile,
  }) => {
    // What is left of 360 × 640 above the on-screen keyboard (design decision 161).
    await page.setViewportSize({ width: 360, height: 280 });
    await page.goto('/');
    await startFromHome(page);
    const task = page.getByTestId('kana-task');
    const missing = new Set(['introduction', 'recall', 'recognition']);
    for (let n = 1; n <= 30 && missing.size > 0; n++) {
      await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
      const kind = (await task.getAttribute('data-kind')) ?? '';
      if (missing.delete(kind)) {
        // `toBeVisible` says nothing of the window's height, and the focus hint is transparent.
        await expect
          .poll(async () => {
            const box = await page.locator('.nk-task__foot').boundingBox();
            return box === null ? null : box.y + box.height;
          }, kind)
          .toBeLessThanOrEqual(280);
      }
      await answer(page, isMobile);
    }
    expect([...missing]).toEqual([]);
  });

  test('a task lies on a card that slides in, and not under reduced motion', async ({ page }) => {
    await page.goto('/');
    await startFromHome(page);
    // The caption and the row stand in the markup twice: the width shows one of each (decision 185).
    const caption = page.locator('.nk-task__caption');
    const row = page.locator('.nk-task__row .nk-task__row-k.is-new');
    await expect(caption).toHaveText('new kana · the vowels', { useInnerText: true });
    await expect(row).toHaveText('あ');
    await expect(row).toBeVisible();
    await page.setViewportSize({ width: 360, height: 640 });
    await expect(row).toBeHidden();
    await expect(page.locator('.nk-task__caprow .is-new')).toBeVisible();
    const card = page.locator('.nk-task__card');
    await expect(card).toHaveCSS('animation-name', 'nk-task-in');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(card).toHaveCSS('animation-name', 'none');
  });
});

test.describe('the stylesheet of the session', () => {
  test('one that failed to load is asked for again, so the session is not shown without it', async ({
    page,
  }) => {
    let offline = true;
    await page.route(/assets\/session-.*\.css$/, (route) =>
      offline ? route.abort() : route.continue(),
    );
    // The first try is the idle prefetch.
    const failed = page.waitForEvent('requestfailed', (request) =>
      /assets\/session-.*\.css$/.test(request.url()),
    );
    await page.goto('/');
    await expect(homeReady(page)).toBeVisible();
    await failed;

    offline = false;
    await startFromHome(page);
    await expect(page.getByTestId('kana-task')).toHaveCSS('display', 'flex');
  });
});

test.describe('review in a session on /', () => {
  test('takes the due kana first, names it as the reason and clears it after', async ({ page }) => {
    // The learner came back every 2 hours on the first day, then stayed away for a month: the
    // planner looks ahead by the usual gap between sittings, so one month-long gap alone would make
    // the kana due again right after its review.
    const base = learnedLog(['あ'], 30 * 864e5);
    const last = base.at(-1);
    if (last === undefined) throw new Error('no seed events');
    const habit = [1, 2, 3].map((hours) => ({ ...last, at: last.at + hours * 2 * 3_600_000 }));
    await seedLog(page, '/', [...base, ...habit]);
    await expect(page.getByTestId('home-reason')).toHaveText('1 kana is due for review');
    await expect(page.getByRole('button', { name: /^review/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'continue' }).click();

    await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
    await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'recall');
    await answer(page, false);
    await expect(page.getByTestId('task-session')).toHaveText('learning · 2 of 30');

    await page.getByRole('button', { name: 'leave session' }).click();
    // The review moved the kana a long way ahead, so nothing is due now.
    await expect(page.getByTestId('home-reason')).not.toHaveText(/due for review/);
  });
});
