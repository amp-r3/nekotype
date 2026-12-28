import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createEngine, engineTable } from '@nekotype/engine';
import rows from '../src/entities/prompt/content/kana-sentences.json' with { type: 'json' };
import { tokenReading, wordPrompt } from '../src/entities/prompt/lib/word-romaji';
import { seedLog } from './lib/app';
import { answer, FIELD } from './lib/learn';
import { nothingDueLog, readOffer, stored } from './lib/reading';

// A reading that opens with sentences (docs/spec/p15-spec.md, "A reading"; acceptance 4, 6, 7).

type Row = (typeof rows)[number];

const engine = createEngine(engineTable);

/** The line of a sentence by word, each group its tokens over its reading in relaxed mode. */
function groupsOf(row: Row): { tokens: string[]; reading: string }[] {
  const prompt = { text: row.text, readingHints: row.readingHints ?? [] };
  const matcher = engine.compile([wordPrompt(prompt)], 'learner');
  const groups = [{ tokens: [] as string[], reading: '' }];
  matcher.tokens.forEach((token, index) => {
    const group = groups.at(-1);
    group?.tokens.push(token.text === ' ' ? '' : token.text);
    if (group !== undefined) group.reading += tokenReading(matcher, index, prompt.readingHints);
    if (token.text === ' ') groups.push({ tokens: [], reading: '' });
  });
  return groups;
}

/** The keys of a line: a particle is typed as it is read, which relaxed mode takes. */
const keysOf = (row: Row): string =>
  groupsOf(row)
    .map((group) => group.reading)
    .join('');

const byText = new Map(rows.map((row) => [row.text, row]));

const line = (page: Page) => page.getByTestId('task-session');
const sentence = (page: Page) => page.locator('.nk-line');
const translation = (page: Page) => page.locator('.nk-word__meaning:not(.is-dim)');
const answers = (page: Page) => page.locator('.nk-task__card .nk-opt--meaning');
const readList = (page: Page) =>
  page.evaluate(() => localStorage.getItem('nekotype:read-sentences'));

async function onScreen(page: Page): Promise<Row> {
  await expect(sentence(page)).toBeVisible();
  const row = byText.get((await sentence(page).getAttribute('aria-label')) ?? '');
  if (row === undefined) throw new Error('no sentence of the chunk');
  return row;
}

/** Past the first 0.4 seconds of a step, which take no key. */
const pastGuard = (page: Page) => page.waitForTimeout(450);

/** Types the line on screen, after `before`, and goes on to its translation by keyboard. */
async function toTranslation(page: Page, before = ''): Promise<Row> {
  const row = await onScreen(page);
  await page.keyboard.type(before + keysOf(row));
  await expect(page.locator('.nk-word__meaning.is-dim')).toBeVisible();
  await pastGuard(page);
  await page.keyboard.press('Enter');
  await expect(translation(page)).toHaveText(row.translation.en);
  await pastGuard(page);
  return row;
}

