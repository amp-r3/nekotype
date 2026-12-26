// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef, render } from 'preact';
import { act } from 'preact/test-utils';
import { wordEntry } from '@nekotype/model/session';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { closeWordCard, wordCard } from '@/features/word-card';
import type { ReadWord } from '../model/session';
import { ReadingEndScreen } from './session-reading';

await loadDictionaryPart('session');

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

describe('the end of a reading session (P12 plan, D10; decision 201)', () => {
  let container: HTMLDivElement;

  afterEach(async () => {
    render(null, container);
    container.remove();
    closeWordCard();
    await setLocale('en');
  });

  async function mount(read: readonly ReadWord[]) {
    const onHome = vi.fn();
    const ref = createRef<HTMLInputElement>();
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(() => {
      render(
        <>
          <input ref={ref} />
          <ReadingEndScreen read={{ words: read, sentences: [] }} onHome={onHome} inputRef={ref} />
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
    expect(container.textContent).toContain('nothing is recorded');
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

  it('counts in Russian', async () => {
    await setLocale('ru');
    await mount(['いえ', 'あお', 'うえ', 'あい', 'いい'].map((text, i) => readWord(text, i < 2)));
    expect(figure('reading-count')).toBe('5 слов');
    expect(figure('reading-wrong')).toBe('2 слова');
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe('прочитано с ошибкой');
  });
});
