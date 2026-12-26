// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Fragment, createRef, options, render } from 'preact';
import type { VNode } from 'preact';
import { act } from 'preact/test-utils';
import { DAY_MS, wordEntry } from '@nekotype/model';
import type { WordRoundItem } from '@nekotype/model/session';
import type { RuleKey } from '@nekotype/shared/types';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import type { WordItem } from '@/entities/prompt';
import { MEANING_GUARD_MS } from '../lib/constants';
import {
  Clock0,
  Timers,
  hintsOf,
  key as kanaKey,
  learnKana,
  loadedSetOf,
  noWords,
  readyStore,
  seededRng,
} from '../lib/test-util';
import type { SetRow } from '../lib/test-util';
import type { Strictness } from '../lib/prompt';
import { createWordKit } from '../model/meaning';
import { createLearnSession } from '../model/session';
import type { LearnSession, TaskView } from '../model/session';
import { SessionScreen } from './session-screen';
import { roundListSize, wordsBreakProps, wordsRoundTitle } from './session-meaning';

// The screens of a word session (P13 plan, D12; design decisions 226–232), on the real core.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

await loadDictionaryPart('session');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const TZ = -new Date().getTimezoneOffset();

let container: HTMLDivElement;
let coarse = false;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  coarse = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('coarse') && coarse,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(async () => {
  render(null, container);
  container.remove();
  vi.unstubAllGlobals();
  await setLocale('en');
});

const one = (selector: string): HTMLElement => {
  const found = container.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`no ${selector}`);
  return found;
};
const text = (selector: string): string | null =>
  container.querySelector(selector)?.textContent ?? null;
const live = (): string | null => text('[aria-live="polite"].sr-only');
const cards = (): HTMLButtonElement[] => [
  ...container.querySelectorAll<HTMLButtonElement>('.nk-opt'),
];
const button = (name: string): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
};

type Setup = {
  readonly rows: readonly SetRow[];
  /** Introduced the day before: their checks are due. */
  readonly due?: readonly string[];
  readonly rules?: readonly RuleKey[];
  /** Kana learned besides あ–こ. */
  readonly kana?: string;
  readonly strictness?: Strictness;
};

/** A word session on screen, at its first task. */
async function open({ rows, due = [], rules = [], kana = '', strictness = 'learner' }: Setup) {
  const clock = new Clock0();
  const timers = new Timers();
  const store = await readyStore(clock, timers);
  store.startSession();
  for (const each of 'あいうえおかきくけこ' + kana) learnKana(store, clock, each);
  for (const rule of rules) store.introduce(rule);
  store.endSession();
  store.startWords();
  for (const each of due) store.introduce(`word:${each}`);
  clock.time += DAY_MS;
  timers.drain();
  const loaded = loadedSetOf(rows);
  const items = new Map<string, WordItem>(
    [...loaded.byText].map(([each, set]) => [
      each,
      {
        id: `w:hiragana:${each}`,
        text: each,
        meaning: 'dictionary',
        short: 'dictionary',
        set,
        ...hintsOf(each),
      },
    ]),
  );
  const rng = seededRng(3);
  const session: LearnSession = createLearnSession({
    track: 'hiragana',
    ...noWords,
    items,
    store,
    clock,
    scheduler: timers,
    rng,
    audio: { play: () => undefined },
    strictness: () => strictness,
  });
  const ref = createRef<HTMLInputElement>();
  const onEnd = vi.fn<() => void>();
  await act(() => {
    render(
      <>
        <input ref={ref} />
        <SessionScreen session={session} inputRef={ref} onLeave={() => undefined} onEnd={onEnd} />
      </>,
      container,
    );
  });
  session.startWords(createWordKit({ loaded, track: 'hiragana', rng, tz: TZ }));
  await act(tick);

  const press = (key: string, code = ''): void => {
    ref.current?.dispatchEvent(
      new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }),
    );
  };
  /** Runs the timers pending now, once: an answer's record, not the pause after it. */
  const flush = (): Promise<void> =>
    act(async () => {
      timers.flush();
      await tick();
    });
  const type = async (romaji: string): Promise<void> => {
    clock.time += 900;
    for (const char of romaji) press(char);
    await flush();
  };
  const enter = async (): Promise<void> => {
    press('Enter');
    // The introduction of a word is deferred.
    if (session.phase.value === 'answered') await flush();
    else await act(tick);
  };
  const question = (): Extract<TaskView, { kind: 'meaning' }> => {
    const task = session.task.value;
    if (task?.kind !== 'meaning') throw new Error('no question');
    return task;
  };
  /** Presses the number of the option `by` places after the right one. */
  const choose = async (by: number): Promise<void> => {
    clock.time += MEANING_GUARD_MS;
    const n = String(((question().right + by) % 4) + 1);
    press(n, `Digit${n}`);
    await flush();
  };
  return { clock, session, onEnd, press, type, enter, flush, question, choose };
}

