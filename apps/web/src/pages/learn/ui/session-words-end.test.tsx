// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef, render } from 'preact';
import { act } from 'preact/test-utils';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { defaultClock } from '@/shared/lib';
import { localDay } from '@/entities/learn';
import type { SetItem } from '@/entities/prompt';
import { wordCard } from '@/features/word-card';
import type { WordsEnd } from '../lib/words-end';
import { WordsEndScreen } from './session-words-end';

// The page a word session ends on (P13 plan, D13; design decisions 233, 234).

await loadDictionaryPart('session');

const item = (text: string, en: string, ru: string): SetItem => ({
  key: `word:${text}`,
  text,
  also: null,
  meaning: { en, ru },
  hint: {},
  names: {},
});
const WAIT = item('まつ', 'to wait', 'ждать');
const MATCH = item('マッチ', 'a match', 'спичка');
const STAND = item('ガソリンスタンド', 'a gas station', 'заправка');
/** A spare meaning: no word, chosen by mistake. */
const SPARE: SetItem = { ...item('', 'how much', 'сколько'), key: 'spare:how-much', text: null };

const END: WordsEnd = {
  checked: 14,
  errors: [],
  introduced: [],
  learned: [],
  waiting: 0,
  nextDay: localDay(defaultClock.now()) + 1,
  clean: true,
  milestone: null,
};

let container: HTMLDivElement;
let onHome: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  onHome = vi.fn<() => void>();
});

afterEach(async () => {
  render(null, container);
  container.remove();
  await setLocale('en');
});

const show = async (end: Partial<WordsEnd>): Promise<void> => {
  await act(() => {
    render(
      <WordsEndScreen end={{ ...END, ...end }} onHome={onHome} inputRef={createRef()} />,
      container,
    );
  });
};
const text = (id: string): string | null =>
  container.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;
const headings = (): (string | null)[] =>
  [...container.querySelectorAll('h2')].map((h) => h.textContent);
const all = (selector: string): HTMLElement[] => [
  ...container.querySelectorAll<HTMLElement>(selector),
];
const enter = (target: EventTarget): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
};

describe('the end of a word session', () => {
  it('has the title, the number checked and the way home with nothing to list', async () => {
    await show({});
    expect(container.querySelector('h1')?.textContent).toBe('words');
    expect(text('words-end-checked')).toBe('14 words');
    expect(text('words-end-next')).toBe('no errors · next check: tomorrow');
    expect(headings()).toEqual([]);
    expect(all('button').map((b) => b.textContent)).toEqual(['go homeenter']);
  });

  it('shows no number and no `no errors` when nothing was checked', async () => {
    await show({ checked: 0, introduced: [WAIT] });
    expect(text('words-end-checked')).toBeNull();
    expect(text('words-end-next')).toBe('next check: tomorrow');
  });

  it('gives the day of a later check, and no line without a next one', async () => {
    const day = localDay(defaultClock.now()) + 3;
    await show({ clean: false, nextDay: day });
    const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    expect(text('words-end-next')).toBe(`next check: ${date.format(day * 86_400_000)}`);
    await show({ clean: false, nextDay: null });
    expect(text('words-end-next')).toBeNull();
  });

  it('says how many words wait, in place of the next check', async () => {
    await show({ waiting: 8 });
    expect(text('words-end-next')).toBe('no errors · 8 more words are waiting to be checked');
    await show({ waiting: 1, clean: false });
    expect(text('words-end-next')).toBe('1 more word is waiting to be checked');
  });

  it('lists the errors, the new words and the learned ones, a word in two of them', async () => {
    await show({
      clean: false,
      errors: [{ word: WAIT, chosen: SPARE }],
      introduced: [WAIT, STAND],
      learned: [MATCH],
    });
    expect(headings()).toEqual(['errors', 'new', 'learned']);
    expect(all('[data-testid="words-end-missed"]').map((b) => b.dataset['word'])).toEqual(['まつ']);
    expect(all('[data-testid="word-tile"]').map((b) => b.dataset['word'])).toEqual([
      'まつ',
      'ガソリンスタンド',
      'マッチ',
    ]);
  });

  it('names the meaning chosen, in `miss`; after `I don’t know` nothing is red', async () => {
    await show({
      clean: false,
      errors: [
        { word: WAIT, chosen: SPARE },
        { word: MATCH, chosen: null },
      ],
    });
    const [wrong, unknown] = all('[data-testid="words-end-missed"]');
    expect(wrong?.textContent).toBe('まつ to wait your answer: how much');
    expect(wrong?.querySelector('.text-miss')?.textContent).toBe('how much');
    expect(unknown?.textContent).toBe("マッチ a match your answer: I don't know");
    expect(unknown?.querySelector('.text-miss')).toBeNull();
  });

  it('opens the card of a word from its tile', async () => {
    await show({ clean: false, errors: [{ word: MATCH, chosen: null }] });
    await act(() => {
      all('[data-testid="words-end-missed"]')[0]?.click();
    });
    expect(wordCard.value).toEqual(
      expect.objectContaining({ track: 'katakana', id: 'w:katakana:マッチ' }),
    );
  });

  it.each([25, 50])('marks %i learned words', async (learned) => {
    await show({ milestone: { learned, all: false } });
    expect(text('words-end-milestone')).toBe(`${String(learned)} words learned`);
  });

  it('marks the whole set', async () => {
    await show({ milestone: { learned: 372, all: true } });
    expect(text('words-end-milestone')).toBe('all 372 words learned');
  });

  it('speaks Russian with its plurals', async () => {
    await setLocale('ru');
    await loadDictionaryPart('session');
    await show({ checked: 21, waiting: 3, milestone: { learned: 75, all: false } });
    expect(text('words-end-checked')).toBe('21 слово');
    expect(text('words-end-next')).toBe('ошибок нет · ещё 3 слова ждут проверки');
    expect(text('words-end-milestone')).toBe('выучено 75 слов');
    await show({ clean: false, waiting: 8, milestone: { learned: 372, all: true } });
    expect(text('words-end-next')).toBe('ещё 8 слов ждут проверки');
    expect(text('words-end-milestone')).toBe('выучены все 372 слова');
  });

  it('goes home on Enter, but not from a tile or in a dialog', async () => {
    await show({ introduced: [WAIT] });
    enter(all('[data-testid="word-tile"]')[0] ?? document.body);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    enter(document.body);
    dialog.remove();
    expect(onHome).not.toHaveBeenCalled();
    enter(document.body);
    expect(onHome).toHaveBeenCalledOnce();
  });
});
