import { describe, expect, it, vi } from 'vitest';
import { kanaOf } from '@nekotype/engine';
import type { LearnKanaKey, Voice } from '@nekotype/shared/types';
import type { Player } from '@/shared/lib/audio';
import { createSoundLoader } from './index';

const VOICES: readonly Voice[] = ['calm', 'male'];
const KEYS = (['hiragana', 'katakana'] as const).flatMap((track) =>
  kanaOf(track).map((kana): LearnKanaKey => `${track}:${kana}`),
);
/** Made-up addresses of words and sentences; those of the kana are the real ones. */
const files = (...names: string[]) => ({
  files: Object.fromEntries(names.map((name) => [`x/${name}.mp3`, `/x/${name}.mp3`])),
});
const made = {
  words: () => Promise.resolve(files('bi-ru', 'choqto', 'mama')),
  sentences: () => Promise.resolve(files('s432825')),
};
const real = {
  calm: { kana: () => import('./calm'), ...made },
  male: { kana: () => import('./male'), ...made },
};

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

const names = (urls: Iterable<string>) => [...urls].map((url) => /([\w-]+)\.mp3/.exec(url)?.[1]);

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
    const load = createSoundLoader({ ...real, calm: { kana: calm, ...made } }, fakePlayer().player);
    await expect(load('calm')).rejects.toThrow('offline');
    const sounds = await load('calm');
    expect(await load('calm')).toBe(sounds);
    expect(calm).toHaveBeenCalledTimes(2);
  });

  it('brings the addresses of the words and of the sentences with the first key of each', async () => {
    const words = vi.fn(made.words);
    const sentences = vi.fn(made.sentences);
    const { player, pending } = fakePlayer();
    const calm = { ...real.calm, words, sentences };
    const sounds = await createSoundLoader({ ...real, calm }, player)('calm');
    void sounds.load(['hiragana:か']);
    expect(words).not.toHaveBeenCalled();
    void sounds.load(['word:ビール', 'word:ちょっと', 'word:ねこ']);
    await settled();
    expect(names(pending.keys())).toEqual(['ka', 'bi-ru', 'choqto']);
    expect(sentences).not.toHaveBeenCalled();
    void sounds.load(['s:432825', 'word:ビール']);
    await settled();
    expect(names(pending.keys())).toEqual(['ka', 'bi-ru', 'choqto', 's432825']);
    for (const { done } of pending.values()) done();
    expect(sounds.canPlay('word:ビール')).toBe(true);
    expect(sounds.has('s:432825')).toBe(true);
    expect(sounds.has('word:ねこ')).toBe(false);
    expect(words).toHaveBeenCalledTimes(1);
    expect(sentences).toHaveBeenCalledTimes(1);
  });

  it('asks again for the addresses of the words after a failure, which rejects nothing', async () => {
    const words = vi.fn(made.words).mockRejectedValueOnce(new Error('offline'));
    const { player } = fakePlayer();
    const calm = { ...real.calm, words };
    const sounds = await createSoundLoader({ ...real, calm }, player)('calm');
    await expect(sounds.load(['word:ビール'])).resolves.toBeUndefined();
    expect(player.load).not.toHaveBeenCalled();
    void sounds.load(['word:ビール']);
    await settled();
    expect(player.load).toHaveBeenCalledTimes(1);
  });

  it('plays a word late once its addresses are in, unless another sound or a stop came', async () => {
    const { player } = fakePlayer();
    const load = createSoundLoader(real, player);
    const [calm, male] = await Promise.all([load('calm'), load('male')]);
    // Without `late` nothing is asked for, and the sound before stops all the same.
    calm.play('word:ビール');
    await settled();
    expect(player.stop).toHaveBeenCalledTimes(1);
    expect(calm.has('word:ビール')).toBe(false);
    expect(player.load).not.toHaveBeenCalled();

    calm.play('word:ビール', () => true);
    male.play('hiragana:か');
    await settled();
    expect(names(player.play.mock.calls.map(([url]) => url))).toEqual(['ka']);

    male.play('word:ビール', () => true);
    calm.stop();
    await settled();
    male.play('s:432825', () => false);
    await settled();
    expect(player.play).toHaveBeenCalledTimes(1);

    const late = () => true;
    const other = await createSoundLoader(real, player)('calm');
    other.play('word:ちょっと', late);
    await settled();
    expect(player.play).toHaveBeenLastCalledWith('/x/choqto.mp3', late);
    expect(names(player.load.mock.calls.map(([url]) => url))).toEqual(['choqto']);
  });
});
