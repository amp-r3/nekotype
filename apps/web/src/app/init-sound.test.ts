// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { decodePage } from '@nekotype/shared/runtime';
import { flushLearning, introduce, initLearn, resetLearning, startSession } from '@/entities/learn';
import { setSoundOn } from '@/entities/settings';
import { STORAGE_KEYS, getDatabase } from '@/shared/lib';
import { initApp } from './init';

// The switch of the sound (learning-sound.md) in the whole app: the log of a session names it, and
// nothing else that is stored knows of it (P10, acceptance 6).

it('is a fact of a session, survives "Reset progress" and changes no document', async () => {
  await initApp();
  await initLearn();
  const db = await getDatabase();
  const settings = await db.get('settings', 'current');

  startSession();
  introduce('hiragana:あ');
  setSoundOn(false);
  startSession();
  introduce('hiragana:い');
  await flushLearning();
  const log = (await db.getAll('log')).flatMap((page) => decodePage(page) ?? []);
  expect(log.flatMap((event) => (event.t === 'start' ? [event.facts?.sound] : []))).toEqual([
    true,
    false,
  ]);

  await resetLearning();
  expect(localStorage.getItem(STORAGE_KEYS.SOUND)).toBe('off');
  expect(await db.get('settings', 'current')).toEqual(settings);
});
