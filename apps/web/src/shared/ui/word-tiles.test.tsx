// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { kanaCount } from './kana-count';
import { WordTiles } from './word-tiles';
import type { WordTile } from './word-tiles';

const container = document.createElement('div');
document.body.append(container);

afterEach(() => {
  render(null, container);
});

describe('kanaCount', () => {
  it('counts a small kana with the one before it, and っ and ー by themselves', () => {
    expect(kanaCount('きゃく')).toBe(2);
    expect(kanaCount('パーティー')).toBe(4);
    expect(kanaCount('がっこう')).toBe(4);
    expect(kanaCount('そうこうしているうちに')).toBe(11);
  });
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

  it('opens the word it was pressed on, and has the focus then', () => {
    const onOpen = vi.fn();
    render(<WordTiles words={words} onOpen={onOpen} />, container);
    const second = container.querySelectorAll('button')[1];
    second?.click();
    expect(onOpen.mock.calls).toEqual([[words[1]]]);
    expect(document.activeElement).toBe(second);
  });
});