const AO: SetRow = { text: 'あお', hint: { en: 'blue, not いえ', ru: 'синий' } };

describe('a new word (decision 230)', () => {
  it('has its caption, the line of the session and no render for a key', async () => {
    const { press } = await open({ rows: [AO, { text: 'いえ' }] });
    expect(text('[data-testid="task-session"]')).toBe('words · 1 of 2');
    expect(one('.nk-task').className).toContain('nk-task--words');
    expect(text('.nk-task__caption')).toBe('new word');
    expect(one('.nk-task__caption').className).not.toContain('is-quiet');
    expect(live()).toBe('new word あお: type its romaji');

    const names: string[] = [];
    const before = options.diffed?.bind(options);
    options.diffed = (vnode: VNode) => {
      if (typeof vnode.type === 'function' && vnode.type !== Fragment) names.push(vnode.type.name);
      before?.(vnode);
    };
    press('x');
    press('a');
    await tick();
    if (before) options.diffed = before;
    else delete options.diffed;
    expect(names).toEqual([]);
  });

  it('read, offers two actions; Enter shows the meaning with its hint and the report', async () => {
    const { type, enter } = await open({ rows: [AO] });
    await type('ao');
    expect(text('.nk-word__reading')).toBe('ao');
    expect(text('.nk-word__meaning')).toBeNull();
    expect(text('.nk-task__foot')).toBe('enter show the meaning1 I already know itclick to focus');
    expect(live()).toBe('ao · enter: show the meaning · 1: I already know it');
    await enter();
    expect(text('.nk-word__meaning')).toBe('meaning of あお');
    expect(text('.nk-task__feedback')).toBe('blue, not いえ');
    expect(one('.nk-task').className).not.toContain('is-wrong');
    expect(text('.nk-task__foot')).toBe('enter nextreport a problem');
    expect(live()).toBe('ao · meaning of あお');
  });

  it('asks its meaning on the key 1', async () => {
    const { type, press, session } = await open({ rows: [AO] });
    await type('ao');
    await act(() => {
      press('1', 'Digit1');
    });
    expect(session.task.value?.kind).toBe('meaning');
    expect(cards()).toHaveLength(4);
  });

  it('has two buttons on a touch screen, each for its own step', async () => {
    coarse = true;
    const known = await open({ rows: [AO] });
    await known.type('ao');
    expect(live()).toBe('ao · show the meaning · I already know it');
    expect(button('I already know it').className).toContain('nk-task__second');
    await act(() => {
      button('I already know it').click();
    });
    expect(known.session.task.value?.kind).toBe('meaning');

    render(null, container);
    const shown = await open({ rows: [AO] });
    await shown.type('ao');
    await act(() => {
      button('show the meaning').click();
    });
    await shown.flush();
    expect(text('.nk-word__meaning')).toBe('meaning of あお');
  });

  it('read wrong, compares the kana, then marks it over the meaning, with no second action', async () => {
    const { type, enter } = await open({ rows: [AO] });
    await type('qqao');
    expect(text('.nk-task__caption')).toBe('new word · あお');
    expect(text('.nk-task__foot')).not.toContain('I already know it');
    await enter();
    expect(one('.nk-task').className).toContain('is-wrong');
    expect(text('.nk-word__t.is-wrong')).toBe('あ');
    expect(one('.nk-word__kana').className).toContain('is-marked');
    expect(text('.nk-word__meaning')).toBe('meaning of あお');
    expect(text('.nk-task__promise')).toBe('あ comes back at the end of the session');
    // Below 640px the promise gives way to the report (231).
    expect(container.querySelector('.nk-task__foot-promise')).toBeNull();
    expect(button('report a problem')).toBeDefined();
  });

  it('is in the language of the interface', async () => {
    const { type, enter } = await open({ rows: [AO] });
    await act(async () => {
      await setLocale('ru');
    });
    await type('ao');
    expect(text('.nk-task__foot')).toContain('показать значение');
    expect(text('.nk-task__foot')).toContain('уже знаю');
    await enter();
    expect(text('.nk-word__meaning')).toBe('значение あお');
    expect(one('.nk-word__meaning').getAttribute('lang')).toBe('ru');
    expect(text('.nk-task__feedback')).toBe('синий');
  });
});

