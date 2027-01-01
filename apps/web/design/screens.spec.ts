import { soundOf } from '@nekotype/engine';
import { intro, syntheticLog } from '@nekotype/model/testing';
import type { AnswerEvent, EventDraft, LearnKanaKey } from '@nekotype/shared/types';
import { putRecord } from '../e2e/lib/app';
import { learnedLog } from '../e2e/lib/kana';
import { nothingDueLog, settledLog } from '../e2e/lib/reading';
import { fakeSound } from '../e2e/lib/sound';
import { BASIC_HIRAGANA, rulesLog } from '../e2e/lib/words';
import { NOW, test } from './app';
import type { App } from './app';

// The states of the screens, in the order the design system shows them. A new screen or state of the
// app is added here in the pull request that builds it.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;

const learned = (kana: readonly string[], ago: number): EventDraft[] => learnedLog(kana, ago, NOW);
const without = (kana: string): string[] => BASIC_HIRAGANA.filter((each) => each !== kana);

/** `kana` met `ago` ms before now and answered twice with `given`: they are mixed up. */
function mixedUp(kana: string, given: string, ago: number): EventDraft[] {
  const k: LearnKanaKey = `hiragana:${kana}`;
  const wrong: LearnKanaKey = `hiragana:${given}`;
  const at = NOW - ago;
  const miss = (after: number): Omit<AnswerEvent, 'dev' | 'n'> => ({
    t: 'answer',
    at: at + after,
    task: 'recall',
    k,
    ok: false,
    ms: 1500,
    hint: false,
    wrong,
    alt: null,
    misses: 2,
    w: null,
  });
  return [{ t: 'intro', at, k }, miss(60_000), miss(120_000)];
}

/** Words of the set met two days ago: their first check is due. */
function metWords(texts: readonly string[]): EventDraft[] {
  const at = NOW - 2 * DAY;
  return [
    { t: 'words', at, tz: 0 },
    ...texts.map((text): EventDraft => ({ t: 'intro', at, k: `word:${text}` })),
  ];
}

/** A learner of a month, up to this morning, who rests two days of seven and types ever faster. */
function month(): EventDraft[] {
  const events = syntheticLog({ answers: 6000, seed: 3, words: true });
  const last = events.at(-1)?.at ?? 0;
  const shift = Math.floor((NOW - last) / DAY);
  return events.map(({ dev: _dev, n: _n, ...event }) => {
    const back = Math.floor(last / DAY) - Math.floor(event.at / DAY);
    const at = event.at + (shift - Math.floor(back / 5) * 2) * DAY;
    if (event.t !== 'answer') return { ...event, at };
    const pace = 0.8 + back / 40 + ((back * 7) % 5) / 25 + ((event.at / 1000) % 9) / 30;
    return { ...event, at, ms: Math.round(event.ms * pace) };
  });
}

/** Someone signed in, with an invented name; the server says so, or that the session has ended. */
async function signIn({ page }: App, expired = false): Promise<void> {
  const name = { displayName: 'shiro', email: 'shiro@example.com' };
  await page.route('**/api/**', (route) => {
    if (expired) return route.fulfill({ status: 401, json: {} });
    if (route.request().url().endsWith('/api/me')) {
      return route.fulfill({ json: { id: 'u1', ...name, avatarUrl: null } });
    }
    const pushed = { lastSeq: 0, more: false };
    const pulled = { last: 0, more: false, settings: null, rows: [] };
    return route.fulfill({ json: route.request().method() === 'POST' ? pushed : pulled });
  });
  await page.goto('/profile');
  const records = {
    userId: 'u1',
    deviceId: '018f0000-0000-7000-8000-0000000000d1',
    lastSeq: 0,
    profile: { ...name, provider: 'google' },
    ...(expired ? { sessionExpired: true } : {}),
  };
  for (const [key, value] of Object.entries(records)) await putRecord(page, 'meta', key, value);
}

