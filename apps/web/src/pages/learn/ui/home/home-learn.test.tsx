// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import type { Signal } from '@preact/signals';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { LearnView, Reason, WordState } from '@nekotype/model';
import type { WordKey } from '@nekotype/shared/types';
import { setLocale } from '@/shared/i18n';
import { localDay } from '@/entities/learn';
import { setTrack } from '@/entities/settings';
import type * as HomeLoader from '../../home-loader';
import type { HomeModel } from '../../model/home';
import type { WordsNow } from '../../model/words-now';
import { key, viewOfEvents } from '../../lib/test-util';
import { HomeScreen } from './home-screen';

// The words of the set on the home (P13 plan, D14; design decisions 235–237): what stands for every
// pair of the kana's reason and the words, what Enter starts and where the focus goes. The two models
// are given; each has its own tests.

const home = vi.hoisted((): { model: HomeModel | null } => ({ model: null }));
vi.mock('../../model/home', () => ({ createHomeModel: () => home.model }));

const learn = vi.hoisted((): { view: Signal<LearnView | null> | null } => ({ view: null }));
vi.mock('@/entities/learn', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const signals = await import('@preact/signals');
  learn.view = signals.signal<LearnView | null>(null);
  return { ...actual, learnView: learn.view, learnStatus: signals.signal('ready') };
});

const loader = vi.hoisted((): { load: (() => Promise<HomeLoader.HomePanels>) | null } => ({
  load: null,
}));
vi.mock('../../home-loader', async (original) => {
  const actual = await original<typeof HomeLoader>();
  return { ...actual, loadHomePanels: () => (loader.load ?? actual.loadHomePanels)() };
});
const { loadHomePanels: realPanels } =
  await vi.importActual<typeof HomeLoader>('../../home-loader');
const panels = await realPanels();

const NOW = Date.now();
const DAY = 86_400_000;
const REVIEW: Reason = { kind: 'review', due: 5 };
const NONE = { kind: 'none', nextAt: NOW + 5 * DAY } as const satisfies Reason;
const DUE: WordsNow = { kind: 'due', reviews: 8, fresh: 3 };
const DONE: WordsNow = { kind: 'done', nextDay: localDay(NOW) + 1 };
const WORD: WordState = {
  phase: 'learning',
  right: 0,
  memory: null,
  lastAt: NOW,
  lastDay: 0,
  newDay: 0,
  confused: [],
};

const reason = signal<Reason | null>(null);
const suggest = signal(false);
const asks = signal(false);
const first = signal(false);
const words = signal<WordsNow>({ kind: 'loading' });
const retry = vi.fn();

let container: HTMLDivElement;
const started: string[] = [];

beforeEach(() => {
  reason.value = REVIEW;
  suggest.value = false;
  asks.value = false;
  first.value = false;
  words.value = { kind: 'loading' };
  started.length = 0;
  retry.mockClear();
  home.model = {
    reason,
    canStart: signal(true),
    streak: signal(1),
    first,
    asks,
    suggestKatakana: suggest,
    dispose: () => undefined,
  };
  loader.load = () =>
    Promise.resolve({
      ...panels,
      homeWordsNow: () => ({
        now: words,
        held: signal(null),
        refresh: () => undefined,
        retry,
        dispose: () => undefined,
      }),
    });
  begun(true);
});

afterEach(async () => {
  render(null, container);
  container.remove();
  setTrack('hiragana');
  await setLocale('en');
});

/** Whether the learner has a word in the state. */
function begun(yes: boolean): void {
  if (learn.view === null) throw new Error('no view');
  const map = new Map<WordKey, WordState>(yes ? [['word:いえ', WORD]] : []);
  learn.view.value = { ...viewOfEvents([]), words: map };
}

async function mount(): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  const start = (what: string) => (): void => {
    started.push(what);
  };
  await act(() => {
    render(
      <HomeScreen
        loadFailed={false}
        onStart={start('kana')}
        onStartSession={start('zero')}
        onRead={start('read')}
        onWords={start('words')}
      />,
      container,
    );
  });
  // The panels come by a promise of the effect that asks for them.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const find = (id: string): HTMLElement | null => container.querySelector(`[data-testid="${id}"]`);
const text = (id: string): string | undefined => find(id)?.textContent;
const action = (): HTMLElement => {
  const found = container.querySelector<HTMLElement>('.nk-home__act');
  if (found === null) throw new Error('no action');
  return found;
};
const buttons = (): string[] =>
  Array.from(action().querySelectorAll('button')).map((button) => button.textContent);
