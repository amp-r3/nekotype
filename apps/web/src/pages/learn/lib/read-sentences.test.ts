// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetLearning } from '@/entities/learn';
import { STORAGE_KEYS } from '@/shared/lib';
import { addReadId, clearReadIds, readIds } from './read-sentences';

const KEY = STORAGE_KEYS.READ_SENTENCES;

const ids = (): readonly number[] => [...readIds()];

/** A `localStorage` that takes no write, as a full one or one of private browsing. */
function refuseWrites(): () => void {
  const { localStorage: real } = window;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => real.getItem(key),
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: (key: string) => {
      real.removeItem(key);
    },
  });
  return () => {
    vi.unstubAllGlobals();
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearReadIds();
  localStorage.clear();
});

describe('the sentences read', () => {
  it('is kept as a list of numbers, each once', () => {
    addReadId(7);
    addReadId(3);
    addReadId(7);
    expect(localStorage.getItem(KEY)).toBe('[7,3]');
    expect(ids()).toEqual([7, 3]);
  });

  it.each(['nonsense', '{"1":2}', '[1,"2"]', 'null'])('reads %s as an empty list', (value) => {
    localStorage.setItem(KEY, value);
    expect(ids()).toEqual([]);
    addReadId(5);
    expect(ids()).toEqual([5]);
  });

  it('joins the numbers a second tab has written', () => {
    addReadId(1);
    localStorage.setItem(KEY, '[1,2]');
    addReadId(3);
    expect(ids()).toEqual([1, 2, 3]);
  });

  it('keeps the list itself while localStorage does not', () => {
    const accept = refuseWrites();
    addReadId(1);
    addReadId(2);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(ids()).toEqual([1, 2]);
    accept();
    // The first write that is taken brings the whole list back to storage.
    addReadId(3);
    expect(localStorage.getItem(KEY)).toBe('[1,2,3]');
  });

  it('drops the list it keeps when the log is reset', async () => {
    const accept = refuseWrites();
    addReadId(1);
    accept();

    await resetLearning();

    expect(ids()).toEqual([]);
  });
});