test('the first session', async ({ app }) => {
  await app.open('/', []);
  await app.shot('ScreenLearn', 'first visit');
  await app.part('Button', 'the main action and a second one', '.nk-home__act .flex-wrap');
  await app.part('Cat', 'neutral', '.nk-home__act svg');
  await app.part('Nav', 'a guest', 'nav');
  await app.part('Footer', 'on every page but a session', 'footer');
  await app.start('learn.first.zero');
  await app.shot('ScreenLesson', 'introduction');
  await app.part('KanaTask', 'introduction', '.nk-task');
  await app.part('Mnemonic', 'under the kana', '.nk-mnemo');
  await app.part('Button', 'a text button', '.nk-task__leave');
  await app.part('SoundSwitch', 'off', '.nk-task__end');
  await app.page.getByRole('switch').click();
  await app.shot('ScreenLesson', 'introduction, the sound on');
  await app.part('SoundSwitch', 'on', '.nk-task__end');
  await app.page.getByRole('switch').click();
  await app.playTo(({ kind }) => kind === 'recognition');
  await app.shot('ScreenLesson', 'choice');
  await app.part('KanaTask', 'choice', '.nk-task');
  await app.part('OptionCard', 'kana to choose from', '.nk-task__options');
  await app.answer();
  await app.shot('ScreenLesson', 'choice, right');
  await app.goOn();
  await app.playTo(({ kind }) => kind === 'recognition');
  await app.answer(false);
  await app.shot('ScreenLesson', 'choice, wrong');
  await app.part('OptionCard', 'the wrong one and the right one', '.nk-task__options');
  await app.goOn();
  await app.playTo(({ kind }) => kind === 'recall');
  await app.shot('ScreenLesson', 'recall');
  await app.part('KanaTask', 'recall', '.nk-task');
  await app.part('Kbd', 'a key and what it does', '.nk-task__foot .nk-task__hint, .nk-task__foot');
  await app.page.keyboard.press('Escape');
  await app.shot('ScreenLesson', "recall, I don't know");
  await app.answer();
  await app.shot('ScreenLesson', 'recall, revealed and typed');
  await app.part('KanaTask', 'recall, wrong', '.nk-task');
  await app.goOn();
  await app.playTo(({ kind }) => kind === 'break');
  await app.shot('ScreenLesson', 'the round begins');
  await app.playOut();
  await app.shot('ScreenSummary', 'the first session');
  await app.part('Button', 'with its key', 'main button >> nth=-2 >> xpath=..');
  await app.page.keyboard.press('Enter');
  await app.pass(500);
  await app.shot('ScreenLearn', 'kana to finish learning');
});

test('tasks by ear', async ({ app }) => {
  await fakeSound(app.page);
  // Four to choose from that look alike, and the others that do not.
  const alike = ['ぬ', 'め', 'ね', 'れ'];
  const met = [...alike, 'あ', 'い', 'う'];
  await app.open(
    '/',
    met.map((kana, at) => intro(`hiragana:${kana}`, { at: NOW - HOUR + at * 1000 })),
  );
  await app.start();
  await app.page.waitForLoadState('networkidle');
  const isAlike = (heard: string): boolean => alike.some((kana) => soundOf(kana) === heard);
  await app.playToCaption('session.caption.listening');
  await app.shot('ScreenLesson', 'by ear');
  await app.part('KanaTask', 'by ear', '.nk-task');
  await app.answer();
  await app.shot('ScreenLesson', 'by ear, right');
  await app.goOn();
  const plain = await app.playTo(
    ({ heard, options }) =>
      heard !== '' && options.some(({ label }) => !alike.includes(label) || !isAlike(heard)),
  );
  await app.choose(
    (label) => soundOf(label) !== plain.heard && !(isAlike(plain.heard) && alike.includes(label)),
  );
  await app.shot('ScreenLesson', 'by ear, wrong');
  await app.part('OptionCard', 'two that play their kana', '.nk-task__options');
  await app.goOn();
  const similar = await app.playTo(
    ({ heard, options }) =>
      isAlike(heard) &&
      options.some(({ label }) => alike.includes(label) && soundOf(label) !== heard),
  );
  await app.choose((label) => alike.includes(label) && soundOf(label) !== similar.heard);
  await app.shot('ScreenLesson', 'by ear, taken for a similar kana');
});

