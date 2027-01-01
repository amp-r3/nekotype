import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test as base } from '@playwright/test';
import type { CDPSession, Locator, Page } from '@playwright/test';
import { createEngine, engineTable, soundOf } from '@nekotype/engine';
import type { EventDraft, Track } from '@nekotype/shared/types';
import sentences from '../src/entities/prompt/content/kana-sentences.json' with { type: 'json' };
import set from '../src/entities/prompt/content/kana-words.json' with { type: 'json' };
import { tokenReading, wordPrompt } from '../src/entities/prompt/lib/word-romaji';
import { en } from '../src/shared/i18n/en';
import { homeEn } from '../src/shared/i18n/parts/home/en';
import { homeRu } from '../src/shared/i18n/parts/home/ru';
import { profileEn } from '../src/shared/i18n/parts/profile/en';
import { profileRu } from '../src/shared/i18n/parts/profile/ru';
import { progressEn } from '../src/shared/i18n/parts/progress/en';
import { progressRu } from '../src/shared/i18n/parts/progress/ru';
import { sessionEn } from '../src/shared/i18n/parts/session/en';
import { sessionRu } from '../src/shared/i18n/parts/session/ru';
import { ru } from '../src/shared/i18n/ru';
import { seedLog, seedTrack } from '../e2e/lib/app';
import { romajiOf, romajiOfWord } from '../e2e/lib/kana';
import { homeReady } from '../e2e/lib/learn';

// The real app, played by keyboard on a stopped clock, and photographed: `shot` keeps the page as
// HTML that draws the same without the app's code. A scenario only says where to stop.

/** The moment of every snapshot: a Tuesday morning. */
export const NOW = Date.UTC(2026, 11, 1, 10);

const WORDS = {
  en: { ...en, ...homeEn, ...profileEn, ...progressEn, ...sessionEn },
  ru: { ...ru, ...homeRu, ...profileRu, ...progressRu, ...sessionRu },
} as const;
type Lang = keyof typeof WORDS;

const VIEWS = {
  desktop: { width: 1120, height: 800 },
  phone: { width: 360, height: 640 },
} as const;

const SHOTS = join(import.meta.dirname, '../dist-design/shots');

type Task = {
  readonly kind: string;
  readonly caption: string;
  readonly held: boolean;
  readonly line: string;
  readonly kana: string;
  readonly word: string;
  readonly sentence: string;
  readonly prompt: string;
  readonly ghost: string;
  /** The sound heard last, in a task by ear: the page itself names its kana nowhere. */
  readonly heard: string;
  /** The steps after the line of a sentence: the recall, then two answers, which alone go on. */
  readonly answers: boolean;
  readonly options: readonly { readonly label: string; readonly sub: string }[];
};

const WIDGET = `window.turnstile = { render: () => 'w', reset() {}, remove() {} };`;

const engine = createEngine(engineTable);
const sentenceKeys = new Map(
  sentences.map(({ text, readingHints = [] }) => {
    const matcher = engine.compile([wordPrompt({ text, readingHints })], 'learner');
    return [text, matcher.tokens.map((_, at) => tokenReading(matcher, at, readingHints)).join('')];
  }),
);

export class App {
  private readonly meanings: ReadonlyMap<string, string>;
  private count = 0;

  constructor(
    readonly page: Page,
    private readonly cdp: CDPSession,
    readonly lang: Lang,
    private readonly line: number,
  ) {
    this.meanings = new Map(set.words.map(({ text, meaning }) => [text, meaning[lang]]));
  }

  /** A string of the interface in the language of the run. */
  say(key: keyof (typeof WORDS)['en']): string {
    return WORDS[this.lang][key];
  }

  /** Lets `ms` of the app's time pass. */
  async pass(ms: number): Promise<void> {
    await this.page.clock.runFor(ms);
  }

  /** Lets what a click asked for load and draw: a chunk in real time, its effects in the app's. */
  private async settle(shown: Locator): Promise<void> {
    await expect(async () => {
      await this.pass(50);
      await expect(shown).toBeVisible({ timeout: 50 });
    }).toPass({ timeout: 5000, intervals: [20] });
    await this.pass(100);
  }

  /** Clicks and waits until `shown` is there. */
  async click(target: string, shown: string): Promise<void> {
    await this.page.locator(target).first().click();
    await this.settle(this.page.locator(shown).first());
  }

