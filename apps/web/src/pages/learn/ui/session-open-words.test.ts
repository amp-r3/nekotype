// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { DAY_MS, trackItems } from '@nekotype/model';
import { learnKey, seedLog } from '../lib/test-util';
import type { WordSession } from './session-runtime';

// Opening a word session (P13 plan, D11) on the real store and the real chunks.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const chunk = vi.hoisted(() => ({ broken: '' }));
const readUnless = async (name: string, original: () => Promise<{ readonly default: unknown }>) => {
  const actual = await original();
  return {
    get default() {
      return chunk.broken === name ? null : actual.default;
    },
  };
};
vi.mock('@/entities/prompt/content/kana-words.json', (original) => readUnless('set', original));
vi.mock('@/entities/prompt/content/words-hiragana.json', (original) =>
  readUnless('words', original),
);

/**
 * `openWords` in a copy of the app of its own, with the chunk `broken` failing: a chunk that loads
 * is kept, also one still on its way when another has failed, so the cases must share none.
 */
async function openWith(broken = ''): Promise<WordSession | null> {
  vi.resetModules();
  chunk.broken = broken;
  const { getDatabase } = await import('@/shared/lib');
  await seedLog(await getDatabase(), Date.now() - 2 * DAY_MS, (store, clock) => {
    for (const { key } of trackItems('hiragana').slice(0, 20)) learnKey(store, clock, key);
  });
  const { initLearn } = await import('@/entities/learn');
  await initLearn();
  const { openWords } = await import('./session-runtime');
  return openWords();
}

describe('openWords', () => {
  it.each(['set', 'words'])('is null when the chunk of the %s does not load', async (name) => {
    expect(await openWith(name)).toBeNull();
  });

  it('gives a session and its kit, which start with a new word of the set', async () => {
    const opened = await openWith();
    if (opened === null) throw new Error('no session');
    const { session, kit } = opened;
    session.startWords(kit);
    const task = session.task.value;
    if (task?.kind !== 'word') throw new Error('no word');
    expect(task).toMatchObject({ use: 'new', n: 1 });
    expect(session.total).toBe(3);
    session.leave();
    expect(session.phase.value).toBe('idle');
  });
});