test('reviews', async ({ app }) => {
  await app.open('/', [
    ...rulesLog(2 * MONTH, NOW),
    ...mixedUp('く', 'へ', MONTH + HOUR),
    ...learned(BASIC_HIRAGANA, MONTH),
    ...metWords(['これ', 'それ']),
  ]);
  await app.shot('ScreenLearn', 'reviews');
  await app.start();
  await app.playToCaption('session.caption.mismatch');
  await app.shot('ScreenLesson', 'find the error');
  await app.answer(false);
  await app.shot('ScreenLesson', 'find the error, wrong');
  await app.goOn();
  await app.playToCaption('session.caption.word');
  await app.shot('ScreenLesson', 'word');
  await app.part('KanaWord', 'a word', '.nk-task__card');
  await app.answer();
  await app.shot('ScreenLesson', 'word, its meaning');
  await app.goOn();
  await app.playToCaption('session.caption.word');
  await app.answer(false);
  await app.shot('ScreenLesson', 'word, the kana typed wrong');
  await app.goOn();
  await app.shot('ScreenLesson', 'word, then its meaning');
  await app.part('KanaWord', 'a word answered with an error', '.nk-task__card');
  await app.goOn();
  await app.playToCaption('session.caption.run');
  await app.shot('ScreenLesson', 'run');
  await app.part('KanaWord', 'a run', '.nk-task__card');
  await app.answer();
  await app.shot('ScreenLesson', 'run, done');
  await app.goOn();
  await app.playTo(({ kind }) => kind === 'break');
  await app.shot('ScreenLesson', 'the last word begins');
  await app.part('Cat', 'content', '.nk-task svg');
  await app.playOut();
  await app.shot('ScreenSummary', 'a session with errors');
});

test('kana mixed up', async ({ app }) => {
  await app.open('/', [...settledLog(without('ぬ'), NOW), ...mixedUp('ぬ', 'め', HOUR)]);
  await app.shot('ScreenLearn', 'weak kana');
  await app.start();
  await app.playTo(({ kana }) => kana === 'ぬ');
  await app.page.keyboard.type('me');
  await app.pass(20);
  await app.shot('ScreenLesson', 'recall, keys that do not fit');
  await app.answer();
  await app.shot('ScreenLesson', 'recall, typed as a similar kana');
  await app.goOn();
  await app.playToCaption('session.caption.contrast');
  await app.shot('ScreenLesson', 'similar kana');
  await app.answer(false);
  await app.shot('ScreenLesson', 'similar kana, wrong');
});

test('dakuten', async ({ app }) => {
  await app.open('/', settledLog(BASIC_HIRAGANA, NOW).slice(2));
  await app.shot('ScreenLearn', 'the next row');
  await app.start();
  await app.shot('ScreenLesson', 'introduction of a kana with a mark');
  await app.page.getByRole('switch').click();
  await app.shot('ScreenLesson', 'introduction of a kana with a mark, the sound on');
  await app.page.getByRole('switch').click();
  await app.playToCaption('session.caption.rule');
  await app.shot('ScreenLesson', 'rule');
  await app.playToCaption('session.caption.build');
  await app.shot('ScreenLesson', 'build a kana');
  await app.answer();
  await app.shot('ScreenLesson', 'build a kana, right');
});

test('katakana', async ({ app }) => {
  await app.open('/', settledLog(BASIC_HIRAGANA, NOW), { track: 'katakana' });
  await app.shot('ScreenLearn', 'first visit of katakana');
  await app.start('learn.first.zero');
  await app.shot('ScreenLesson', 'introduction of a katakana');
  await app.page.getByRole('switch').click();
  await app.shot('ScreenLesson', 'introduction of a katakana, the sound on');
  await app.page.getByRole('switch').click();
  await app.playToCaption('session.caption.transfer');
  await app.shot('ScreenLesson', 'the same kana in katakana');
});

test('both kana', async ({ app }) => {
  const kana = [...BASIC_HIRAGANA, ...'アイウエオ'];
  await app.open('/', settledLog(kana, NOW), { track: 'katakana' });
  await app.shot('ScreenLearn', 'the next row of katakana');
  await app.start();
  await app.playToCaption('session.caption.script');
  await app.shot('ScreenLesson', 'hiragana or katakana');
});