test('a reading by keyboard alone: the sentences, the words, the round, the end, what is kept', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await seedLog(page, '/', nothingDueLog(['いい', 'おかしい', 'かっこいい']));
  await expect(readOffer(page)).toBeVisible();
  const before = await stored(page);
  await readOffer(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(FIELD)).toBeFocused();

  // Enter alone does not pass a sentence: it stops at the translation.
  await expect(line(page)).toHaveText('reading · 1 of 20');
  const first = await onScreen(page);
  await page.keyboard.type(keysOf(first));
  await expect(page.locator('.nk-word__meaning.is-dim')).toBeVisible();
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
  }
  await expect(translation(page)).toHaveText(first.translation.en);
  await expect(line(page)).toHaveText('reading · 1 of 20');
  await expect(answers(page)).toHaveText(['1not yet', '2got it']);
  expect(await readList(page)).toBeNull();
  await page.keyboard.press('Digit2');

  // An error in a line: marked there, with its promise, and no comparison.
  await expect(line(page)).toHaveText('reading · 2 of 20');
  const wrong = await onScreen(page);
  await page.keyboard.type(`qq${keysOf(wrong)}`);
  await expect(page.locator('.nk-word__t.is-wrong')).toHaveText('い');
  await expect(page.locator('.nk-task__promise')).toHaveText(
    'い comes back at the end of the reading',
  );
  // Pressed at once, Enter is not lost: the translation opens by itself when the 0.4 seconds end.
  await page.keyboard.press('Enter');
  await expect(answers(page)).toHaveCount(2);
  await pastGuard(page);
  await page.keyboard.press('Digit2');

  const read = [first, wrong];
  for (const [n, digit] of [
    [3, 'Digit1'],
    [4, 'Digit2'],
    [5, 'Digit2'],
  ] as const) {
    await expect(line(page)).toHaveText(`reading · ${String(n)} of 20`);
    read.push(await toTranslation(page));
    await page.keyboard.press(digit);
  }
  // They come in the order of the table.
  const open = rows.filter(({ words }) =>
    words.every((word) => ['いい', 'おかしい', 'かっこいい'].includes(word)),
  );
  expect(read).toEqual(open.slice(0, 5));

  for (let n = 6; n <= 20; n++) {
    await expect(line(page)).toHaveText(`reading · ${String(n)} of 20`);
    await expect(sentence(page)).toHaveCount(0);
    await answer(page, false);
  }

  await expect(line(page)).toHaveText('round · 2 tasks');
  await expect(page.getByRole('heading', { name: 'once more' })).toBeVisible();
  await expect(page.locator('.nk-break__k')).toHaveText('い');
  await expect(page.locator('.nk-break__s')).toHaveText('sentences that come back: 1');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText('round · 1 of 2');
  await answer(page, false);
  await expect(line(page)).toHaveText('round · 2 of 2');
  expect(await toTranslation(page)).toBe(read[2]);
  // `not yet` again: it counts as read, with its bar at the end.
  await page.keyboard.press('Digit1');

  await expect(page.getByRole('heading', { name: 'reading' })).toBeVisible();
  await expect(page.getByTestId('reading-count')).toHaveText('5 sentences, 15 words');
  await expect(page.getByTestId('word-tile')).toHaveCount(15);
  const listed = page.getByRole('list', { name: 'Sentences' }).getByRole('listitem');
  await expect(listed).toHaveText(
    read.map(({ text, translation }, i) =>
      [text, translation.en, ...(i === 2 ? ['not clear yet'] : [])].join(' '),
    ),
  );
  await page.keyboard.press('Enter');
  await expect(readOffer(page)).toBeVisible();

  // Nothing reaches the log; the sentences read are kept over a reload.
  expect(await stored(page)).toEqual(before);
  await page.reload();
  await expect(readOffer(page)).toBeVisible();
  expect(await stored(page)).toEqual(before);
  const ids = JSON.parse((await readList(page)) ?? 'null') as unknown;
  expect(new Set(ids as number[])).toEqual(new Set(read.map(({ id }) => id)));
  await readOffer(page).click();
  expect(await onScreen(page)).toBe(open[5]);
  await page.getByRole('button', { name: 'leave session' }).click();
  await expect(readOffer(page)).toBeVisible();

  await page.goto('/profile');
  await page.getByRole('button', { name: 'reset', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'reset', exact: true }).click();
  await expect(page.getByText('progress is reset')).toBeVisible();
  expect(await readList(page)).toBeNull();
});

test('a reading opens with its sentences offline, once it was offered; one left early has its end', async ({
  page,
  context,
}) => {
  await seedLog(page, '/', nothingDueLog(['いい']));
  await expect(readOffer(page)).toBeVisible();
  for (const name of ['/session-sentences-', '/kana-sentences-', '/session-runtime-']) {
    await page.waitForFunction(
      (part) => performance.getEntriesByType('resource').some(({ name }) => name.includes(part)),
      name,
    );
  }
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await readOffer(page).click();
  const row = await toTranslation(page);
  await page.getByRole('button', { name: 'leave session' }).click();
  await expect(page.getByTestId('reading-count')).toHaveText('1 sentence');
  await expect(page.getByTestId('reading-sentences')).toHaveText(
    `${row.text} ${row.translation.en}`,
  );
  await expect(page.getByTestId('word-tile')).toHaveCount(0);
  // It was not answered: it comes again.
  expect(await readList(page)).toBeNull();
});

/** The rows with the most lines under their translation. */
const linesOf = (row: Row): number =>
  (row.forms?.length ?? 0) +
  (row.note === undefined ? 0 : 1) +
  new Set((row.readingHints ?? []).map(({ learner }) => learner[0])).size;
const FULL = rows.filter((row) => linesOf(row) === 3);