/** Enter on what has the focus, as the browser does: a button is clicked. */
async function enter(): Promise<void> {
  const active = document.activeElement;
  await act(() => {
    if (active instanceof HTMLButtonElement) active.click();
  });
}
const cat = (): boolean => action().querySelector('svg') !== null;

describe('home: the kana have a task', () => {
  it.each<[string, WordsNow, string[]]>([
    ['loading', { kind: 'loading' }, ['continueenter']],
    ['none', { kind: 'none' }, ['continueenter']],
    ['due', DUE, ['continueenter', 'learn words']],
    ['done', DONE, ['continueenter']],
    ['failed', { kind: 'failed' }, ['continueenter', 'retry']],
  ])('with the words %s `continue` is the main action, on Enter', async (_name, now, shown) => {
    words.value = now;
    await mount();
    expect(text('home-reason')).toBe('5 kana are due for review');
    expect(buttons()).toEqual(shown);
    expect(document.activeElement?.textContent).toBe('continueenter');
    await enter();
    expect(started).toEqual(['kana']);
  });

  it('`learn words` stands under it with what one word session holds, and starts one', async () => {
    words.value = DUE;
    await mount();
    expect(text('home-learn-numbers')).toBe('8 to review, 3 new');
    const button = action().querySelector<HTMLButtonElement>(
      '[aria-describedby="home-learn-numbers"]',
    );
    expect(button?.className).toContain('border-line-strong');
    await act(() => button?.click());
    expect(started).toEqual(['words']);
  });

  it('a part at 0 is left out', async () => {
    words.value = { kind: 'due', reviews: 0, fresh: 1 };
    await mount();
    expect(text('home-learn-numbers')).toBe('1 new');
    await act(() => {
      words.value = { kind: 'due', reviews: 30, fresh: 0 };
    });
    expect(text('home-learn-numbers')).toBe('30 to review');
  });

  it('done for today: a line with the day of the next check', async () => {
    words.value = DONE;
    await mount();
    expect(text('home-learn-done')).toBe('words: next check tomorrow');
    await act(() => {
      words.value = { kind: 'done', nextDay: localDay(NOW) };
    });
    expect(text('home-learn-done')).toBe('words: next check today');
  });

  it('keeps the place of the row while loading only with a word begun', async () => {
    await mount();
    expect(find('home-learn-place')).not.toBeNull();
    await act(() => {
      begun(false);
    });
    expect(find('home-learn-place')).toBeNull();
  });

  it('words that load later take no focus from `continue`', async () => {
    await mount();
    const before = document.activeElement;
    expect(before?.textContent).toBe('continueenter');
    await act(() => {
      words.value = DUE;
    });
    expect(document.activeElement).toBe(before);
  });
});

