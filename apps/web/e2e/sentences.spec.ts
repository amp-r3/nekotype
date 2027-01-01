import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createEngine, engineTable } from '@nekotype/engine';
import rows from '../src/entities/prompt/content/kana-sentences.json' with { type: 'json' };
import { tokenReading, wordPrompt } from '../src/entities/prompt/lib/word-romaji';
import { sentencesEn } from '../src/shared/i18n/parts/sentences/en';
import { sentencesRu } from '../src/shared/i18n/parts/sentences/ru';
import { seedLog } from './lib/app';
import { ownClock, pass } from './lib/clock';
import { answer, FIELD } from './lib/learn';
import { nothingDueLog, readOffer, stored } from './lib/reading';

// A reading that opens with sentences (docs/spec/learning-sentences.md, "A reading"; acceptance 4, 6
// and 7 of docs/history/p15.md).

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
const recall = (page: Page) => page.locator('.nk-line__ask');
const translation = (page: Page) => page.locator('.nk-line__meaning');
const answers = (page: Page) => page.locator('.nk-task__card .nk-opt--meaning');
const start = (page: Page) => page.getByRole('button', { name: 'start' });
const readList = (page: Page) =>
  page.evaluate(() => localStorage.getItem('nekotype:read-sentences'));

async function onScreen(page: Page): Promise<Row> {
  await expect(sentence(page)).toBeVisible();
  const row = byText.get((await sentence(page).getAttribute('aria-label')) ?? '');
  if (row === undefined) throw new Error('no sentence of the chunk');
  return row;
}

/** Past the first 0.4 seconds of a step, which take no key. */
const pastGuard = (page: Page) => pass(page, 450);

/** Types the line on screen, after `before`, and goes on to its translation by keyboard. */
async function toTranslation(page: Page, before = ''): Promise<Row> {
  const row = await onScreen(page);
  await page.keyboard.type(before + keysOf(row));
  await expect(recall(page)).toBeVisible();
  await pastGuard(page);
  await page.keyboard.press('Enter');
  await expect(translation(page)).toHaveText(row.translation.en);
  await pastGuard(page);
  return row;
}

