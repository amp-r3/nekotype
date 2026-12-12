// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { setImmersive } from '@/shared/lib';
import { closeWordCard, openWordCard, wordCard } from './open';

const WORD = { track: 'hiragana', id: 'w:hiragana:いえ' } as const;

afterEach(() => {
  setImmersive(false);
  closeWordCard();
});

describe('opening the word card', () => {
  it('opens a word and closes it', () => {
    expect(wordCard.value).toBeNull();
    openWordCard(WORD);
    expect(wordCard.value).toEqual(WORD);
    closeWordCard();
    expect(wordCard.value).toBeNull();
  });

  it('is a new opening each time, also of the same word', () => {
    openWordCard(WORD);
    const first = wordCard.value;
    openWordCard(WORD);
    expect(wordCard.value).not.toBe(first);
  });

  it('does nothing while a session is on: a session never opens it', () => {
    setImmersive(true);
    openWordCard(WORD);
    expect(wordCard.value).toBeNull();
  });
});