test.describe('on a phone', () => {
  // A touch screen of 360px with the 280px that its keyboard leaves.
  test.use({ viewport: { width: 360, height: 280 }, hasTouch: true, isMobile: true });

  for (const locale of ['en', 'ru'] as const) {
    test(`over its keyboard every step fits, and every line is one row, in ${locale} @mobile`, async ({
      page,
    }) => {
      expect(FULL.length).toBeGreaterThan(1);
      await page.addInitScript((value) => {
        localStorage.setItem('nekotype:locale', value);
      }, locale);
      await page.route(/assets\/kana-sentences-[^/]*\.js$/, (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `export default ${JSON.stringify(FULL)};`,
        }),
      );
      await seedLog(page, '/', nothingDueLog([...new Set(FULL.flatMap(({ words }) => words))]));

      const type = async (romaji: string): Promise<void> => {
        for (const char of romaji) await page.keyboard.insertText(char);
      };
      // The lowest edge. An element without a box (`display: contents`) has none: it does not pass.
      const bottomOf = (selector: string): Promise<number> =>
        page.locator(selector).evaluateAll((elements) => {
          const boxes = elements.map((element) => element.getBoundingClientRect());
          return boxes.length === 0 || boxes.some((box) => box.height === 0)
            ? Infinity
            : Math.max(...boxes.map((box) => box.bottom));
        });
      const fits = (step: string, selector = '.nk-task__foot') =>
        expect.poll(() => bottomOf(selector), step).toBeLessThanOrEqual(280);

      await readOffer(page).tap();
      for (const [i, expected] of FULL.entries()) {
        await expect(sentence(page)).toHaveAttribute('aria-label', expected.text);
        await fits('typing');
        // The first has an error: its promise is one more line in the recall.
        await type((i === 0 ? 'qq' : '') + keysOf(expected));
        await expect(page.locator('.nk-word__meaning.is-dim')).toBeVisible();
        await fits('the recall');
        // A tap in the first 0.4 seconds is kept too.
        if (i > 0) await pastGuard(page);
        await page.locator('.nk-task__next').tap();
        await expect(translation(page)).toHaveText(expected.translation[locale]);
        await expect(page.locator('.nk-word__line')).toHaveCount(3);
        // The three actions, the last thing on the screen, stand in one row: the report, the cards.
        await expect(answers(page)).toHaveCount(2);
        const actions = '.nk-task__foot button, .nk-task__card button';
        await fits('the translation', actions);
        const boxes = await page.locator(actions).evaluateAll((buttons) =>
          buttons
            .map((button) => button.getBoundingClientRect())
            .sort((a, b) => a.left - b.left)
            .map(({ left, right, top, bottom }) => ({ left, right, top, bottom })),
        );
        expect(boxes).toHaveLength(3);
        for (const edge of ['top', 'bottom'] as const) {
          const edges = boxes.map((box) => box[edge]);
          expect(Math.max(...edges) - Math.min(...edges), edge).toBeLessThan(2);
        }
        boxes.forEach((box, n) => {
          expect(box.left).toBeGreaterThanOrEqual(boxes[n - 1]?.right ?? 0);
          expect(box.right).toBeLessThanOrEqual(360);
        });
        if (i === FULL.length - 1) break;
        await pastGuard(page);
        await answers(page).nth(1).tap();
      }

      // Every line of the chunk, put in the place of the one on screen.
      const broken = await page.evaluate(
        (lines) => {
          const shown = document.querySelector('.nk-line');
          const kana = shown?.querySelector('.nk-word__kana');
          const reading = shown?.querySelector('.nk-word__reading');
          if (!shown || !kana || !reading) return ['no line on screen'];
          return lines.flatMap(({ text, groups }) => {
            shown.replaceChildren(
              ...groups.map((group) => {
                const element = document.createElement('span');
                element.className = 'nk-line__group';
                const over = kana.cloneNode() as Element;
                for (const token of group.tokens) {
                  const each = document.createElement('span');
                  each.className = 'nk-word__t';
                  each.textContent = token;
                  over.append(each);
                }
                const under = reading.cloneNode() as Element;
                under.textContent = group.reading;
                element.append(over, under);
                return element;
              }),
            );
            const boxes = [...shown.children].map((group) => group.getBoundingClientRect());
            const oneRow = new Set(boxes.map((box) => Math.round(box.top))).size === 1;
            const inside = boxes.every((box) => box.left >= 0 && box.right <= innerWidth);
            return oneRow && inside ? [] : [text];
          });
        },
        rows.map((row) => ({ text: row.text, groups: groupsOf(row) })),
      );
      expect(broken).toEqual([]);
    });
  }
});
