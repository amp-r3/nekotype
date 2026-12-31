// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/shared/lib';
import type * as Sound from './sound';

/** The module as a new page load reads it. */
async function load(): Promise<typeof Sound> {
  vi.resetModules();
  return import('./sound');
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the switch of the sound', () => {
  it.each([
    [null, true],
    ['on', true],
    ['off', false],
    ['nonsense', true],
  ])('with %s in the storage is on: %s', async (kept, on) => {
    if (kept !== null) localStorage.setItem(STORAGE_KEYS.SOUND, kept);
    expect((await load()).soundOn.value).toBe(on);
  });

  it('is kept for the next load', async () => {
    const page = await load();
    page.setSoundOn(false);
    expect(page.soundOn.value).toBe(false);
    expect((await load()).soundOn.value).toBe(false);
    (await load()).setSoundOn(true);
    expect((await load()).soundOn.value).toBe(true);
  });

  it('holds for the page load without `localStorage`', async () => {
    const refuse = (): never => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    const page = await load();
    expect(page.soundOn.value).toBe(true);
    page.setSoundOn(false);
    expect(page.soundOn.value).toBe(false);
  });
});
