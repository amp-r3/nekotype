import { describe, expect, it, vi } from 'vitest';
import { kanaOf } from '@nekotype/engine';
import type { LearnKanaKey, Voice } from '@nekotype/shared/types';
import type { Player } from '@/shared/lib/audio';
import { createSoundLoader } from './index';

const VOICES: readonly Voice[] = ['calm', 'male'];
const KEYS = (['hiragana', 'katakana'] as const).flatMap((track) =>
  kanaOf(track).map((kana): LearnKanaKey => `${track}:${kana}`),
);
const real = { calm: () => import('./calm'), male: () => import('./male') };

/** A player that loads a file when the test says so. */
function fakePlayer() {
  const loaded = new Set<string>();
  const pending = new Map<string, { done: () => void; fail: () => void }>();
  const player = {
    load: vi.fn(
      (url: string) =>
        new Promise<void>((resolve, reject) => {
          const settle = (then: () => void) => () => {
            pending.delete(url);
            then();
          };
          pending.set(url, {
            done: settle(() => {
              loaded.add(url);
              resolve();
            }),
            fail: settle(() => {
              reject(new Error('offline'));
            }),
          });
        }),
    ),
    has: (url: string) => loaded.has(url),
    ready: (url: string) => loaded.has(url),
    play: vi.fn<Player['play']>(),
    left: () => 120,
    stop: vi.fn(),
  };
  return { player, pending };
}

/** Lets the workers take their next files. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const names = (urls: Iterable<string>) => [...urls].map((url) => /(\w+)\.mp3/.exec(url)?.[1]);

describe('loadSounds', () => {
  it.each(VOICES)('has an address for every learnable kana in the voice %s', async (voice) => {
    const { player } = fakePlayer();
    const sounds = await createSoundLoader(real, player)(voice);
    for (const key of KEYS) sounds.play(key);
    const urls = player.play.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(KEYS.length);
    for (const url of urls) expect(url).toContain(`/sounds/${voice}/`);
    // A sound of its own for each of the 122 names.
    expect(new Set(urls).size).toBe(122);
  });

  it('has one address for じ and ぢ, and asks for it once', async () => {
    const { player, pending } = fakePlayer();
    const sounds = await createSoundLoader(real, player)('calm');
    const asked = sounds.load(['hiragana:じ', 'hiragana:ぢ', 'katakana:ジ']);
    expect(names(pending.keys())).toEqual(['ji']);
    for (const { done } of pending.values()) done();
    await asked;
    expect(player.load).toHaveBeenCalledTimes(1);
    expect(sounds.has('hiragana:ぢ')).toBe(true);
    expect(sounds.canPlay('katakana:ヂ')).toBe(true);
    expect(sounds.has('hiragana:か')).toBe(false);
  });

  it('asks for four files at once, in their order, and passes over a failure', async () => {
    const { player, pending } = fakePlayer();
    const sounds = await createSoundLoader(real, player)('male');
    const order = ['あ', 'い', 'う', 'え', 'お', 'か'].map(
      (kana): LearnKanaKey => `hiragana:${kana}`,
    );
    const asked = sounds.load(order);
    expect(names(pending.keys())).toEqual(['a', 'i', 'u', 'e']);
    [...pending.values()][1]?.fail();
    await settled();
    expect(names(pending.keys())).toEqual(['a', 'u', 'e', 'o']);
    while (pending.size > 0) {
      for (const { done } of [...pending.values()]) done();
      await settled();
    }
    await expect(asked).resolves.toBeUndefined();
    expect(player.load).toHaveBeenCalledTimes(6);
    expect(sounds.has('hiragana:い')).toBe(false);
    expect(sounds.has('hiragana:か')).toBe(true);
  });

  it('asks for a file that is not in when it may play late, and only then', async () => {
    const { player, pending } = fakePlayer();
    const sounds = await createSoundLoader(real, player)('calm');
    sounds.play('hiragana:か');
    expect(player.load).not.toHaveBeenCalled();
    const late = () => true;
    sounds.play('hiragana:か', late);
    expect(names(pending.keys())).toEqual(['ka']);
    expect(player.play).toHaveBeenLastCalledWith(expect.stringContaining('ka.mp3'), late);
  });

  it('plays both voices on one player, so a sound of one stops that of the other', async () => {
    const { player } = fakePlayer();
    const load = createSoundLoader(real, player);
    const [calm, male] = await Promise.all([load('calm'), load('male')]);
    calm.play('hiragana:あ');
    male.play('hiragana:あ');
    expect(player.play.mock.calls.map(([url]) => /sounds\/(\w+)/.exec(url)?.[1])).toEqual([
      'calm',
      'male',
    ]);
    male.stop();
    expect(player.stop).toHaveBeenCalledTimes(1);
    expect(calm.left()).toBe(120);
  });

  it('reads the addresses of a voice once, and again after a failure', async () => {
    const calm = vi
      .fn<() => Promise<{ files: Record<string, string> }>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ files: { 'x/ka.mp3': '/ka' } });
    const load = createSoundLoader({ ...real, calm }, fakePlayer().player);
    await expect(load('calm')).rejects.toThrow('offline');
    const sounds = await load('calm');
    expect(await load('calm')).toBe(sounds);
    expect(calm).toHaveBeenCalledTimes(2);
  });
});