describe('a particle inside a word (decision 252)', () => {
  const rows = [{ text: 'こんにちは' }];
  const kana = 'んにちは';

  it('has its line under the meaning of a new word, and a screen reader hears it after', async () => {
    const { type, enter } = await open({ rows, kana });
    await type('konnichiha');
    expect(text('.nk-word__reading')).toBe('konnichiwa');
    expect(text('.nk-word__line')).toBeNull();
    await enter();
    expect(text('.nk-word__line')).toBe('は is a particle here: read wa');
    expect(text('.nk-task__feedback')).toBeNull();
    expect(live()).toBe('konnichiwa · meaning of こんにちは · は is a particle here: read wa');
  });

  it('names the keys in strict mode, where they differ, in the language of the interface', async () => {
    const { type, enter } = await open({ rows, kana, strictness: 'ime' });
    await type('konnnichiha');
    await enter();
    expect(text('.nk-word__reading')).toBe('konnnichiwa');
    expect(text('.nk-word__line')).toBe('は is a particle: read wa, typed ha');
    await act(async () => {
      await setLocale('ru');
    });
    expect(text('.nk-word__line')).toBe('は — частица: читается wa, вводится ha');
  });

  it('after a wrong meaning stands under the card; after a right one nowhere', async () => {
    const wrong = await open({ rows, kana, due: ['こんにちは'] });
    await wrong.type('konnichiwa');
    expect(text('.nk-word__line')).toBeNull();
    await wrong.choose(1);
    expect(text('.nk-word__line')).toBeNull();
    expect(text('.nk-task__feedback .nk-task__fb-line')).toBe('は is a particle here: read wa');

    render(null, container);
    const right = await open({ rows, kana, due: ['こんにちは'] });
    await right.type('konnichiwa');
    await right.choose(0);
    expect(container.textContent).not.toContain('particle');
  });

  it('after `I don’t know` stands under the meaning', async () => {
    const { type, press, flush, clock } = await open({ rows, kana, due: ['こんにちは'] });
    await type('konnichiwa');
    clock.time += MEANING_GUARD_MS;
    press('Escape');
    await flush();
    expect(text('.nk-word__line')).toBe('は is a particle here: read wa');
    expect(live()).toBe('konnichiwa · meaning of こんにちは · は is a particle here: read wa');
  });
});

describe('the end of a word session', () => {
  it('is reported to the page once', async () => {
    const { type, question, choose, flush, session, onEnd } = await open({
      rows: [AO, { text: 'いえ' }],
      due: ['あお', 'いえ'],
    });
    // Both checks right: there is no round, and the session ends with the last answer.
    for (let asked = 0; asked < 2; asked += 1) {
      const task = session.task.value;
      await type(task?.kind === 'word' && task.text === 'いえ' ? 'ie' : 'ao');
      expect(question().kind).toBe('meaning');
      expect(onEnd).not.toHaveBeenCalled();
      await choose(0);
      // The pause after a right answer.
      await flush();
    }
    expect(session.phase.value).toBe('words');
    expect(onEnd).toHaveBeenCalledOnce();
  });
});

