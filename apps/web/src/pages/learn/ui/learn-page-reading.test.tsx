// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { trackItems, WORDS_NEW } from '@nekotype/model';
import { getDatabase, onSyncRequest } from '@/shared/lib';
import { learnVersion } from '@/entities/learn';
import { loadWordSet } from '@/entities/prompt';
import { LearnPage } from './learn-page';
import { learnAts, seedLog } from '../lib/test-util';

// The reading session through the page (P12 plan, D10): the offer with nothing due, the session on
// the real store, its end, and the home again. The store is read once per page load, so the log is
// seeded before the page first renders: a file of its own.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const HOUR = 3_600_000;

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

describe('learn page: reading when nothing is due', () => {
  const container = document.createElement('div');

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  async function until<T>(find: () => T | null | undefined, what: string): Promise<T> {
    for (let i = 0; i < 200; i += 1) {
      const found = find();
      if (found !== null && found !== undefined) return found;
      await act(settle);
    }
    throw new Error(`no ${what}: ${container.textContent.slice(0, 400)}`);
  }
  const button = (name: string): HTMLButtonElement | undefined =>
    [...container.querySelectorAll('button')].find((b) => b.textContent.startsWith(name));
  const press = (key: string): void => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  };

  it('is offered, is not on Enter, ends with its own screen and leaves the log as it was', async () => {
    const db = await getDatabase();
    // Every hiragana kana learned today and reviewed every 2 hours since: the planner looks ahead by
    // that habit, so none is due, and none is new. The new words of the day are taken too, or the
    // words would be the main action (P13 plan, D14).
    const { words } = (await loadWordSet()).set;
    await seedLog(db, Date.now() - 8 * HOUR, (store, clock) => {
      const start = clock.time;
      const keys = trackItems('hiragana').map((item) => item.key);
      const answerAll = (at: number): void => {
        clock.time = at;
        for (const key of keys) {
          store.recordAnswer({
            task: 'recall',
            key,
            ok: true,
            keystrokes: [{ t: 700, accepted: true }],
            hint: false,
            wrong: null,
            alt: null,
            misses: 0,
          });
        }
      };
      for (const key of keys) store.introduce(key);
      for (const at of learnAts(start)) answerAll(at);
      for (const hours of [2, 4, 6]) answerAll(start + hours * HOUR);
      clock.time = Date.now() - 1000;
      store.startWords();
      for (const { key } of words.slice(0, WORDS_NEW[1])) store.introduce(key);
    });
    const log = structuredClone(await db.getAll('log'));
    const meta = structuredClone(await db.getAll('meta'));
    const sync = vi.fn();
    const stop = onSyncRequest(sync);

    document.body.appendChild(container);
    render(<LearnPage />, container);
    await until(() => button('read words'), 'offer');
    expect(container.querySelector('[data-testid="home-reason"]')?.getAttribute('data-kind')).toBe(
      'none',
    );
    expect(document.activeElement).not.toBe(button('read words'));
    const version = learnVersion.value;

    await act(() => button('read words')?.click());
    const line = await until(
      () => container.querySelector('[data-testid="task-session"]'),
      'session',
    );
    expect(line.textContent).toBe('reading · 1 of 20');
    expect(button('leave session')).toBeDefined();

    // One word, revealed and typed as it says, then Leave: the end lists it.
    const word = container.querySelector('.nk-word__kana')?.getAttribute('aria-label') ?? '';
    const tokens = container.querySelectorAll('.nk-word__t').length;
    for (let i = 0; i < tokens; i++) {
      await act(() => {
        press('Escape');
      });
      const shown = container.querySelector('.nk-task__notice')?.textContent ?? '';
      const romaji = /revealed: ([a-z'-]+)/.exec(shown)?.[1] ?? '';
      await act(() => {
        for (const char of romaji) press(char);
      });
    }
    await until(() => container.querySelector('.nk-task.is-held'), 'judged word');
    await act(() => button('leave session')?.click());
    await until(() => container.querySelector('[data-testid="reading-end"]'), 'end');
    expect(
      [...container.querySelectorAll('[data-testid="word-tile"]')].map((tile) =>
        tile.getAttribute('data-word'),
      ),
    ).toEqual([word]);
    expect(container.querySelector('[data-testid="reading-wrong"]')?.textContent).toBe('1 word');
    expect(container.textContent).not.toContain('session summary');

    // Enter goes home, where nothing is due still.
    await act(() => {
      press('Enter');
    });
    await until(() => button('read words'), 'offer');
    await act(settle);
    stop();
    expect(sync).not.toHaveBeenCalled();
    expect(learnVersion.value).toBe(version);
    expect(await db.getAll('log')).toEqual(log);
    expect(await db.getAll('meta')).toEqual(meta);
  });
});
