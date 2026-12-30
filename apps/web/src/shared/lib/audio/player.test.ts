// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Player } from './player';
import { fakeFile, installFakeAudio } from './test-util';
import type { FakeAudio, FakeContext } from './test-util';

let audio: FakeAudio;
let player: Player;
let openAudio: () => void;

beforeEach(async () => {
  audio = installFakeAudio();
  vi.resetModules();
  const lib = await import('./index');
  openAudio = lib.openAudio;
  player = lib.createPlayer();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A press that the browser has answered: the page may play. */
function pressed(): FakeContext {
  openAudio();
  const context = audio.contexts[0];
  if (context === undefined) throw new Error('No context was made');
  context.turn('running');
  return context;
}

describe('load', () => {
  it('asks for a file once and needs no press', async () => {
    await Promise.all([player.load('a'), player.load('a')]);
    await player.load('a');
    expect(audio.fetched).toEqual(['a']);
    expect(player.has('a')).toBe(true);
    expect(audio.contexts).toHaveLength(0);
  });

  it.each<[string, () => Promise<Response>]>([
    ['the network fails', () => Promise.reject(new TypeError('offline'))],
    ['the server has no such file', () => Promise.resolve(new Response('', { status: 404 }))],
    ['the file is not a sound', () => Promise.resolve(new Response('<!doctype html>'))],
  ])('rejects when %s, and the next call asks again', async (_, answer) => {
    const works = audio.answer;
    audio.answer = answer;
    await expect(player.load('a')).rejects.toThrow();
    expect(player.has('a')).toBe(false);
    audio.answer = works;
    await player.load('a');
    expect(player.has('a')).toBe(true);
    expect(audio.fetched).toEqual(['a', 'a']);
  });
});

describe('play', () => {
  it('starts a sound that is ready at once, and stops the one before', async () => {
    await Promise.all([player.load('a'), player.load('b')]);
    expect(player.ready('a')).toBe(false);
    pressed();
    expect(player.ready('a')).toBe(true);
    player.play('a');
    expect(audio.started).toEqual(['a']);
    expect(audio.stopped).toEqual([]);
    player.play('b');
    expect(audio.started).toEqual(['a', 'b']);
    expect(audio.stopped).toEqual(['a']);
  });

  it('skips a sound that cannot start now, for good, and fetches nothing', async () => {
    pressed();
    player.play('a');
    expect(audio.fetched).toEqual([]);
    await player.load('a');
    expect(audio.started).toEqual([]);
  });

  it('starts a late sound once its file is in', async () => {
    pressed();
    player.play('a', () => true);
    await player.load('b');
    expect(audio.started).toEqual([]);
    await player.load('a');
    expect(audio.started).toEqual(['a']);
  });

  it('starts a late sound once the page may play, and once only', async () => {
    await player.load('a');
    openAudio();
    player.play('a', () => true);
    expect(audio.started).toEqual([]);
    const context = pressed();
    expect(audio.started).toEqual(['a']);
    context.turn('suspended');
    context.turn('running');
    expect(audio.started).toEqual(['a']);
  });

  it('drops a late sound that is no longer wanted when it could start', async () => {
    let wanted = true;
    pressed();
    player.play('a', () => wanted);
    wanted = false;
    await player.load('a');
    wanted = true;
    await player.load('b');
    expect(audio.started).toEqual([]);
  });

  it('drops a late sound at the next play and at a stop', async () => {
    pressed();
    await player.load('b');
    player.play('a', () => true);
    player.play('b');
    await player.load('a');
    expect(audio.started).toEqual(['b']);
    player.play('c', () => true);
    player.stop();
    await player.load('c');
    expect(audio.started).toEqual(['b']);
  });
});

describe('left', () => {
  it('counts to the end of what is heard, not of the file', async () => {
    audio.answer = (url) => Promise.resolve(fakeFile(url, 400, 200));
    await player.load('a');
    const context = pressed();
    context.currentTime = 10;
    expect(player.left()).toBe(0);
    player.play('a');
    expect(player.left()).toBeCloseTo(400);
    context.currentTime = 10.3;
    expect(player.left()).toBeCloseTo(100);
    context.currentTime = 10.5;
    expect(player.left()).toBe(0);
  });

  it('is 0 after a stop, and for a file of silence', async () => {
    await player.load('a');
    pressed();
    player.play('a');
    player.stop();
    expect(player.left()).toBe(0);
    expect(audio.stopped).toEqual(['a']);
    audio.answer = (url) => Promise.resolve(fakeFile(url, 0, 0));
    await player.load('silence');
    player.play('silence');
    expect(player.left()).toBe(0);
  });
});

it('stays silent without an error in a browser without AudioContext, and fetches nothing', async () => {
  vi.stubGlobal('AudioContext', undefined);
  vi.stubGlobal('OfflineAudioContext', undefined);
  openAudio();
  await expect(player.load('a')).rejects.toThrow();
  player.play('a');
  player.play('a', () => true);
  player.stop();
  expect(player.left()).toBe(0);
  expect(audio.fetched).toEqual([]);
});