describe('a check (decisions 226–229, 231)', () => {
  const rows = [AO, { text: 'いえ' }];

  it('has a quiet caption, then asks for the meaning without the reading', async () => {
    const { type, question, choose, press } = await open({ rows, due: ['あお'] });
    expect(text('.nk-task__caption.is-quiet')).toBe('word');
    expect(live()).toBe('type the romaji of あお');
    await type('ao');
    expect(text('.nk-task__caption.is-quiet')).toBe('what does it mean?');
    expect(live()).toBe('what does あお mean? keys 1 to 4');
    expect(one('.nk-word__kana').getAttribute('aria-label')).toBe('あお');
    expect(text('.nk-word__reading')?.trim()).toBe('');
    expect(cards().map((card) => card.textContent)).toEqual(
      question().options.map((option, i) => `${String(i + 1)}${option.meaning.en}`),
    );
    expect(text('.nk-task__foot')).toContain("esc I don't know");
    // The double tap and the held key of the screen before it answer nothing.
    press('1', 'Digit1');
    expect(cards().some((card) => card.disabled)).toBe(false);
    await choose(0);
    const { right } = question();
    expect(cards().map((card) => card.className.includes('is-correct'))).toEqual(
      [0, 1, 2, 3].map((i) => i === right),
    );
    expect(cards()[right]?.getAttribute('aria-label')).toBe('meaning of あお, right');
    expect(text('.nk-task__foot')).toBe('click to focus');
    expect(container.querySelector('.nk-task__feedback')).toBeNull();
  });

  it('answered wrong leaves the chosen and the right meaning, each under its name', async () => {
    const { type, question, choose } = await open({ rows, due: ['あお'] });
    await type('ao');
    const { options: shown, right } = question();
    const chosen = shown[(right + 1) % 4]?.meaning.en ?? '';
    await choose(1);
    expect([...container.querySelectorAll('.nk-optn')].map((each) => each.textContent)).toEqual([
      `you chose${chosen}`,
      'the right meaningmeaning of あお',
    ]);
    expect(cards().map((card) => card.className)).toEqual([
      expect.stringContaining('is-wrong'),
      expect.stringContaining('is-reveal'),
    ]);
    expect(one('.nk-task').className).toContain('is-wrong');
    expect(text('.nk-word__reading')).toBe('ao');
    expect(text('.nk-task__feedback .sr-only')).toBe(
      `you chose ${chosen} · it means meaning of あお`,
    );
    expect(text('.nk-task__feedback .nk-task__fb-line')).toBe('blue, not いえ');
    expect(text('.nk-task__promise')).toBe('あお comes back at the end of the session');
    expect(text('.nk-task__foot')).toBe('enter nextreport a problem');
    expect(container.querySelectorAll('.nk-task__tick.is-miss')).toHaveLength(1);
  });

  it.each(['Escape', 'button'])('shows the right meaning alone, nothing red (%s)', async (by) => {
    coarse = by === 'button';
    const { type, press, clock, flush } = await open({ rows, due: ['あお'] });
    await type('ao');
    clock.time += MEANING_GUARD_MS;
    if (by === 'button') button("I don't know").click();
    else press('Escape');
    await flush();
    expect(cards()).toEqual([]);
    expect(text('.nk-word__meaning')).toBe('meaning of あお');
    expect(text('.nk-word__reading')).toBe('ao');
    expect(one('.nk-task').className).not.toContain('is-wrong');
    expect(container.querySelector('.is-miss')).toBeNull();
    expect(text('.nk-task__promise')).toBe('あお comes back at the end of the session');
    expect(live()).toBe('ao · meaning of あお');
  });

  it('read wrong says that the meaning comes later, and asks nothing', async () => {
    const { type, enter } = await open({ rows, due: ['あお', 'いえ'] });
    await type('qqao');
    expect(text('.nk-task__caption')).toBe('word · あお');
    await enter();
    expect(text('.nk-word__meaning.is-dim')).toBe('the meaning comes later');
    expect(text('[data-testid="task-session"]')).toBe('words · 1 of 3');
    expect(live()).toBe('ao · the meaning comes later');
    expect(text('.nk-task__foot')).not.toContain('report');
    // Nothing takes its place, so on a phone the promise stands in the key line.
    expect(text('.nk-task__foot-promise')).toBe('あ comes back at the end of the session');
  });

  it('with a rule broken shows the rule under the quiet caption, then asks', async () => {
    const { type, enter } = await open({
      rows: [{ text: 'いっき' }],
      due: ['いっき'],
      rules: ['rule:sokuon'],
    });
    await type('ikiki');
    expect(text('.nk-task__caption.is-quiet')).toBe('word · rule');
    expect(text('.nk-word__rule')).toBe('っ');
    await enter();
    expect(cards()).toHaveLength(4);
  });
});