  /** Waits until `listen` of the open details has its sound, or has given it up. */
  async listenReady(enabled: boolean): Promise<void> {
    const name = this.lang === 'ru' ? 'послушать' : 'listen';
    const button = this.page.getByRole('dialog').getByRole('button', { name });
    await this.page.waitForLoadState('networkidle');
    await expect(button).toBeEnabled({ enabled });
    await this.pass(100);
  }

  /** Opens `path` with this log, and stops the clock once `ready` is on screen. */
  async open(
    path: string,
    events: readonly EventDraft[],
    { track = 'hiragana', ready }: { track?: Track; ready?: string } = {},
  ): Promise<void> {
    const log = [...events].sort((a, b) => a.at - b.at);
    if (log.length === 0) await this.page.goto(path);
    else await seedLog(this.page, path, log);
    if (track === 'katakana') await seedTrack(this.page, track);
    await (ready === undefined ? homeReady(this.page) : this.page.locator(ready).first()).waitFor();
    await this.page.waitForLoadState('networkidle');
    // The room the app keeps for a scrollbar is not a part of a card.
    await this.page.addStyleTag({ content: 'html { scrollbar-gutter: auto !important; }' });
    await this.page.clock.pauseAt(NOW + 60_000);
    await this.pass(100);
  }

  /** Presses the button named by the string `key`, whose name may go on with its key. */
  async press(key: keyof (typeof WORDS)['en']): Promise<void> {
    const name = this.say(key).split('{')[0] ?? '';
    await this.page
      .getByRole('button')
      .filter({ hasText: new RegExp(`^${name}`) })
      .first()
      .click();
    await this.pass(100);
  }

  /** Starts a session by the main action of the home, and waits for its first task. */
  async start(key: keyof (typeof WORDS)['en'] = 'learn.continue'): Promise<void> {
    await this.press(key);
    await this.settle(this.page.getByTestId('kana-task'));
  }