describe('home: nothing left for the kana', () => {
  beforeEach(() => {
    reason.value = NONE;
  });

  it('with words due they are the main action: their numbers, Enter, the kana next', async () => {
    words.value = DUE;
    await mount();
    expect(text('home-reason')).toBe('words: 8 to review, 3 new');
    expect(cat()).toBe(false);
    expect(buttons()).toEqual(['learn wordsenter']);
    expect(text('home-next-review')).toMatch(/^kana: next review \w+ \w+, \d/);
    expect(document.activeElement?.textContent).toBe('learn wordsenter');
    await enter();
    expect(started).toEqual(['words']);
  });

  it('`start katakana` is then the second action, and its line follows', async () => {
    words.value = DUE;
    suggest.value = true;
    await mount();
    expect(buttons()).toEqual(['learn wordsenter', 'start katakana']);
    expect(text('home-suggest')).toContain('You can start katakana.');
    expect(document.activeElement?.textContent).toBe('learn wordsenter');
  });

  it.each<[string, WordsNow, string[]]>([
    ['none', { kind: 'none' }, []],
    ['done', DONE, []],
    ['failed', { kind: 'failed' }, ['retry']],
  ])('with the words %s the cat sleeps, and Enter starts nothing', async (_name, now, shown) => {
    words.value = now;
    await mount();
    expect(text('home-reason')).toBe('nothing to review now');
    expect(cat()).toBe(true);
    expect(buttons()).toEqual(shown);
    expect(find('home-learn-done')).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('while they load the place is held and nothing has the focus, with a suggestion too', async () => {
    suggest.value = true;
    await mount();
    expect(find('home-wait')).not.toBeNull();
    expect(find('home-reason')).toBeNull();
    expect(cat()).toBe(false);
    expect(buttons()).toEqual([]);
    expect(document.activeElement).toBe(document.body);
  });

  it.each<[string, WordsNow, string, string]>([
    ['due', DUE, 'learn wordsenter', 'words'],
    ['done', DONE, 'start katakana', ''],
  ])('the main action takes the focus once they are %s', async (_name, now, focused, begins) => {
    suggest.value = true;
    await mount();
    await act(() => {
      words.value = now;
    });
    expect(document.activeElement?.textContent).toBe(focused);
    await enter();
    expect(started.join()).toBe(begins);
  });

  it('the learner who has gone to another part of the page keeps the focus', async () => {
    await mount();
    const radio = container.querySelector<HTMLElement>('[role="radio"]');
    radio?.focus();
    expect(document.activeElement).toBe(radio);
    await act(() => {
      words.value = DUE;
    });
    expect(document.activeElement).toBe(radio);
  });

  it('a review that comes due gives `continue` the focus, and Enter starts what it says', async () => {
    words.value = DUE;
    await mount();
    await act(() => {
      reason.value = REVIEW;
    });
    expect(document.activeElement?.textContent).toBe('continueenter');
    expect(buttons()).toEqual(['continueenter', 'learn words']);
    await enter();
    expect(started).toEqual(['kana']);
  });

  it('names the next review by the day alone when a check of a word comes no later', async () => {
    words.value = DONE;
    await mount();
    expect(text('home-next-review')).toBe('next review: tomorrow');
    // The day of the kana's own review still belongs to the words.
    await act(() => {
      words.value = { kind: 'done', nextDay: localDay(NONE.nextAt) };
    });
    expect(text('home-next-review')).toMatch(/^next review: \w+ \w+$/);
    await act(() => {
      words.value = { kind: 'done', nextDay: localDay(NOW) + 6 };
    });
    expect(text('home-next-review')).toMatch(/^next review: \w+ \w+, \d+:\d+/);
  });
});

describe('home: the first visit of a track', () => {
  beforeEach(() => {
    asks.value = true;
  });

  it.each<[string, Reason]>([
    ['a review', REVIEW],
    ['a new kana', { kind: 'new', key: key('ア'), row: 'katakana:vowels' }],
  ])('has the words under its question, `start from zero` on Enter: %s', async (_name, next) => {
    reason.value = next;
    words.value = DUE;
    await mount();
    expect(buttons()).toEqual(['start from zeroenter', 'take the test', 'learn words']);
    expect(text('home-learn-numbers')).toBe('8 to review, 3 new');
    expect(document.activeElement?.textContent).toBe('start from zeroenter');
    await enter();
    expect(started).toEqual(['zero']);
  });

  it('has the line of the next check, and says nothing of a failure before any answer', async () => {
    words.value = DONE;
    await mount();
    expect(text('home-learn-done')).toBe('words: next check tomorrow');
    await act(() => {
      words.value = { kind: 'failed' };
    });
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      'the words did not load',
    );
    await act(() => {
      first.value = true;
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe('');
  });
});

describe('home: the words did not load', () => {
  it('the notice says so, and `retry` loads them again', async () => {
    words.value = { kind: 'failed' };
    await mount();
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'the words did not load. check the connection.retry',
    );
    await act(() => action().querySelector<HTMLElement>('[role="status"] button')?.click());
    expect(retry).toHaveBeenCalledOnce();
  });

  it('so do the panels they come with, and `retry` then asks for the panels', async () => {
    reason.value = NONE;
    words.value = DUE;
    const works = loader.load;
    loader.load = () => Promise.reject(new Error('offline'));
    await mount();
    expect(text('home-reason')).toBe('nothing to review now');
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      'the words did not load',
    );
    loader.load = works;
    await act(async () => {
      action().querySelector<HTMLElement>('[role="status"] button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(text('home-reason')).toBe('words: 8 to review, 3 new');
    expect(retry).not.toHaveBeenCalled();
  });
});

describe('home: the words in Russian', () => {
  it.each<[number, string]>([
    [1, '8 повторить, 1 новое'],
    [3, '8 повторить, 3 новых'],
    [5, '8 повторить, 5 новых'],
  ])('%i new', async (fresh, line) => {
    await setLocale('ru');
    words.value = { kind: 'due', reviews: 8, fresh };
    await mount();
    expect(text('home-learn-numbers')).toBe(line);
    expect(buttons()).toEqual(['продолжитьenter', 'учить слова']);
    await act(() => {
      reason.value = NONE;
    });
    expect(text('home-reason')).toBe(`слова: ${line}`);
    expect(text('home-next-review')).toMatch(/^каны: повторение /);
    await act(() => {
      words.value = DONE;
      reason.value = REVIEW;
    });
    expect(text('home-learn-done')).toBe('слова: проверка завтра');
  });
});
