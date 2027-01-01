import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { learnedLog } from './lib/kana';
import { nothingDueLog, readOffer } from './lib/reading';
import { fakeSound } from './lib/sound';
import { playLearningSession } from './lib/sync';

const repeated = (name: string, times: number): string[] =>
  Array.from({ length: times }, () => name);

const RU_CHUNK = '**/assets/ru-*.js';

test.describe('the Russian dictionary is a lazy chunk', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('nekotype:locale', 'ru');
    });
  });

  test('a saved Russian choice waits for the dictionary: no English flash', async ({ page }) => {
    await page.route(RU_CHUNK, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.continue();
    });
    await page.goto('/');
    await page.waitForTimeout(500);
    await expect(page.locator('#app nav')).toHaveCount(0);

    await expect(
      page.getByRole('navigation').getByRole('link', { name: 'обучение' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  });

  test('a failed dictionary falls back to English and keeps the saved choice', async ({ page }) => {
    await page.route(RU_CHUNK, (route) => route.abort());
    await page.goto('/');

    await expect(page.getByRole('navigation').getByRole('link', { name: 'learn' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await page.evaluate(() => localStorage.getItem('nekotype:locale'))).toBe('ru');
  });
});

test.describe('the sync engine is for signed-in users', () => {
  test('a guest makes no request to /api and loads no sync chunk, also after the idle prefetch', async ({
    page,
  }) => {
    const paths: string[] = [];
    page.on('request', (request) => {
      paths.push(new URL(request.url()).pathname);
    });
    await ownClock(page);
    await page.goto('/profile');
    await playLearningSession(page);
    // Past the idle prefetch (a 1.5 s timer where there is no requestIdleCallback) and the 10 s
    // wait of a sync after a session would be much longer: the engine must not even be loaded.
    await page.waitForTimeout(3000);

    expect(paths.filter((path) => path.startsWith('/api'))).toEqual([]);
    expect(
      paths.filter((path) => /\/assets\/(sync-(?!request-)|account-panel-)/.test(path)),
    ).toEqual([]);
  });
});

test.describe('the sentences are for a reading and the credits', () => {
  const sentenceChunks = (page: Page): string[] => {
    const names: string[] = [];
    page.on('request', (request) => {
      const name = /\/assets\/(session-sentences|kana-sentences)-/.exec(request.url())?.[1];
      if (name !== undefined) names.push(name);
    });
    return names;
  };

  test('neither chunk is asked for before `/` offers a reading (P15, acceptance 9)', async ({
    page,
  }) => {
    const asked = sentenceChunks(page);
    await seedLog(page, '/', learnedLog(['あ', 'い', 'う', 'え', 'お'], 30 * 864e5));
    await expect(page.getByRole('button', { name: /^continue/ })).toBeVisible();
    // Past the idle prefetch.
    await page.waitForTimeout(3000);
    expect(asked).toEqual([]);

    await seedLog(page, '/', nothingDueLog());
    await expect(readOffer(page)).toBeVisible();
    await expect.poll(() => [...asked].sort()).toEqual(['kana-sentences', 'session-sentences']);
  });

  test('`/about` asks for the data alone, once its list is opened', async ({ page }) => {
    const asked = sentenceChunks(page);
    await page.goto('/about');
    const show = page.getByRole('button', { name: 'show the list' });
    await expect(show).toBeVisible();
    await page.waitForTimeout(3000);
    expect(asked).toEqual([]);
    await show.click();
    await expect.poll(() => asked).toEqual(['kana-sentences']);
  });
});

test.describe('the sounds are fetched when they are needed', () => {
  /** The chunks and the sounds asked for, by name, in their order. */
  const soundRequests = (page: Page): string[] => {
    const names: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      const name = /\/assets\/(session-runtime|calm|male)-[^/]+\.js$/.exec(pathname)?.[1];
      if (name !== undefined) names.push(name);
      else if (pathname.endsWith('.mp3')) names.push('sound');
    });
    return names;
  };
  const log = learnedLog(['あ', 'い', 'う', 'え', 'お'], 30 * 864e5);

  test('with the switch on after the session runtime, in one voice', async ({ page }) => {
    await fakeSound(page);
    const asked = soundRequests(page);
    await page.goto('/');
    // あ to お, which the first session brings.
    await expect.poll(() => asked).toEqual(['session-runtime', 'calm', ...repeated('sound', 5)]);
    asked.length = 0;
    await seedLog(page, '/', log);
    // The five that are due, and か to こ.
    await expect.poll(() => asked.filter((name) => name === 'sound').length).toBe(10);
  });

  test('with the switch off no page asks for a sound or an address of one', async ({ page }) => {
    const asked = soundRequests(page);
    await seedLog(page, '/', log);
    await expect(page.getByRole('button', { name: /^continue/ })).toBeVisible();
    // Past the idle prefetch.
    await page.waitForTimeout(3000);
    for (const path of ['/progress', '/profile', '/about']) {
      await page.goto(path);
      await page.waitForTimeout(1000);
    }
    expect(asked.filter((name) => name !== 'session-runtime')).toEqual([]);
  });
});