  /** The task on screen, or null once the session has ended. */
  look(): Promise<Task | null> {
    return this.page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('[data-testid="kana-task"]');
      if (root === null) return null;
      const text = (from: Element, selector: string): string =>
        from.querySelector(selector)?.textContent.trim() ?? '';
      const label = (selector: string): string =>
        root.querySelector(selector)?.getAttribute('aria-label') ?? '';
      return {
        kind: root.dataset['kind'] ?? '',
        caption: text(root, '.nk-task__caption'),
        held: root.classList.contains('is-held'),
        line: text(root, '[data-testid="task-session"]'),
        kana: text(root, '[data-task-kana]'),
        word: label('.nk-word__kana'),
        sentence: label('.nk-line'),
        prompt: text(root, '[data-testid="task-prompt"]'),
        ghost: label('.nk-task__ghost, .nk-word__ghost, .nk-parts__ghost'),
        heard:
          root.querySelector('[data-testid="task-listen"]') === null
            ? ''
            : ((window as { __played?: string[] }).__played?.at(-1) ?? ''),
        answers: root.classList.contains('nk-task--answers'),
        options: [...root.querySelectorAll('.nk-task__card .nk-opt')].map((option) => ({
          label: text(option, '.nk-opt__label'),
          sub: text(option, '.nk-opt__sub'),
        })),
      };
    });
  }

  private isRight(task: Task, { label, sub }: Task['options'][number]): boolean {
    if (task.caption === this.say('session.caption.mismatch')) return romajiOf.get(label) !== sub;
    if (task.caption === this.say('session.caption.script')) {
      const track = /[ァ-ヺ]/.test(task.prompt) ? 'katakana' : 'hiragana';
      return label === this.say(`learn.track.${track}`);
    }
    if (task.heard !== '') return soundOf(label) === task.heard;
    if (task.word !== '') return label === this.meanings.get(task.word);
    return romajiOf.get(label) === (romajiOf.get(task.prompt) ?? task.prompt);
  }

  /** Types what the task on screen asks for, with `before` in front of it. */
  async type(before = ''): Promise<void> {
    const task = await this.look();
    if (task === null) throw new Error('no task on screen');
    let romaji =
      sentenceKeys.get(task.sentence) ??
      (task.ghost || (task.word === '' ? romajiOf.get(task.kana) : romajiOfWord(task.word)));
    if (romaji === undefined || romaji === '') {
      // The parts of a kana to build, or a kana of the test: only the app knows what they make.
      await this.page.keyboard.press('Escape');
      await this.pass(20);
      romaji =
        (await this.page.getByTestId('task-type').locator('.mono-inline').textContent()) ?? '';
    }
    await this.page.keyboard.type(before + romaji);
    await this.pass(20);
  }

  /** Types a row of the test to its end; a kana not `known` is asked for first. */
  async typeRow(known = true): Promise<void> {
    const tokens = this.page.locator('.nk-word__kana.is-place .nk-word__t');
    for (const token of await tokens.allTextContents()) {
      if (!known) await this.page.keyboard.press('Escape');
      await this.page.keyboard.type(romajiOf.get(token.trim()) ?? '');
      await this.pass(20);
    }
    await this.pass(450);
  }

  /** Answers the task on screen: right, or with a wrong choice or two keys that begin no kana. */
  async answer(right = true): Promise<void> {
    const task = await this.look();
    if (task === null) throw new Error('no task on screen');
    if (task.kind === 'break') return;
    if (task.options.length === 0) {
      await this.type(right ? '' : 'qq');
      return;
    }
    // A question about a meaning takes no answer in its first 400 ms.
    await this.pass(450);
    const at = task.options.findIndex((option) => this.isRight(task, option) === right);
    await this.page.keyboard.press(`Digit${String(at < 0 ? task.options.length : at + 1)}`);
    await this.pass(20);
  }

  /** Chooses the first card that is `wanted`, by its number. */
  async choose(wanted: (label: string) => boolean): Promise<void> {
    const at = (await this.look())?.options.findIndex(({ label }) => wanted(label)) ?? -1;
    if (at < 0) throw new Error('no such card');
    await this.page.keyboard.press(`Digit${String(at + 1)}`);
    await this.pass(20);
  }

  /** Goes on: Enter where the app waits for it, else the pause after a right answer. */
  async goOn(): Promise<void> {
    const task = await this.look();
    if (task?.held === true || task?.kind === 'break') {
      await this.pass(450);
      await this.page.keyboard.press(task.answers && task.options.length > 1 ? 'Digit2' : 'Enter');
    }
    await this.pass(450);
  }

  /** Plays right answers until the task on screen is `wanted`: a kind, a caption or a check. */
  async playTo(wanted: (task: Task) => boolean): Promise<Task> {
    const seen: string[] = [];
    for (let step = 0; step < 200; step += 1) {
      const task = await this.look();
      if (task === null) break;
      if (!task.held && wanted(task)) return task;
      seen.push([task.line, task.kind, task.caption, task.word || task.kana].join(' | '));
      if (!task.held) await this.answer();
      await this.goOn();
    }
    throw new Error(`the task did not come up:\n${seen.slice(-40).join('\n')}`);
  }

  /** Plays right answers until the caption of the task is the string `key`. */
  playToCaption(key: keyof (typeof WORDS)['en']): Promise<Task> {
    const caption = this.say(key);
    return this.playTo((task) => task.caption === caption);
  }

  /** Plays right answers until the session ends. */
  async playOut(): Promise<void> {
    for (let step = 0; step < 300; step += 1) {
      const task = await this.look();
      if (task === null) return;
      if (!task.held) await this.answer();
      await this.goOn();
    }
    throw new Error('the session did not end');
  }

  private keep(kind: 'screens' | 'parts', card: string, content: object): string {
    const folder = join(SHOTS, kind, card);
    mkdirSync(folder, { recursive: true });
    // The order of the scenarios in the file is the order of the design system.
    const at = [this.line, this.count].map((n) => String(n).padStart(4, '0')).join('-');
    writeFileSync(join(folder, `${at}.${this.lang}.json`), JSON.stringify(content));
    return join(folder, `${at}.${this.lang}`);
  }

  /** The window of a computer or of a phone, whose pointer is a finger. */
  private async setView(
    view: keyof typeof VIEWS,
    height: number = VIEWS[view].height,
  ): Promise<void> {
    const coarse = view === 'phone';
    const { width } = VIEWS[view];
    await this.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: coarse });
    await this.page.setViewportSize({ width, height });
    // The page follows a moment later, the units of the window's height the last.
    const shell = this.page.locator('.min-h-screen');
    const seen = () =>
      shell.evaluate((element) => [
        matchMedia('(pointer: coarse)').matches,
        innerWidth,
        getComputedStyle(element).minHeight,
      ]);
    await expect.poll(seen, { intervals: [20] }).toEqual([coarse, width, `${String(height)}px`]);
    await this.pass(20);
    await this.page.evaluate(() => {
      scrollTo(0, 0);
    });
  }

  /** Keeps the page as `state` of the screen `card`, at both widths. */
  async shot(card: string, state: string): Promise<void> {
    this.count += 1;
    await this.page.mouse.move(0, 0);
    const html: Record<string, string> = {};
    const live: Record<string, Buffer> = {};
    for (const view of ['phone', 'desktop'] as const) {
      await this.setView(view);
      html[view] = await this.page.locator('body').evaluate(serialize);
      // A long page is taken in a window as long: a full-page picture drops the touch emulation. A
      // dialog covers the window, not the page.
      const long = await this.page.evaluate(() => document.documentElement.scrollHeight);
      if (!html[view].includes('data-modal')) await this.setView(view, long);
      live[view] = await this.page.screenshot({ animations: 'disabled' });
    }
    await this.setView('desktop');
    const file = this.keep('screens', card, { state, html });
    for (const [view, image] of Object.entries(live)) writeFileSync(`${file}.${view}.png`, image);
  }

  /** Keeps the element as a sample of `component`: in English, as a computer shows it. */
  async part(component: string, caption: string, target: string): Promise<void> {
    this.count += 1;
    if (this.lang !== 'en') return;
    await this.page.mouse.move(0, 0);
    const element = this.page.locator(target).first();
    const html = await element.evaluate(serialize);
    // Its place: the width, how far it stands from a whole pixel, and what it lies on.
    const place = await element.evaluate((node) => {
      const { x, y, width } = node.getBoundingClientRect();
      const inline = getComputedStyle(node).display.startsWith('inline');
      let ground = '';
      for (let at = node.parentElement; at !== null && ground === ''; at = at.parentElement) {
        const { backgroundColor } = getComputedStyle(at);
        if (backgroundColor !== 'rgba(0, 0, 0, 0)') ground = backgroundColor;
      }
      return { left: x % 1, top: y % 1, width: inline ? null : width, ground };
    });
    const file = this.keep('parts', component, { caption, html, ...place });
    writeFileSync(`${file}.png`, await element.screenshot({ animations: 'disabled' }));
  }
}