test('a reading by keyboard alone: the sentences, the words, the round, the end, what is kept', async ({
  page,
}) => {
  await ownClock(page);
  await seedLog(page, '/', nothingDueLog(['いい', 'おかしい', 'かっこいい']));
  await expect(readOffer(page)).toBeVisible();
  const before = await stored(page);
  await readOffer(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(FIELD)).toBeFocused();

  // The screen before the first sentence: it takes no task.
  await expect(page.getByRole('heading', { name: 'now for sentences' })).toBeVisible();
  await expect(line(page)).toHaveText('reading · 20 tasks');
  // Said by an effect that runs after the keys are listened for: an earlier Enter would be lost.
  await expect(page.locator('p[aria-live="polite"]').first()).toContainText(
    'comes back at the end',
  );
  await page.keyboard.press('Enter');

  // Enter alone does not pass a sentence: it stops at the translation.
  await expect(line(page)).toHaveText('reading · 1 of 20');
  const first = await onScreen(page);
  await page.keyboard.type(keysOf(first));
  await expect(recall(page)).toBeVisible();
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Enter');
    await pass(page, 100);
  }
  await expect(translation(page)).toHaveText(first.translation.en);
  await expect(line(page)).toHaveText('reading · 1 of 20');
  await expect(page.getByRole('group', { name: 'is it clear now?' })).toBeVisible();
  await expect(answers(page)).toHaveText(['1once more at the end', '2got it go on']);
  await expect(answers(page).first()).toHaveAccessibleName('1 once more at the end');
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
  // `not yet`: it does not come back again and counts as read, and stands in the box at the end.
  await expect(answers(page)).toHaveText(['1not yet will be marked', '2got it go on']);
  await page.keyboard.press('Digit1');

  await expect(page.getByRole('heading', { name: 'reading' })).toBeVisible();
  await expect(page.getByTestId('reading-count')).toHaveText('5 sentences, 15 words');
  await expect(page.getByTestId('word-tile')).toHaveCount(15);
  const listed = (name: string) =>
    page.getByRole('list', { name, exact: true }).getByRole('listitem');
  const said = ({ text, translation }: Row): string => `${text} ${translation.en}`;
  await expect(listed('not clear yet')).toHaveText(read.slice(2, 3).map(said));
  await expect(listed('clear')).toHaveText(read.filter((_, i) => i !== 2).map(said));
  await expect(page.locator('.nk-read__group.is-unclear')).toContainText(
    'worth reading once more with the translation',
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
  await start(page).click();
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
  await start(page).click();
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

const STRINGS = { en: sentencesEn, ru: sentencesRu };
type Lang = keyof typeof STRINGS;
/** The particles by what is said (docs/spec/learning-sentences.md, "Particles"). */
const PARTICLES: Readonly<Record<string, { kana: string; typed: string }>> = {
  wa: { kana: 'は', typed: 'ha' },
  e: { kana: 'へ', typed: 'he' },
  o: { kana: 'を', typed: 'wo' },
};

/** The notes under the translation of a row, each its kana and what it is, as the app writes them. */
function notesOf(row: Row, lang: Lang, strict = false): [string, string][] {
  const strings: Readonly<Record<string, string>> = STRINGS[lang];
  const text = (key: string, values: Readonly<Record<string, string>> = {}): string =>
    (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? name);
  const particles = new Set((row.readingHints ?? []).map(({ learner }) => learner[0] ?? ''));
  return [
    ...(row.forms ?? []).map(({ form, word, kind }): [string, string] => [
      form,
      text('sentence.form', { word, kind: text(`sentence.form.${kind}`) }),
    ]),
    ...(row.note === undefined
      ? []
      : [[row.note.term[lang], row.note.text[lang]] satisfies [string, string]]),
    ...[...particles].map((said): [string, string] => [
      PARTICLES[said]?.kana ?? said,
      text(`sentence.particle.${strict ? 'typed' : 'here'}`, {
        said,
        typed: PARTICLES[said]?.typed ?? '',
      }),
    ]),
  ];
}

const FULL = rows.filter((row) => notesOf(row, 'en').length === 3);

/** Only `shown` are in the chunk of the sentences, and all their words are learned. */
async function openReading(page: Page, shown: readonly Row[]): Promise<void> {
  await page.route(/assets\/kana-sentences-[^/]*\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export default ${JSON.stringify(shown)};`,
    }),
  );
  await seedLog(page, '/', nothingDueLog([...new Set(shown.flatMap(({ words }) => words))]));
}

test('from 640px the card of the recall and the two answers stand in one place', async ({
  page,
}) => {
  await ownClock(page);
  const bare = rows.find((row) => notesOf(row, 'en').length === 0);
  const [full] = FULL;
  if (bare === undefined || full === undefined) throw new Error('no such sentences');
  await openReading(page, [bare, full]);
  await readOffer(page).click();
  await start(page).click();
  const tops: number[] = [];
  const cardsAt = async (): Promise<void> => {
    const at = await answers(page).evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().top),
    );
    tops.push(...at);
  };
  for (const row of rows.filter((each) => each === bare || each === full)) {
    await expect(sentence(page)).toHaveAttribute('aria-label', row.text);
    await page.keyboard.type(keysOf(row));
    await expect(recall(page)).toBeVisible();
    await cardsAt();
    await pastGuard(page);
    await page.keyboard.press('Enter');
    await expect(translation(page)).toBeVisible();
    await cardsAt();
    await pastGuard(page);
    await page.keyboard.press('Digit2');
  }
  expect(tops).toHaveLength(6);
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1);
});

test.describe('on a phone', () => {
  // A touch screen of 360px with the 280px that its keyboard leaves.
  test.use({ viewport: { width: 360, height: 280 }, hasTouch: true, isMobile: true });

  for (const locale of ['en', 'ru'] as const) {
    test(`over its keyboard every step fits, and every line is one row, in ${locale} @mobile`, async ({
      page,
    }) => {
      expect(FULL.length).toBeGreaterThan(1);
      await ownClock(page);
      await page.addInitScript((value) => {
        localStorage.setItem('nekotype:locale', value);
      }, locale);
      await openReading(page, FULL);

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
      // The screen before the first sentence, its `start` in view and without the cat.
      const begin = page.locator('.nk-task__stage button');
      await expect(page.locator('.nk-break__text p')).toHaveCount(3);
      await expect(page.locator('.nk-task__stage svg')).toBeHidden();
      await fits('the first screen', '.nk-task__stage button');
      await begin.tap();
      for (const [i, expected] of FULL.entries()) {
        await expect(sentence(page)).toHaveAttribute('aria-label', expected.text);
        await fits('typing');
        // The first has an error: its promise is one more line in the recall.
        await type((i === 0 ? 'qq' : '') + keysOf(expected));
        await expect(recall(page)).toBeVisible();
        await expect(page.locator('.nk-task__foot-promise')).toBeVisible({ visible: i === 0 });
        await fits('the recall', '.nk-task__card button');
        // A tap in the first 0.4 seconds is kept too.
        if (i > 0) await pastGuard(page);
        await answers(page).tap();
        await expect(translation(page)).toHaveText(expected.translation[locale]);
        await expect(page.locator('.nk-line__notes > *')).toHaveText(
          notesOf(expected, locale).flat(),
        );
        // The three actions, the last thing on the screen, stand in one row: the report, the cards.
        await expect(answers(page)).toHaveCount(2);
        const actions = '.nk-task__foot button, .nk-task__card button';
        await fits('the translation', actions);
        const reportLines = await page.locator('.nk-task__report').evaluate((button) => {
          const range = document.createRange();
          range.selectNodeContents(button);
          return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
        });
        expect(reportLines).toBe(2);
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

      // Every sentence of the chunk, put in the place of the one on screen with its translation and
      // its notes of both input modes: each takes one row, and the actions stay over the keyboard.
      const broken = await page.evaluate(
        (lines) => {
          const shown = document.querySelector('.nk-line');
          const kana = shown?.querySelector('.nk-word__kana');
          const reading = shown?.querySelector('.nk-word__reading');
          const meaning = document.querySelector('.nk-line__meaning');
          const notes = document.querySelector('.nk-line__notes');
          const actions = document.querySelectorAll('.nk-task__foot button, .nk-task__card button');
          if (!shown || !kana || !reading || !meaning || !notes) return ['no line on screen'];
          return lines.flatMap(({ text, groups, translated, noted }) => {
            meaning.textContent = translated;
            notes.replaceChildren(
              ...noted.flat().map((cell) => {
                const element = document.createElement('span');
                element.textContent = cell;
                return element;
              }),
            );
            shown.parentElement?.classList.toggle('is-full', noted.length > 2);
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
            const wrapped = [meaning, ...notes.children].filter(
              (element) =>
                element.getBoundingClientRect().height >
                1.5 * parseFloat(getComputedStyle(element).lineHeight),
            );
            const bottom = Math.max(
              ...[...actions].map((button) => button.getBoundingClientRect().bottom),
            );
            return [
              ...(oneRow && inside ? [] : [text]),
              ...wrapped.map((element) => `${text} wraps ${element.textContent}`),
              ...(bottom <= 280 ? [] : [`${text} ends at ${String(bottom)}`]),
            ];
          });
        },
        rows.flatMap((row) =>
          [false, true].map((strict) => ({
            text: row.text,
            groups: groupsOf(row),
            translated: row.translation[locale],
            noted: notesOf(row, locale, strict),
          })),
        ),
      );
      expect(broken).toEqual([]);
    });
  }
});
