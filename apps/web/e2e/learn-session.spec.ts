import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { learnedLog, romajiOf } from './lib/kana';
import { FIELD, answer, homeReady, openRecall, startFromHome } from './lib/learn';

/**
 * `openRecall`, with the mnemonics in: a task takes its mnemonic when it is shown, and the part
 * comes after the first one (P16 plan, D9). The session is left before an answer, which writes
 * nothing, and the next one starts with the same recall.
 */
async function openRecallWithMnemonics(page: Page, kana: string): Promise<void> {
  await openRecall(page, kana);
  await page.getByRole('button', { name: 'leave session' }).click();
  await page.getByRole('button', { name: 'continue' }).click();
  await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'recall');
  await expect(page.locator('[data-task-kana]')).toHaveText(kana);
  await expect(page.locator(FIELD)).toBeFocused();
}

test.describe('learning session on /', () => {
  test('a full session of 30 tasks ends on the summary, `home` shows what got stronger @mobile', async ({
    page,
    isMobile,
  }) => {
    await ownClock(page);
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
    await expect(page.getByTestId('summary-forecast')).toContainText('all the vowels are open');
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
    await ownClock(page);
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
    await openRecallWithMnemonics(page, 'は');
    const bottom = async (): Promise<number | null> => {
      const box = await page.locator('.nk-task__foot').boundingBox();
      return box === null ? null : box.y + box.height;
    };
    // A phone has no Esc: it reveals with the button.
    if (isMobile) await page.locator('.nk-task__show').tap();
    else await page.keyboard.press('Escape');
    // The notice line shows the mnemonic, in the two lines it kept from the start (decision 210).
    await expect(page.locator('.nk-task__notice .nk-mnemo').filter({ visible: true })).toHaveCount(
      1,
    );
    await expect.poll(bottom, 'revealed').toBeLessThanOrEqual(280);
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

test.describe('the keys of a typed task (P16 plan, D7, D8)', () => {
  test('a wrong letter, then Enter shows the answer and its mnemonic', async ({ page }) => {
    await openRecallWithMnemonics(page, 'は');
    const showAnswer = page.getByTestId('task-show-answer');
    await expect(showAnswer).toBeHidden();
    // Enter with no wrong letter does nothing.
    await page.keyboard.press('Enter');
    await expect(page.locator('.nk-task__notice .nk-mnemo')).toBeHidden();
    await page.keyboard.type('hq');
    await expect(page.locator('[data-task-missed]')).toHaveText('q');
    await expect(showAnswer).toHaveText('enter show the answer');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-task-missed]')).toHaveText('');
    await expect(page.getByTestId('task-type')).toHaveText('type ha');
    await expect(page.locator('.nk-task__notice .nk-mnemo').filter({ visible: true })).toHaveCount(
      1,
    );
    await page.keyboard.type('a');
    await expect(page.getByTestId('kana-task')).toHaveClass(/is-held/);
  });

  test('on a phone over its keyboard a wrong letter keeps the key line in view @mobile', async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width: 360, height: 280 });
    await openRecall(page, 'は');
    if (isMobile) for (const char of 'hqw') await page.keyboard.insertText(char);
    else await page.keyboard.type('hqw');
    await expect(page.locator('[data-task-missed]')).toHaveText('qw');
    // A touch screen keeps its button; a keyboard shows the Enter hint.
    if (isMobile) await expect(page.locator('.nk-task__show')).toBeVisible();
    else await expect(page.getByTestId('task-show-answer')).toBeVisible();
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
    await ownClock(page);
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

  test('on a phone over its keyboard a wrong choice shows two romaji under the kana and keeps its key line in view @mobile', async ({
    page,
    isMobile,
  }) => {
    await ownClock(page);
    await page.setViewportSize({ width: 360, height: 280 });
    await page.goto('/');
    await startFromHome(page);
    const task = page.getByTestId('kana-task');
    for (let n = 1; n <= 30; n++) {
      await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
      if ((await task.getAttribute('data-kind')) === 'recognition') break;
      await answer(page, isMobile);
    }
    await expect(task).toHaveAttribute('data-kind', 'recognition');
    const wanted = (await page.getByTestId('task-prompt').textContent()) ?? '';
    const options = page.locator('.nk-opt');
    const labels = await options.locator('.nk-opt__label').allTextContents();
    const wrong = labels.findIndex((label) => romajiOf.get(label) !== wanted);
    const right = labels.findIndex((label) => romajiOf.get(label) === wanted);
    if (isMobile) await options.nth(wrong).tap();
    else await page.keyboard.press(`Digit${String(wrong + 1)}`);
    await expect(task).toHaveClass(/is-held/);
    // The romaji of the option picked and of the right one, in their cards (decision 211).
    await expect(options.nth(wrong).locator('.nk-opt__sub')).toHaveText(
      romajiOf.get(labels[wrong] ?? '') ?? '',
    );
    await expect(options.nth(right).locator('.nk-opt__sub')).toHaveText(wanted);
    // The widest case: a pair with three letters of romaji, as wide as the card (decision 225).
    // The planner gives a pair only late in a track; the layout is the stylesheet's, so the pair is
    // written into the two marked cards of this held answer.
    for (const each of [wrong, right]) {
      await options.nth(each).evaluate((card) => {
        const label = card.querySelector('.nk-opt__label');
        const sub = card.querySelector('.nk-opt__sub');
        if (label !== null) label.textContent = 'きゃ';
        if (sub !== null) sub.textContent = 'kya';
      });
    }
    for (const each of [wrong, right]) {
      const card = await options.nth(each).boundingBox();
      const label = await options.nth(each).locator('.nk-opt__label').boundingBox();
      const sub = await options.nth(each).locator('.nk-opt__sub').boundingBox();
      expect(card).not.toBeNull();
      expect(label).not.toBeNull();
      expect(sub).not.toBeNull();
      if (card === null || label === null || sub === null) continue;
      // The card keeps its height; the pair and its romaji stay inside it.
      expect(Math.round(card.height)).toBe(56);
      expect(label.x).toBeGreaterThanOrEqual(card.x);
      expect(label.x + label.width).toBeLessThanOrEqual(card.x + card.width);
      expect(sub.x).toBeGreaterThanOrEqual(card.x);
      expect(sub.x + sub.width).toBeLessThanOrEqual(card.x + card.width);
      expect(sub.y + sub.height).toBeLessThanOrEqual(card.y + card.height);
      // The romaji under the kana, not beside it: centred on it, below the lifted kana's middle.
      expect(Math.abs(sub.x + sub.width / 2 - (label.x + label.width / 2))).toBeLessThan(1);
      expect(sub.y).toBeGreaterThan(label.y + label.height / 2);
    }
    await expect
      .poll(async () => {
        const box = await page.locator('.nk-task__foot').boundingBox();
        return box === null ? null : box.y + box.height;
      })
      .toBeLessThanOrEqual(280);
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