test('words', async ({ app }) => {
  await app.open('/', [...settledLog(BASIC_HIRAGANA, NOW), ...metWords(['これ', 'それ', 'ここ'])]);
  await app.start('home.learn');
  await app.playToCaption('words.caption.new');
  await app.shot('ScreenWords', 'a new word');
  await app.answer();
  await app.shot('ScreenWords', 'a new word, typed');
  await app.page.keyboard.press('Enter');
  await app.pass(100);
  await app.shot('ScreenWords', 'a new word, its meaning');
  await app.goOn();
  await app.playToCaption('words.caption.ask');
  await app.shot('ScreenWords', 'a check: its meaning');
  await app.part('OptionCard', 'meanings to choose from', '.nk-task__options');
  await app.answer();
  await app.shot('ScreenWords', 'a check, right');
  await app.goOn();
  await app.playToCaption('words.caption.ask');
  await app.answer(false);
  await app.shot('ScreenWords', 'a check, wrong');
  await app.part('Button', 'a small one', '.nk-task__report');
  await app.click('.nk-task__report', 'dialog[open]');
  await app.shot('ScreenWords', 'a report');
  await app.part('RadioGroup', 'the reason of a report', '.nk-radios');
  await app.part('Input', 'a comment', 'dialog[open] .nk-input');
  await app.page.keyboard.press('Escape');
  await app.pass(500);
  await app.goOn();
  await app.playTo(({ kind }) => kind === 'break');
  await app.shot('ScreenWords', 'the round begins');
  await app.playOut();
  await app.shot('ScreenWords', 'the end');
});

test('a reading', async ({ app }) => {
  await app.open('/', nothingDueLog(['いい', 'おかしい', 'かっこいい'], NOW));
  await app.shot('ScreenLearn', 'nothing due, a reading');
  await app.part('Cat', 'asleep', '.nk-home__act svg');
  await app.part('Segmented', 'the blocks of the path', '.nk-blocks');
  await app.start('home.read');
  await app.shot('ScreenReading', 'the sentences begin');
  await app.goOn();
  await app.shot('ScreenReading', 'a sentence');
  await app.answer(false);
  await app.shot('ScreenReading', 'a sentence, a kana typed wrong');
  await app.part('KanaWord', 'a sentence', '.nk-task__card');
  await app.goOn();
  await app.shot('ScreenReading', 'a sentence, its translation');
  await app.part('OptionCard', 'the two answers to a sentence', '.nk-task__options');
  await app.page.keyboard.press('Digit1');
  await app.pass(450);
  await app.playTo(({ sentence }) => sentence === '');
  await app.shot('ScreenReading', 'a word');
  await app.answer(false);
  await app.goOn();
  await app.playOut();
  await app.shot('ScreenReading', 'the end');
  await app.page.locator('.nk-tile-miss button').first().focus();
  await app.pass(500);
  await app.part('Tooltip', 'what a mark means', 'ul:has(> .nk-tile-miss)');
});

test('the test', async ({ app }) => {
  await app.open('/', []);
  await app.start('learn.first.test');
  await app.shot('ScreenTest', 'the test begins');
  await app.goOn();
  await app.shot('ScreenTest', 'a row');
  await app.typeRow();
  await app.page.keyboard.press('Escape');
  await app.pass(20);
  await app.shot('ScreenTest', "a row, I don't know");
  await app.part('KanaWord', 'a row of the test', '.nk-task__card');
  await app.typeRow(false);
  await app.typeRow(false);
  await app.shot('ScreenTest', 'the end');
});

test('progress', async ({ app }) => {
  await app.open('/progress', [], { ready: '[data-testid="kana-chart"]' });
  await app.shot('ScreenProgress', 'before the first answer');
  await app.part('EmptyState', 'before the first answer', 'div:has(> svg + h2)');
});

test('progress of a month', async ({ app }) => {
  await app.open('/progress', [...month(), ...metWords(['これ', 'それ', 'ここ'])], {
    ready: '[data-testid="word-list"]',
  });
  await app.shot('ScreenProgress', 'a month');
  await app.part('KanaChart', 'a month', '[data-testid="kana-chart"]');
  await app.part('ActivityMap', 'a month', '[data-testid="activity-map"]');
  await app.part('ResultChart', 'the answer time', '[data-testid="stats-median-chart"]');
  await app.part('Segmented', 'the track', '[role="radiogroup"]');
  await app.part('Stat', 'the totals', 'div:has(> div > [data-testid="stats-started"])');
  await app.click('[data-testid="kana-cell"][data-kana="く"]', '[data-testid="kana-details"]');
  await app.listenReady(true);
  await app.shot('ScreenProgress', 'the details of a kana');
  await app.part('Dialog', 'the details of a kana', 'dialog[open]');
  await app.part('StrokeOrder', 'in the details of a kana', 'dialog[open] .nk-strokes');
  await app.page.keyboard.press('Escape');
  await app.pass(500);
  await app.click('[data-testid="word-tile"][data-word="これ"]', '[data-testid="word-card"]');
  await app.shot('ScreenProgress', 'the card of a word');
  await app.page.keyboard.press('Escape');
  await app.pass(500);
  await app.click('[role="radio"] >> nth=1', '[data-kana="ア"]');
  await app.shot('ScreenProgress', 'katakana');
});

