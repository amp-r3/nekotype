// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef, render } from 'preact';
import { act } from 'preact/test-utils';
import { wordEntry } from '@nekotype/model/session';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { closeWordCard, wordCard } from '@/features/word-card';
import type { ReadSentence, ReadWord } from '../model/session';
import { loadSentencesUi } from './sentences-loader';
import { ReadingEndScreen } from './session-reading';

await loadDictionaryPart('session');
await loadSentencesUi();

function readWord(text: string, wrong = false): ReadWord {
  const word = wordEntry(text);
  if (word === null) throw new Error(`${text} is no word`);
  const id = `w:${word.track}:${text}`;
  return {
    word,
    wrong,
    item: { id, text, meaning: `all of ${text}`, short: `short ${text}`, set: null },
  };
}

const readSentence = (id: number, text: string, unclear = false): ReadSentence => ({
  unclear,
  sentence: {
    id,
    text,
    words: [],
    readingHints: [],
    forms: [],
    translation: { en: `translation ${String(id)}`, ru: `перевод ${String(id)}` },
    note: null,
    author: 'someone',
    translators: {},
  },
});

describe('the end of a reading session (P12 plan, D10; decisions 201, 251)', () => {
  let container: HTMLDivElement;

  afterEach(async () => {
    render(null, container);
    container.remove();
    closeWordCard();
    await setLocale('en');
  });

  async function mount(read: readonly ReadWord[], sentences: readonly ReadSentence[] = []) {
    const onHome = vi.fn();
    const ref = createRef<HTMLInputElement>();
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(() => {
      render(
        <>
          <input ref={ref} />
          <ReadingEndScreen read={{ words: read, sentences }} onHome={onHome} inputRef={ref} />
        </>,
        container,
      );
    });
    return { onHome, input: ref.current };
  }

  const figure = (id: string): string | undefined =>
    container.querySelector(`[data-testid="${id}"]`)?.textContent;
  const tiles = (): HTMLButtonElement[] => [
    ...container.querySelectorAll<HTMLButtonElement>('[data-testid="word-tile"]'),
  ];
  const enter = (target: EventTarget | null | undefined): void => {
    target?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
  };

  it('gives the words in the order read, their number and that of those read wrong', async () => {
    await mount([readWord('いえ'), readWord('アイス', true), readWord('あお')]);
    expect(container.querySelector('h1')?.textContent).toBe('reading');
    expect(figure('reading-count')).toBe('3 words');
    expect(figure('reading-wrong')).toBe('1 word');
    expect(container.textContent).toContain('For practice: the schedule stays as it was.');
    expect(container.querySelector('[data-testid="reading-sentences"]')).toBeNull();
    expect(tiles().map((tile) => tile.textContent)).toEqual([
      'いえ short いえ',
      'アイス short アイス',
      'あお short あお',
    ]);
  });

  it('marks a word read wrong, and says what the mark means', async () => {
    await mount([readWord('いえ'), readWord('アイス', true)]);
    const [right, wrong] = tiles();
    expect(container.querySelectorAll('.nk-tile-miss')).toHaveLength(1);
    expect(wrong?.closest('.nk-tile-miss')).not.toBeNull();
    expect(right?.hasAttribute('aria-describedby')).toBe(false);
    const tip = container.querySelector('[role="tooltip"]');
    expect(tip?.textContent).toBe('read wrong');
    expect(wrong?.getAttribute('aria-describedby')).toBe(tip?.id);
  });

  it('has no number of words read wrong without one', async () => {
    await mount([readWord('いえ')]);
    expect(figure('reading-wrong')).toBeUndefined();
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('opens the card of a word', async () => {
    await mount([readWord('いえ'), readWord('アイス')]);
    await act(() => tiles()[1]?.click());
    expect(wordCard.value).toMatchObject({ track: 'katakana', id: 'w:katakana:アイス' });
  });

  it('goes home with Enter in the hidden field and with its button, not with Enter on a word', async () => {
    const { onHome, input } = await mount([readWord('いえ')]);
    enter(tiles()[0]);
    expect(onHome).not.toHaveBeenCalled();
    enter(input);
    expect(onHome).toHaveBeenCalledTimes(1);
    const home = [...container.querySelectorAll('button')].at(-1);
    expect(home?.textContent).toBe('go homeenter');
    await act(() => home?.click());
    expect(onHome).toHaveBeenCalledTimes(2);
  });

  const list = (): Element | null => container.querySelector('[data-testid="reading-sentences"]');
  const rows = (): (string | null)[] =>
    [...(list()?.querySelectorAll('li') ?? [])].map((row) => row.textContent);

  /** Each group under its heading: its name, what it says to do, the list it names and its rows. */
  const groups = () =>
    [...container.querySelectorAll('.nk-read__group')].map((group) => ({
      boxed: group.classList.contains('is-unclear'),
      title: group.querySelector('h2')?.textContent,
      note: group.querySelector('p')?.textContent,
      name: group.querySelector('ul')?.getAttribute('aria-label'),
      rows: [...group.querySelectorAll('li')].map((row) => row.textContent),
    }));
  const headings = (): number => container.querySelectorAll('h2').length;

  it('has the sentences over the words, those not clear first, in a box of their own (265)', async () => {
    await mount(
      [readWord('いえ', true), readWord('あお')],
      [
        readSentence(7, 'いい？'),
        readSentence(3, 'かっこいい！', true),
        readSentence(9, 'いいよ。'),
        readSentence(1, 'いいね。', true),
      ],
    );
    expect(figure('reading-count')).toBe('4 sentences, 2 words');
    // The words alone.
    expect(figure('reading-wrong')).toBe('1 word');
    expect(groups()).toEqual([
      {
        boxed: true,
        title: 'not clear yet',
        note: 'worth reading once more with the translation',
        name: 'not clear yet',
        rows: ['かっこいい！ translation 3', 'いいね。 translation 1'],
      },
      {
        boxed: false,
        title: 'clear',
        note: undefined,
        name: 'clear',
        rows: ['いい？ translation 7', 'いいよ。 translation 9'],
      },
    ]);
    // A sentence not clear is no error, and its row is no button.
    expect(list()?.querySelectorAll('.nk-read__key')).toHaveLength(0);
    expect(list()?.querySelector('button')).toBeNull();
    expect(tiles()).toHaveLength(2);
    const first = tiles()[0];
    if (first === undefined) throw new Error('no tile');
    expect(list()?.compareDocumentPosition(first)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is one plain list when every sentence is clear', async () => {
    await mount([], [readSentence(7, 'いい？'), readSentence(3, 'かっこいい！')]);
    expect(list()?.getAttribute('aria-label')).toBe('Sentences');
    expect(rows()).toEqual(['いい？ translation 7', 'かっこいい！ translation 3']);
    expect(headings()).toBe(0);
    expect(groups()).toEqual([]);
  });

  it('is the box alone when none is clear', async () => {
    await mount([], [readSentence(7, 'いい？', true)]);
    expect(groups().map(({ title, rows: each }) => [title, each])).toEqual([
      ['not clear yet', ['いい？ translation 7']],
    ]);
    expect(headings()).toBe(1);
  });

  it('leaves out the words and their number when only sentences were read', async () => {
    const { onHome, input } = await mount([], [readSentence(7, 'いい？')]);
    expect(figure('reading-count')).toBe('1 sentence');
    expect(figure('reading-wrong')).toBeUndefined();
    expect(tiles()).toEqual([]);
    enter(input);
    expect(onHome).toHaveBeenCalledTimes(1);
  });

  it('names the sentences in Russian', async () => {
    await setLocale('ru');
    await mount(
      ['いえ', 'あお'].map((text) => readWord(text)),
      [1, 2, 3, 4, 5].map((id) => readSentence(id, 'いい？', id === 2)),
    );
    expect(figure('reading-count')).toBe('5 предложений, 2 слова');
    expect(groups().map(({ title, note, rows: each }) => [title, note, each.length])).toEqual([
      ['пока непонятно', 'стоит перечитать с переводом', 1],
      ['понятно', undefined, 4],
    ]);
    expect(container.textContent).toContain('Для практики: расписание не изменилось.');
  });

  it('counts in Russian', async () => {
    await setLocale('ru');
    await mount(['いえ', 'あお', 'うえ', 'あい', 'いい'].map((text, i) => readWord(text, i < 2)));
    expect(figure('reading-count')).toBe('5 слов');
    expect(figure('reading-wrong')).toBe('2 слова');
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe('прочитано с ошибкой');
  });
});
