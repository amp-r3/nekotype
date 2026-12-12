// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { WordTiles } from './word-tiles';
import type { WordTile } from './word-tiles';

const container = document.createElement('div');
document.body.append(container);

afterEach(() => {
  render(null, container);
});

describe('WordTiles', () => {
  const words: readonly WordTile[] = [
    { id: 'w:hiragana:いえ', text: 'いえ', short: 'house' },
    { id: 'w:hiragana:うえ', text: 'うえ', short: 'above' },
  ];

  it('gives each word as a button with its short meaning, the word Japanese and the meaning English', () => {
    render(<WordTiles words={words} onOpen={() => {}} />, container);
    const buttons = [...container.querySelectorAll('li button')];
    expect(buttons.map((button) => button.textContent)).toEqual(['いえ house', 'うえ above']);
    expect(buttons[0]?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(buttons[0]?.querySelector('[lang="ja"]')?.textContent).toBe('いえ');
    expect(buttons[0]?.querySelector('[lang="en"]')?.textContent).toBe('house');
  });

  it('gives two tiles to a word over 5 characters, small kana counted', () => {
    const wide = ['パーティー', 'コンピュータ', 'おばあちゃん'].map((text) => ({
      id: `w:${text}`,
      text,
      short: 'x',
    }));
    render(<WordTiles words={wide} onOpen={() => {}} />, container);
    const items = [...container.querySelectorAll('li')];
    expect(items.map((item) => item.classList.contains('col-span-2'))).toEqual([false, true, true]);
  });

  it('opens the word it was pressed on, and has the focus then', () => {
    const onOpen = vi.fn();
    render(<WordTiles words={words} onOpen={onOpen} />, container);
    const second = container.querySelectorAll('button')[1];
    second?.click();
    expect(onOpen.mock.calls).toEqual([[words[1]]]);
    expect(document.activeElement).toBe(second);
  });

  it('marks the missed words and describes their buttons with what the mark means', () => {
    const missed = { ids: new Set(['w:hiragana:うえ']), label: 'read wrong' };
    render(<WordTiles words={words} onOpen={() => {}} missed={missed} />, container);
    const [first, second] = container.querySelectorAll('button');
    expect(first?.hasAttribute('aria-describedby')).toBe(false);
    const tip = container.querySelector('[role="tooltip"]');
    expect(tip?.textContent).toBe('read wrong');
    expect(second?.getAttribute('aria-describedby')).toBe(tip?.id);
    // The mark is no part of the name.
    expect(second?.textContent).toBe('うえ above');
  });
});
