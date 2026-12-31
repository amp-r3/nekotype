// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef, Fragment, options, render } from 'preact';
import type { VNode } from 'preact';
import { act } from 'preact/test-utils';
import { loadSentences } from '@/entities/prompt';
import type { Sentence } from '@/entities/prompt';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { MEANING_GUARD_MS } from '../lib/constants';
import type { Strictness } from '../lib/prompt';
import { clearReadIds, readIds } from '../lib/read-sentences';
import {
  Clock0,
  Timers,
  learnKana,
  noWords,
  readyStore,
  seededRng,
  fakeSound,
} from '../lib/test-util';
import { createSentenceKit } from '../model/sentences';
import { createLearnSession } from '../model/session';
import { streamLine } from '../model/stream';
import { loadSentencesUi } from './sentences-loader';
import { SessionScreen } from './session-screen';
import { sentenceView } from './session-sentences';

// The steps of a sentence on the screen (P15 plan, D12, D14; design decisions 247, 253, 257,
// 259, 261–263).

// The report dialog waits for its styles, which happy-dom does not load.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

await loadDictionaryPart('session');
await loadSentencesUi();
const SENTENCES = await loadSentences();

const row = (text: string): Sentence => {
  const found = SENTENCES.find((sentence) => sentence.text === text);
  if (found === undefined) throw new Error(`no ${text}`);
  return found;
};
/** A form, a note and a particle under its translation. */
const MASK = row('マスクを していますか？');
const COOL = row('かっこいい！');
/** A form, a note and は, typed with another key in strict mode. */
const TIE = row('ネクタイは しません。');
/** A note with no kana of its own. */
const WHERE = row('ここは どこ？');
/** A note whose term is not kana alone. */
const TENNIS = row('テニスが したいのですが。');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('a sentence of a reading on the screen', () => {
  let container: HTMLDivElement;
  let input: HTMLInputElement;
  let clock: Clock0;
  let timers: Timers;

  beforeEach(() => {
    clearReadIds();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    render(null, container);
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await setLocale('en');
  });

  /** A reading of `sentences` on screen, on its first step unless it is to stay on the screen before. */
  async function mount(
    sentences: readonly Sentence[],
    strictness: Strictness = 'learner',
    stay = false,
  ) {
    clock = new Clock0();
    timers = new Timers();
    const store = await readyStore(clock, timers);
    store.startSession();
    for (const kana of 'すスか') learnKana(store, clock, kana);
    store.endSession();
    timers.drain();
    const session = createLearnSession({
      track: 'hiragana',
      ...noWords,
      store,
      clock,
      scheduler: timers,
      rng: seededRng(5),
      ...fakeSound(),
      strictness: () => strictness,
    });
    const ref = createRef<HTMLInputElement>();
    await act(() => {
      render(
        <>
          <input ref={ref} />
          <SessionScreen
            session={session}
            inputRef={ref}
            onLeave={() => undefined}
            onEnd={() => undefined}
          />
        </>,
        container,
      );
    });
    session.startReading([], createSentenceKit(sentences));
    await act(tick);
    if (ref.current === null) throw new Error('no input');
    input = ref.current;
    if (!stay) {
      press('Enter');
      await act(tick);
    }
    return session;
  }

  const press = (key: string, target: EventTarget = input): void => {
    const code = /^\d$/.test(key) ? `Digit${key}` : '';
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }),
    );
  };
  const settle = (): Promise<void> =>
    act(async () => {
      timers.drain();
      await tick();
    });
  const typeKeys = (keys: string): void => {
    clock.time += 900;
    for (const key of keys) press(key);
  };
  /** Types a line to its recall. */
  const typeLine = async (keys: string): Promise<void> => {
    typeKeys(keys);
    await settle();
  };
  /** From the recall to the translation, once their guards are over. */
  const toAnswer = async (): Promise<void> => {
    clock.time += MEANING_GUARD_MS;
    press('Enter');
    await act(tick);
    clock.time += MEANING_GUARD_MS;
  };

  const texts = (selector: string): (string | null)[] =>
    [...container.querySelectorAll(selector)].map((element) => element.textContent);
  const text = (selector: string): string | null | undefined =>
    container.querySelector(selector)?.textContent;
  const live = (): string | null | undefined => text('p[aria-live="polite"]');
  const answers = (): HTMLButtonElement[] => [
    ...container.querySelectorAll<HTMLButtonElement>('.nk-task__card .nk-opt--meaning'),
  ];
  const line = (): Element | null => container.querySelector('.nk-line');
  /** The notes, each its kana and what it is. */
  const notes = (): (string | null)[][] => {
    const cells = texts('.nk-line__notes > *');
    return cells.flatMap((cell, i) => (i % 2 === 0 ? [[cell, cells[i + 1] ?? null]] : []));
  };
  const group = (): string | null | undefined =>
    container.querySelector('.nk-task__options')?.getAttribute('aria-label');
  const touch = (): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('pointer: coarse'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  };

  const intro = () => ({
    line: text('[data-testid="task-session"]'),
    title: text('.nk-break__t'),
    lines: texts('.nk-break__text p'),
    start: text('.nk-task__stage button'),
  });

  it('opens with what the sentences are made of, what to do and what comes back (258)', async () => {
    const session = await mount([COOL], 'learner', true);
    expect(intro()).toEqual({
      line: 'reading · 1 task',
      title: 'now for sentences',
      lines: [
        'They are made of words you have learned.',
        'Type the line, recall what it means and compare with the translation.',
        'If the translation is not clear, the sentence comes back at the end.',
      ],
      start: 'startenter',
    });
    expect(live()).toBe([intro().title, ...intro().lines].join(' · '));
    // The cat is for wide screens only.
    expect(
      container.querySelector('.nk-task__stage svg')?.classList.contains('max-sm:hidden'),
    ).toBe(true);
    await act(() => container.querySelector<HTMLButtonElement>('.nk-task__stage button')?.click());
    await act(tick);
    expect(session.task.value).toMatchObject({ kind: 'sentence', n: 1, step: 'type' });
  });

  it('has that screen in Russian too', async () => {
    await setLocale('ru');
    await mount([COOL], 'learner', true);
    expect(intro()).toEqual({
      line: 'чтение · 1 задание',
      title: 'теперь предложения',
      lines: [
        'Они из слов, которые вы уже выучили.',
        'Наберите строку, вспомните, что она значит, и сравните с переводом.',
        'Если перевод непонятен, предложение вернётся в конце чтения.',
      ],
      start: 'начатьenter',
    });
  });

  it('is typed by word: its kana in groups, the place of the readings kept, the caret in its first', async () => {
    await mount([MASK]);
    expect(live()).toBe('type the romaji of the sentence マスクを していますか？');
    expect(line()?.getAttribute('aria-label')).toBe(MASK.text);
    expect(text('.nk-task__caption')).toBe('sentence');
    expect(container.querySelector('.nk-task__caption')?.classList.contains('is-quiet')).toBe(true);
    expect(texts('.nk-line__group .nk-word__kana')).toEqual(['マスクを', 'していますか？']);
    expect(texts('.nk-word__reading')).toEqual(['\u00a0', '\u00a0']);
    expect(container.querySelectorAll('[data-task-caret]')).toHaveLength(1);
    // The space is a token of the engine, drawn empty: the numbers of the tokens are the engine's.
    expect(container.querySelectorAll('[data-task-token]')).toHaveLength(12);
    for (const later of ['.nk-line__ask', '.nk-line__meaning', '.nk-task__options']) {
      expect(container.querySelector(later)).toBeNull();
    }
    expect(container.querySelector('.nk-task__report')).toBeNull();
  });

  it('renders nothing for a key, Esc and Backspace among them, and once for the line typed', async () => {
    await mount([MASK]);
    const before = options.diffed?.bind(options);
    let names: string[] = [];
    options.diffed = (vnode: VNode) => {
      if (typeof vnode.type === 'function' && vnode.type !== Fragment) names.push(vnode.type.name);
      before?.(vnode);
    };
    try {
      for (const key of ['q', 'Backspace', 'Escape', ...Array.from('masukuoshiteimasuka')]) {
        press(key);
        await tick();
      }
      expect(names).toEqual([]);
      // The caret stands after the last kana, and the tokens before it are typed.
      expect(container.querySelectorAll('.nk-word__t.is-typed').length).toBeGreaterThanOrEqual(11);
      names = [];
      timers.drain();
      await tick();
      expect(names.filter((name) => name === 'SessionScreen')).toHaveLength(1);
    } finally {
      if (before) options.diffed = before;
      else delete options.diffed;
    }
  });

  it('asks what it means under its reading, and Enter shows the translation (259)', async () => {
    const session = await mount([MASK]);
    await typeLine('masukuoshiteimasuka');
    expect(texts('.nk-word__reading')).toEqual(['masukuo', 'shiteimasuka']);
    expect(text('.nk-line__q')).toBe('what does it mean?');
    expect(text('.nk-line__d')).toBe('recall it and check the translation');
    expect(container.querySelector('.nk-line__ask svg')).not.toBeNull();
    // One card in the place of the answers, the line of their question empty; no other action.
    expect(answers().map((card) => card.textContent)).toEqual(['entershow the translation']);
    expect(container.querySelector('.nk-task__question.is-empty')).not.toBeNull();
    expect(text('.nk-task__foot')).toBe('');
    expect(container.querySelector('.is-typed')).toBeNull();
    expect(container.querySelector('.nk-task__feedback')).toBeNull();
    expect(live()).toBe(
      [
        'masukuo shiteimasuka',
        'what does it mean?',
        'recall it and check the translation',
        'enter: show the translation',
      ].join(' · '),
    );
    // A second Enter of the same hand is not for this screen.
    press('Enter');
    await act(tick);
    expect(session.word.value?.kind).toBe('recall');
    await toAnswer();
    expect(answers()).toHaveLength(2);
  });

  it('gives the translation, the form, the note and the particle in this order, and two answers', async () => {
    await mount([MASK]);
    await typeLine('masukuoshiteimasuka');
    await toAnswer();
    expect(text('.nk-line__meaning')).toBe('Are you wearing a mask?');
    expect(container.querySelector('.nk-line__meaning')?.getAttribute('lang')).toBe('en');
    expect(container.querySelector('.nk-line__ask')).toBeNull();
    expect(notes()).toEqual([
      ['しています', 'from する: polite "-ing"'],
      ['マスクを する', 'to wear a mask'],
      ['を', 'a particle: read o'],
    ]);
    // Each kana in the Japanese face, the romaji in its own.
    expect(texts('.nk-line__notes [lang="ja"]')).toEqual([
      'しています',
      'する',
      'マスクを',
      'する',
      'を',
    ]);
    expect(texts('.nk-line__notes .mono-inline')).toEqual(['o']);
    // On a phone three notes hide the reading (264).
    expect(line()?.parentElement?.classList.contains('is-full')).toBe(true);
    // A choice under its question (257, 262), each answer with what follows; none is right or wrong.
    expect(text('.nk-task__question')).toBe('is it clear now?');
    expect(group()).toBe('is it clear now?');
    expect(answers().map((card) => card.textContent)).toEqual([
      '1once more at the end',
      '2got it go on',
    ]);
    expect(answers().every((card) => card.classList.contains('is-idle') && !card.disabled)).toBe(
      true,
    );
    // The report is the whole key line.
    expect(texts('.nk-task__foot > *')).toEqual(['report a problem']);
    expect(live()).toBe(
      [
        'Are you wearing a mask?',
        'しています: from する: polite "-ing"',
        'マスクを する: to wear a mask',
        'を: a particle: read o',
        'is it clear now?',
        '1: once more, at the end',
        '2: got it, go on',
      ].join(' · '),
    );
    expect(container.querySelector('.nk-task')?.classList.contains('is-held')).toBe(true);
  });

  it('is in Russian too', async () => {
    await setLocale('ru');
    await mount([MASK]);
    expect(live()).toBe('наберите ромадзи предложения マスクを していますか？');
    expect(text('.nk-task__caption')).toBe('предложение');
    await typeLine('masukuoshiteimasuka');
    expect(live()).toBe(
      [
        'masukuo shiteimasuka',
        'что это значит?',
        'вспомните и сравните с переводом',
        'enter: показать перевод',
      ].join(' · '),
    );
    expect(text('.nk-line__q')).toBe('что это значит?');
    expect(text('.nk-line__d')).toBe('вспомните и сравните с переводом');
    await toAnswer();
    expect(text('.nk-line__meaning')).toBe('Вы в маске?');
    expect(container.querySelector('.nk-line__meaning')?.getAttribute('lang')).toBe('ru');
    expect(notes()).toEqual([
      ['しています', 'от する: вежливое «сейчас»'],
      ['マスクを する', 'носить маску'],
      ['を', 'частица: читается o'],
    ]);
    expect(group()).toBe('теперь понятно?');
    expect(answers().map((card) => card.textContent)).toEqual([
      '1ещё раз в конце чтения',
      '2понятно идём дальше',
    ]);
    expect(live()).toBe(
      [
        'Вы в маске?',
        'しています: от する: вежливое «сейчас»',
        'マスクを する: носить маску',
        'を: частица: читается o',
        'теперь понятно?',
        '1: ещё раз, в конце чтения',
        '2: понятно, идём дальше',
      ].join(' · '),
    );
  });

  it.each([
    ['en', 'a particle: read wa, typed ha'],
    ['ru', 'частица wa, вводится ha'],
  ] as const)('says in strict mode which keys a particle takes, in %s', async (lang, said) => {
    await setLocale(lang);
    await mount([TIE], 'ime');
    await typeLine('nekutaihashimasen');
    expect(texts('.nk-word__reading')).toEqual(['nekutaiwa', 'shimasen']);
    await toAnswer();
    expect(notes()).toHaveLength(3);
    expect(notes().at(-1)).toEqual(['は', said]);
    expect(live()).toContain(` · は: ${said} · `);
  });

  it.each([
    ['en', 'literally', '"where is here?"', 'が at the end', 'softens the request'],
    ['ru', 'дословно', '«здесь — это где?»', 'が в конце', 'смягчает просьбу'],
  ] as const)(
    'has the term of a note in the language of the interface, in %s',
    async (lang, literally, where, ga, softens) => {
      await setLocale(lang);
      await mount([WHERE]);
      await typeLine('kokohadoko');
      await toAnswer();
      expect(notes()[0]).toEqual([literally, where]);
      expect(notes()).toHaveLength(2);
      // A word of the interface is not Japanese.
      expect(container.querySelector('.nk-line__term [lang="ja"]')?.textContent).toBe('は');
      expect(line()?.parentElement?.classList.contains('is-full')).toBe(false);
      const answer = { kind: 'sentence', n: 1, round: null, step: 'answer' } as const;
      const { props } = sentenceView(
        {
          ...answer,
          sentence: TENNIS,
          line: streamLine(TENNIS, 'learner'),
          marks: {},
          mnemonics: [],
        },
        null,
        false,
      );
      render(<div>{props.stage}</div>, container);
      expect(notes().at(-1)).toEqual([ga, softens]);
    },
  );

  it('has no notes under a translation that needs none', async () => {
    await mount([COOL]);
    await typeLine('kakkoii');
    await toAnswer();
    expect(text('.nk-line__meaning')).toBe('Cool!');
    expect(container.querySelector('.nk-line__notes')).toBeNull();
    expect(live()).toBe('Cool! · is it clear now? · 1: once more, at the end · 2: got it, go on');
  });

  it('marks a wrong kana in the recall and with the translation, with its promise and no comparison', async () => {
    await mount([MASK]);
    await typeLine('maqqsukuoshiteimasuka');
    const wrong = (): (string | null)[] => texts('.nk-word__t.is-wrong');
    const red = (): boolean =>
      container.querySelector('.nk-task')?.classList.contains('is-wrong') === true;
    expect(wrong()).toEqual(['ス']);
    expect(red()).toBe(true);
    expect(line()?.classList.contains('is-marked')).toBe(true);
    expect(container.querySelector('.nk-task__compare')).toBeNull();
    expect(text('.nk-task__promise')).toBe('ス comes back at the end of the reading');
    await toAnswer();
    expect(wrong()).toEqual(['ス']);
    expect(red()).toBe(true);
    expect(container.querySelector('.nk-task__promise')).toBeNull();
    expect(container.querySelectorAll('.nk-task__tick.is-miss')).toHaveLength(1);
  });

  it('takes only its two answers: no Enter, Space, Esc or click on the card, and a digit once', async () => {
    const session = await mount([MASK, COOL]);
    await typeLine('masukuoshiteimasuka');
    await toAnswer();
    const card = container.querySelector('.nk-task__card');
    for (const key of ['Enter', ' ', 'Escape', '3']) press(key);
    card?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(answers()).toHaveLength(2);
    // The focus was on the page: the answer gives it back to the field.
    input.blur();
    press('2', document.body);
    expect(document.activeElement).toBe(input);
    await settle();
    expect([...readIds()]).toEqual([MASK.id]);
    expect(session.task.value).toMatchObject({ kind: 'sentence', n: 2, step: 'type' });
    // The next line has its own caret and takes the keys at once.
    await typeLine('kakkoii');
    expect(texts('.nk-word__reading')).toEqual(['kakkoii']);
  });

  it('lets the text of the translation be selected: a click that ends it keeps the focus where it is', async () => {
    await mount([MASK]);
    await typeLine('masukuoshiteimasuka');
    await toAnswer();
    const meaning = container.querySelector('.nk-line__meaning');
    if (meaning === null) throw new Error('no translation');
    input.blur();
    document.getSelection()?.selectAllChildren(meaning);
    meaning.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.activeElement).not.toBe(input);
    document.getSelection()?.removeAllRanges();
    meaning.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.activeElement).toBe(input);
  });

  it('is answered by its cards on a touch screen, which hears no keys', async () => {
    touch();
    const session = await mount([MASK, COOL]);
    await typeLine('masukuoshiteimasuka');
    expect(live()).toMatch(/ · recall it and check the translation · show the translation$/);
    clock.time += MEANING_GUARD_MS;
    await act(() => answers()[0]?.click());
    await act(tick);
    expect(live()).toMatch(/ · is it clear now\? · once more, at the end · got it, go on$/);
    clock.time += MEANING_GUARD_MS;
    await act(() => answers()[0]?.click());
    await settle();
    // `once more`: it is not read, and it comes back in the round.
    expect([...readIds()]).toEqual([]);
    expect(session.task.value).toMatchObject({ kind: 'sentence', n: 2 });
  });

  it.each([
    ['en', ['1not yet will be marked', '2got it go on'], '1: not yet, will be marked'],
    ['ru', ['1пока нет отметим в итоге', '2понятно идём дальше'], '1: пока нет, отметим в итоге'],
  ] as const)(
    'has other words for the first answer in the round, in %s (263)',
    async (lang, cards, said) => {
      await setLocale(lang);
      await mount([COOL]);
      await answerLine('kakkoii', '1');
      press('Enter');
      await act(tick);
      await typeLine('kakkoii');
      expect(answers()).toHaveLength(1);
      await toAnswer();
      expect(answers().map((card) => card.textContent)).toEqual(cards);
      expect(live()).toContain(` · ${said} · `);
      press('1');
      await settle();
      // It does not come back again, and it counts as read.
      expect([...readIds()]).toEqual([COOL.id]);
    },
  );

  it('keeps an early Enter or tap on `show the translation`, but no early Space or click', async () => {
    touch();
    await mount([MASK]);
    const step = (): string | null | undefined => text('.nk-opt__label');
    for (const early of [
      () => {
        press('Enter');
      },
      () => answers()[0]?.click(),
    ]) {
      await typeLine('masukuoshiteimasuka');
      press(' ');
      line()?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await settle();
      expect(step()).toBe('show the translation');
      await act(early);
      expect(step()).toBe('show the translation');
      await settle();
      expect(answers()).toHaveLength(2);
      // `once more`: the line comes back in the round, behind its screen.
      clock.time += MEANING_GUARD_MS;
      await act(() => answers()[0]?.click());
      await settle();
      press('Enter');
      await act(tick);
    }
  });

  /** Types a line and answers its translation with a digit. */
  const answerLine = async (keys: string, digit: string): Promise<void> => {
    await typeLine(keys);
    await toAnswer();
    press(digit);
    await settle();
  };
  const round = () => ({
    line: text('[data-testid="task-session"]'),
    title: text('.nk-break__t'),
    kana: text('.nk-break__k'),
    back: text('.nk-break__s'),
    last: text('.nk-break__d'),
  });

  it('names the sentences that come back under the kana of the round (decision 250)', async () => {
    await mount([MASK, COOL]);
    await answerLine('maqqsukuoshiteimasuka', '1');
    await answerLine('kakkoii', '1');
    expect(round()).toEqual({
      line: 'round · 3 tasks',
      title: 'once more',
      kana: 'ス',
      back: 'sentences that come back: 2',
      last: 'each comes back once, then the end',
    });
    expect(live()).toBe('once more · sentences that come back: 2');
    // On a phone the cat gives way to the kana.
    expect(
      container.querySelector('.nk-task__stage svg')?.classList.contains('max-sm:hidden'),
    ).toBe(true);
  });

  it('has no line of kana in a round of sentences alone, and is in Russian too', async () => {
    await setLocale('ru');
    await mount([COOL]);
    await answerLine('kakkoii', '1');
    expect(round()).toEqual({
      line: 'повтор · 1 задание',
      title: 'ещё раз',
      kana: undefined,
      back: 'вернутся предложения: 1',
      last: 'всё вернётся по одному разу, затем конец',
    });
    expect(
      container.querySelector('.nk-task__stage svg')?.classList.contains('max-sm:hidden'),
    ).toBe(false);
  });

  it('keeps the screen of the kana when no sentence comes back', async () => {
    await mount([MASK]);
    await answerLine('maqqsukuoshiteimasuka', '2');
    expect(round()).toEqual({
      line: 'round · 1 kana',
      title: 'once more: the kana you missed',
      kana: 'ス',
      back: undefined,
      last: 'each comes back once, then the end',
    });
  });

  it('reports the sentence; a digit in the dialog, or on the page under it, answers nothing', async () => {
    // Turnstile's script is outside the test.
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
    const session = await mount([MASK]);
    await typeLine('masukuoshiteimasuka');
    await toAnswer();
    await act(() => container.querySelector<HTMLButtonElement>('.nk-task__report')?.click());
    await vi.waitFor(() => {
      expect(container.querySelector('dialog')?.open).toBe(true);
    });
    const dialog = container.querySelector('dialog');
    expect(dialog?.querySelector('h2')?.textContent).toBe('Report a problem with this sentence');
    expect(dialog?.textContent).toContain(MASK.text);
    expect(dialog?.textContent).toContain('Are you wearing a mask?');
    const comment = dialog?.querySelector('textarea');
    if (comment === null || comment === undefined) throw new Error('no comment');
    const typed = new KeyboardEvent('keydown', {
      key: '1',
      code: 'Digit1',
      bubbles: true,
      cancelable: true,
    });
    comment.dispatchEvent(typed);
    // The digit goes into the comment.
    expect(typed.defaultPrevented).toBe(false);
    press('2', document.body);
    await settle();
    expect(session.phase.value).toBe('task');
    expect(answers()).toHaveLength(2);
    expect([...readIds()]).toEqual([]);
  });

  it('names a sentence of the report by its number in Tatoeba, once its translation is shown', () => {
    const task = {
      kind: 'sentence',
      n: 1,
      round: null,
      step: 'type',
      sentence: MASK,
      line: streamLine(MASK, 'learner'),
      marks: {},
      mnemonics: [],
    } as const;
    expect(sentenceView(task, null, false).report).toBeNull();
    expect(sentenceView({ ...task, step: 'answer' }, null, false).report).toEqual({
      id: 's:8671035',
      text: MASK.text,
      translation: MASK.translation,
    });
  });

  it.each(['en', 'ru'] as const)(
    'has every string of the shipped sentences in %s',
    async (lang) => {
      await setLocale(lang);
      for (const sentence of SENTENCES) {
        const { props, speech } = sentenceView(
          {
            kind: 'sentence',
            n: 1,
            round: null,
            step: 'answer',
            sentence,
            line: streamLine(sentence, 'ime'),
            marks: {},
            mnemonics: [],
          },
          null,
          true,
        );
        render(<div>{props.stage}</div>, container);
        expect(notes().length, sentence.text).toBeLessThanOrEqual(3);
        expect(`${container.textContent} ${speech}`, sentence.text).not.toMatch(
          /sentence\.|session\.|[{}]/,
        );
      }
    },
  );
});