/** The element as HTML that draws the same without the app's code; runs in the page. */
function serialize(root: Element): string {
  const twin = document.importNode(root, true);
  const twins = [twin, ...twin.querySelectorAll('*')];
  [root, ...root.querySelectorAll('*')].forEach((element, at) => {
    const copy = twins[at];
    if (copy === undefined) return;
    if (element.matches(':focus-visible')) copy.setAttribute('data-focus', '');
    if (element instanceof HTMLInputElement) {
      copy.setAttribute('value', element.value);
      copy.toggleAttribute('checked', element.checked);
    } else if (element instanceof HTMLTextAreaElement) {
      copy.textContent = element.value;
    } else if (element instanceof HTMLOptionElement) {
      copy.toggleAttribute('selected', element.selected);
    } else if (element instanceof HTMLDialogElement && element.open && element !== root) {
      // A modal dialog cannot be opened by HTML alone: `card.css` places it, and the scrim under it.
      copy.setAttribute('data-modal', '');
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      copy.before(scrim);
    }
  });
  for (const script of twin.querySelectorAll('script')) script.remove();
  if (root === document.body) return twin.innerHTML.trim();
  // A part keeps the elements around it for the selectors of the stylesheet; they take no place.
  let part = twin as HTMLElement;
  part.style.margin = '0';
  for (let at = root.parentElement; at !== null && at !== document.body; at = at.parentElement) {
    const around = document.importNode(at);
    around.style.display = 'contents';
    around.append(part);
    part = around;
  }
  return part.outerHTML;
}

/** The same `Math.random` in every run. */
function seedRandom(): void {
  let state = 7;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export const test = base.extend<{ app: App; lang: Lang }>({
  lang: async ({ locale }, use) => {
    await use(locale === 'ru-RU' ? 'ru' : 'en');
  },
  app: async ({ page, lang }, use, info) => {
    await page.addInitScript(seedRandom);
    // Nothing leaves this computer: a check widget that never answers stands in for Cloudflare's.
    await page.route(
      (url) => url.hostname !== 'localhost',
      (route) => route.fulfill({ contentType: 'text/javascript', body: WIDGET }),
    );
    await page.clock.install({ time: NOW });
    await use(new App(page, await page.context().newCDPSession(page), lang, info.line));
  },
});
