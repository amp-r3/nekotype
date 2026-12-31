import { describe, expect, it, vi } from 'vitest';
import type { LearnKanaKey } from '@nekotype/shared/types';
import type { Sounds } from '@/entities/prompt';
import { silentAudio, voiceAudio } from './audio';

const A: LearnKanaKey = 'hiragana:あ';
const KA: LearnKanaKey = 'hiragana:か';
const yes = (): boolean => true;

function fakeSounds() {
  return {
    load: vi.fn<Sounds['load']>(() => Promise.resolve()),
    has: vi.fn<Sounds['has']>(() => true),
    canPlay: vi.fn<Sounds['canPlay']>(() => true),
    play: vi.fn<Sounds['play']>(),
    left: vi.fn<Sounds['left']>(() => 80),
    stop: vi.fn<Sounds['stop']>(),
  };
}

/** Requests for a voice that the test settles. */
function pendingLoad() {
  const asked: { done: (sounds: Sounds) => void; fail: () => void }[] = [];
  const load = vi.fn(
    () =>
      new Promise<Sounds>((resolve, reject) => {
        asked.push({
          done: resolve,
          fail: () => {
            reject(new Error('offline'));
          },
        });
      }),
  );
  return { asked, load };
}

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('the provider of a session', () => {
  it('asks for its voice at once, and passes everything on once it is in', async () => {
    const { asked, load } = pendingLoad();
    const audio = voiceAudio('male', load);
    expect(load.mock.calls).toEqual([['male']]);
    expect(audio.canPlay(A)).toBe(false);
    expect(audio.left()).toBe(0);
    const sounds = fakeSounds();
    asked[0]?.done(sounds);
    await settled();
    audio.play(A);
    audio.play(KA, yes);
    expect(sounds.play.mock.calls).toEqual([
      [A, undefined],
      [KA, yes],
    ]);
    expect(audio.canPlay(A)).toBe(true);
    expect(audio.left()).toBe(80);
    audio.stop();
    expect(sounds.stop).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps the last late sound until the voice is in, and skips any other', async () => {
    const { asked, load } = pendingLoad();
    const audio = voiceAudio('calm', load);
    audio.play(A, yes);
    audio.play(KA, yes);
    const sounds = fakeSounds();
    asked[0]?.done(sounds);
    await settled();
    expect(sounds.play.mock.calls).toEqual([[KA, yes]]);
  });

  it.each<[string, (audio: ReturnType<typeof voiceAudio>) => void]>([
    [
      'no longer wanted',
      (audio) => {
        audio.play(A, () => false);
      },
    ],
    [
      'stopped',
      (audio) => {
        audio.play(A, yes);
        audio.stop();
      },
    ],
    [
      'followed by one that does not wait',
      (audio) => {
        audio.play(A, yes);
        audio.play(KA);
      },
    ],
  ])('drops a late sound that is %s', async (_, act) => {
    const { asked, load } = pendingLoad();
    const audio = voiceAudio('calm', load);
    act(audio);
    const sounds = fakeSounds();
    asked[0]?.done(sounds);
    await settled();
    expect(sounds.play).not.toHaveBeenCalled();
  });

  it('is silent after a failure, and asks again with the next late sound alone', async () => {
    const { asked, load } = pendingLoad();
    const audio = voiceAudio('calm', load);
    asked[0]?.fail();
    await settled();
    audio.play(A);
    expect(load).toHaveBeenCalledTimes(1);
    audio.play(KA, yes);
    expect(load).toHaveBeenCalledTimes(2);
    const sounds = fakeSounds();
    asked[1]?.done(sounds);
    await settled();
    expect(sounds.play.mock.calls).toEqual([[KA, yes]]);
  });

  it('of a test plays nothing', () => {
    silentAudio.play(A, yes);
    silentAudio.stop();
    expect(silentAudio.canPlay(A)).toBe(false);
    expect(silentAudio.left()).toBe(0);
  });
});