describe('the round (decision 232)', () => {
  const kana: WordRoundItem = { kind: 'kana', key: kanaKey('だ') };
  const word = (kind: 'new' | 'missed', of: string): WordRoundItem => {
    const entry = wordEntry(of);
    if (entry === null) throw new Error(`${of} is no word`);
    return {
      kind,
      word: { key: `word:${of}`, entry, also: null, cls: 'noun', groups: [] },
    };
  };
  const [fresh, other] = [word('new', 'かかる'), word('new', 'テレビ')];
  const [missed, second] = [word('missed', 'くださる'), word('missed', 'マッチ')];

  const EACH = 'each comes back once, then the end';
  const ONE = 'one question, then the end';
  it.each<readonly [readonly WordRoundItem[], string, string, string]>([
    [[fresh, other], 'once more: the new words', 'round · 2 words', EACH],
    [[kana, kana], 'once more: the kana you missed', 'round · 2 kana', EACH],
    [[missed, second], 'once more: the words you missed', 'round · 2 words', EACH],
    [[kana, missed], 'once more: the kana and words you missed', 'round · 2 tasks', EACH],
    [[kana, fresh], 'once more: new words and errors', 'round · 2 tasks', EACH],
    [[fresh, missed], 'once more: new words and errors', 'round · 2 words', EACH],
    [[fresh], 'once more: the new word', 'round · 1 word', ONE],
    [[missed], 'once more: the word you missed', 'round · 1 word', ONE],
    [[kana], 'once more: the kana you missed', 'round · 1 kana', ONE],
  ])('%#: says what comes back and how many', (items, title, line, end) => {
    const { progress, stage } = wordsBreakProps(items, () => undefined);
    render(
      <>
        <p data-testid="line">{progress}</p>
        {stage}
      </>,
      container,
    );
    expect(wordsRoundTitle(items)).toBe(title);
    expect(text('h2')).toBe(title);
    expect(text('[data-testid="line"]')).toBe(line);
    expect(text('.nk-break__d')).toBe(end);
  });

  it('counts its tasks in Russian', async () => {
    await setLocale('ru');
    const lineOf = (count: number): string | null => {
      const items = [kana, ...Array.from({ length: count - 1 }, () => missed)];
      render(<p>{wordsBreakProps(items, () => undefined).progress}</p>, container);
      return text('p');
    };
    expect(lineOf(3)).toBe('повтор · 3 задания');
    expect(lineOf(6)).toBe('повтор · 6 заданий');
  });

  it('makes a longer list smaller, and on a phone gives the place of the cat to it', () => {
    const words = (count: number): string[] => Array.from({ length: count }, () => 'かかる');
    expect(roundListSize(words(2))).toEqual({ className: 'text-jp-test-sm', cat: true });
    expect(roundListSize(words(4))).toMatchObject({ cat: true });
    expect(roundListSize(words(5))).toMatchObject({ cat: false });
    expect(roundListSize(words(5)).className).toContain('text-jp-cell max-sm:text-jp-cell ');
    expect(roundListSize(words(12)).className).toContain('max-sm:text-jp-cell-sm is-long');
  });

  it('opens with its list, then asks the new word alone', async () => {
    const { type, enter } = await open({ rows: [AO] });
    await type('ao');
    await enter();
    await enter();
    expect(one('.nk-task').dataset['kind']).toBe('break');
    expect(text('.nk-break__list')).toBe('あお');
    expect(live()).toBe('once more: the new word');
    await enter();
    expect(text('[data-testid="task-session"]')).toBe('round · 1 of 1');
    expect(cards()).toHaveLength(4);
  });
});