test('the details of a kana of two characters', async ({ app }) => {
  await app.open('/progress', learned(['きゃ'], HOUR), { ready: '[data-testid="kana-chart"]' });
  await app.click('[data-testid="kana-cell"][data-kana="きゃ"]', '[data-testid="kana-details"]');
  await app.listenReady(true);
  await app.shot('ScreenProgress', 'the details of a kana of two characters');
});

test('the details of a kana whose sound does not load', async ({ app }) => {
  await app.page.route('**/*.mp3', (route) => route.abort());
  await app.open('/progress', learned(['く'], HOUR), { ready: '[data-testid="kana-chart"]' });
  await app.click('[data-testid="kana-cell"][data-kana="く"]', '[data-testid="kana-details"]');
  await app.listenReady(false);
  await app.shot('ScreenProgress', 'the details of a kana without its sound');
});

test('profile', async ({ app }) => {
  await app.open('/profile', [], { ready: 'h1' });
  await app.shot('ScreenProfile', 'a guest');
  await app.part('Switch', 'off', '[role="switch"] >> xpath=..');
  await app.page.getByRole('switch').click();
  await app.shot('ScreenProfile', 'a guest, the sound on');
  await app.part('Switch', 'on', '[role="switch"] >> xpath=..');
  await app.click(`role=button[name="${app.say('profile.data.resetAction')}"]`, 'dialog[open]');
  await app.shot('ScreenProfile', 'reset the progress');
  await app.part('Dialog', 'a question before a loss', 'dialog[open]');
  await app.part('Button', 'before a loss', 'dialog[open] .justify-end');
});

test('an account', async ({ app }) => {
  await signIn(app);
  await app.open('/profile', [], { ready: '[data-testid="sync-line"]' });
  await app.shot('ScreenProfile', 'signed in');
  await app.click(`role=button[name="${app.say('profile.account.deleteAction')}"]`, 'dialog[open]');
  await app.shot('ScreenProfile', 'delete the account');
  await app.part('Input', 'one line', 'dialog[open] label');
});

test('a sign-out that fails', async ({ app }) => {
  await signIn(app);
  // The server takes no progress and no sign-out.
  await app.page.route(/\/api\/(sync|auth\/logout)/, (route) =>
    route.fulfill({ status: 500, json: {} }),
  );
  await app.open('/profile', learned(['あ'], HOUR), { ready: '[data-testid="sync-line"]' });
  await app.click(`role=button[name="${app.say('profile.account.signOut')}"]`, 'dialog[open]');
  await app.click('dialog[open] .text-miss', 'dialog[open] [role="status"].text-miss');
  await app.shot('ScreenProfile', 'a sign-out that failed');
});

test('a session that has ended', async ({ app }) => {
  await signIn(app, true);
  await app.open('/profile', [], { ready: '[data-testid="sync-line"]' });
  await app.shot('ScreenProfile', 'the session has ended');
});

test('words that do not load', async ({ app }) => {
  await app.page.route(/assets\/(kana-words|words-hiragana)-[^/]*\.js$/, (route) => route.abort());
  await app.open('/', settledLog(BASIC_HIRAGANA, NOW));
  await app.shot('ScreenLearn', 'the words did not load');
  await app.part('Notice', 'a failure and the way out', '[role="status"]:has(button)');
});

test('about', async ({ app }) => {
  await app.open('/about', [], { ready: 'h1' });
  await app.shot('ScreenAbout', 'about');
});

test('not found', async ({ app }) => {
  await app.open('/nowhere', [], { ready: 'h1' });
  await app.shot('ScreenNotFound', 'not found');
  await app.part('EmptyState', 'a page that is not there', 'div:has(> svg + h1)');
});
