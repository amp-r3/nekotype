// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, options, createRef, Fragment } from 'preact';
import type { VNode } from 'preact';
import { act } from 'preact/test-utils';
import { createMemoryDb, immersive, recordWrites } from '@/shared/lib';
import type { LearnStore } from '@/entities/learn';
import { canonicalFor } from '@/entities/learn';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { createLearnSession } from '../model/session';
import type { LearnSession } from '../model/session';
import { Clock0, Timers, learnKana, noWords, readyStore, seededRng } from '../lib/test-util';
import { SessionScreen } from './session-screen';

// The session's strings, the lines of the similar pairs among them, come with its runtime.
await loadDictionaryPart('session');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Kana learned a month ago, so that their reviews are due: the session starts with them. */
const dueLong =
  (...kana: string[]) =>
  (store: LearnStore, clock: Clock0): void => {
    for (const k of kana) learnKana(store, clock, k);
    clock.time += 30 * 86_400_000;
  };

async function setup(
  seed: number,
  tasks?: number,
  seedLog?: (store: LearnStore, clock: Clock0) => void,
) {
  const clock = new Clock0();
  const timers = new Timers();
  const db = createMemoryDb();
  const writes = recordWrites(db);
  const store = await readyStore(clock, timers, db);
  seedLog?.(store, clock);
  const session = createLearnSession({
    track: 'hiragana',
    ...noWords,
    store,
    clock,
    scheduler: timers,
    rng: seededRng(seed),
    audio: { play: vi.fn() },
    strictness: () => 'learner',
    ...(tasks === undefined ? {} : { tasks }),
  });
  return { clock, timers, store, session, writes };
}

describe('learning session screen', () => {
  let container: HTMLDivElement;
  let input: HTMLInputElement;
  let prevDiffed: ((vnode: VNode) => void) | undefined;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    prevDiffed = options.diffed?.bind(options);
  });

  afterEach(() => {
    if (prevDiffed) options.diffed = prevDiffed;
    else delete options.diffed;
    render(null, container);
    container.remove();
  });

  async function mount(session: LearnSession, onEnd: () => void = () => undefined): Promise<void> {
    const ref = createRef<HTMLInputElement>();
    await act(() => {
      render(
        <>
          <input ref={ref} />
          <SessionScreen session={session} inputRef={ref} onLeave={() => undefined} onEnd={onEnd} />
        </>,
        container,
      );
    });
    session.start();
    await act(tick);
    if (ref.current === null) throw new Error('no input');
    input = ref.current;
  }

  /** The components that rendered while `action` ran and Preact had its turn. */
  async function rendered(action: () => void): Promise<string[]> {
    const names: string[] = [];
    options.diffed = (vnode: VNode) => {
      if (typeof vnode.type === 'function' && vnode.type !== Fragment) names.push(vnode.type.name);
      if (prevDiffed) prevDiffed(vnode);
    };
    action();
    await tick();
    if (prevDiffed) options.diffed = prevDiffed;
    else delete options.diffed;
    return names;
  }

  const press = (key: string, code = ''): void => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }),
    );
  };

  const typeRomaji = (romaji: string): void => {
    for (const char of romaji) press(char);
  };

  const settle = async (env: Awaited<ReturnType<typeof setup>>): Promise<void> => {
    await act(async () => {
      env.timers.drain();
      await tick();
    });
  };

  /** Answers tasks (introductions first) until the task on screen is `kind`. */
  async function toTask(
    env: Awaited<ReturnType<typeof setup>>,
    kind: 'recall' | 'recognition',
  ): Promise<void> {
    while (env.session.task.value?.kind !== kind) {
      const task = env.session.task.value;
      if (task === null || task.kind === 'break') throw new Error('no task');
      if (task.kind === 'recognition') {
        press(
          String(task.options.indexOf(task.key) + 1),
          `Digit${String(task.options.indexOf(task.key) + 1)}`,
        );
      } else {
        typeRomaji(canonicalFor(task.key));
      }
      await settle(env);
    }
  }

  it('tells the page when the last task is answered', async () => {
    const env = await setup(1, 1);
    const onEnd = vi.fn();
    await mount(env.session, onEnd);
    expect(onEnd).not.toHaveBeenCalled();
    press('a');
    await settle(env);
    expect(env.session.phase.value).toBe('summary');
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('hides the navigation while it is on screen and shows it again after', async () => {
    const env = await setup(1);
    await mount(env.session);
    expect(immersive.value).toBe(true);
    await act(() => {
      render(null, container);
    });
    expect(immersive.value).toBe(false);
  });

  const renders = (names: readonly string[], name: string): number =>
    names.filter((each) => each === name).length;

  it('renders nothing for a recall keystroke or its right answer; one render for the next task', async () => {
    const env = await setup(11);
    await mount(env.session);
    await toTask(env, 'recall');
    const task = env.session.task.value;
    if (task?.kind !== 'recall') throw new Error('not recall');

    for (const char of canonicalFor(task.key))
      expect(
        await rendered(() => {
          press(char);
        }),
      ).toEqual([]);
    expect(env.session.phase.value).toBe('answered');

    const next = await rendered(() => {
      env.timers.drain();
    });
    expect(renders(next, 'SessionScreen')).toBe(1);
    expect(renders(next, 'KanaTask')).toBe(1);
  });

  it('renders nothing for the keys of a wrong recall and once for its answer, held until Enter', async () => {
    const env = await setup(11);
    await mount(env.session);
    await toTask(env, 'recall');
    const task = env.session.task.value;
    if (task?.kind !== 'recall') throw new Error('not recall');

    for (const key of ['x', 'Escape', ...Array.from(canonicalFor(task.key))])
      expect(
        await rendered(() => {
          press(key);
        }),
      ).toEqual([]);
    const answer = await rendered(() => {
      env.timers.drain();
    });
    expect(renders(answer, 'SessionScreen')).toBe(1);
    expect(renders(answer, 'KanaTask')).toBe(1);
    expect(env.session.phase.value).toBe('waiting');
    expect(container.querySelector('.nk-task')?.className).toContain('is-held');

    // Keys before Enter do nothing.
    expect(
      await rendered(() => {
        typeRomaji(canonicalFor(task.key));
        env.timers.drain();
      }),
    ).toEqual([]);
    expect(env.session.task.value).toBe(task);
    press('Enter');
    await act(tick);
    expect(env.session.task.value?.n).toBe(task.n + 1);
  });

  it('draws a tick per task and turns the tick of a task answered wrong to a miss with its answer', async () => {
    const env = await setup(11);
    await mount(env.session);
    await toTask(env, 'recall');
    const task = env.session.task.value;
    if (task?.kind !== 'recall') throw new Error('not recall');
    const ticks = (): string[] =>
      Array.from(container.querySelectorAll('.nk-task__tick')).map((tick) => tick.className);
    expect(ticks()).toHaveLength(30);
    expect(ticks()[task.n - 1]).toContain('is-current');

    // Esc and the right answer: nothing on the keys, the miss with the recorded answer.
    press('Escape');
    typeRomaji(canonicalFor(task.key));
    expect(ticks()[task.n - 1]).not.toContain('is-miss');
    await settle(env);
    expect(ticks()[task.n - 1]).toContain('is-miss');
    press('Enter');
    await act(tick);
    expect(ticks()[task.n - 1]).toContain('is-miss');
    expect(ticks()[task.n - 1]).toContain('is-done');
    expect(ticks().filter((name) => name.includes('is-miss'))).toHaveLength(1);
    expect(ticks()[task.n]).toContain('is-current');
  });

  it('renders once for a recognition answer, when it is recorded', async () => {
    const env = await setup(5);
    await mount(env.session);
    await toTask(env, 'recognition');
    const task = env.session.task.value;
    if (task?.kind !== 'recognition') throw new Error('not recognition');
    const right = task.options.indexOf(task.key) + 1;
    const names = await rendered(() => {
      press(String(right), `Digit${String(right)}`);
      env.timers.flush();
    });
    expect(renders(names, 'SessionScreen')).toBe(1);
    expect(env.session.choice.value?.correct).toBe(true);
  });

  it('takes a wrong choice by number, holds it, then moves on with Enter', async () => {
    const env = await setup(5);
    await mount(env.session);
    await toTask(env, 'recognition');
    const task = env.session.task.value;
    if (task?.kind !== 'recognition') throw new Error('not recognition');
    const wrong = task.options.findIndex((key) => key !== task.key) + 1;
    const names = await rendered(() => {
      press(String(wrong), `Digit${String(wrong)}`);
      env.timers.drain();
    });
    expect(renders(names, 'SessionScreen')).toBe(1);
    expect(env.session.phase.value).toBe('waiting');
    expect(container.querySelector('[role="status"]')?.textContent).not.toBe('');
    press(String(wrong), `Digit${String(wrong)}`);
    expect(env.session.choice.value?.chosen).toBe(task.options[wrong - 1]);
    press('Enter');
    await act(tick);
    expect(env.session.task.value).not.toBe(task);
  });

  it('hints how to go on after a wrong choice: Enter and the word next, and a button on a touch screen', async () => {
    for (const touch of [false, true]) {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: touch && query.includes('pointer: coarse'),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
      const env = await setup(5);
      await mount(env.session);
      await toTask(env, 'recognition');
      const task = env.session.task.value;
      if (task?.kind !== 'recognition') throw new Error('not recognition');
      const wrong = task.options.findIndex((key) => key !== task.key) + 1;
      press(String(wrong), `Digit${String(wrong)}`);
      await settle(env);

      const hint = container.querySelector('.nk-task__foot');
      const goOn = Array.from(container.querySelectorAll('button')).find((button) =>
        button.classList.contains('nk-task__next'),
      );
      if (touch) {
        expect(goOn?.textContent).toBe(t('learn.session.next'));
        expect(hint?.querySelector('kbd')).toBeNull();
        await act(() => {
          goOn?.click();
        });
        await act(tick);
        expect(env.session.task.value).not.toBe(task);
      } else {
        expect(goOn).toBeUndefined();
        expect(hint?.querySelector('kbd')?.textContent).toBe(t('key.enter'));
        expect(hint?.textContent).toContain(t('learn.session.next'));
      }
      render(null, container);
      vi.unstubAllGlobals();
    }
  });

  it('shows the layout notice for a letter of another layout and clears it on the next right key', async () => {
    const env = await setup(11);
    await mount(env.session);
    await toTask(env, 'recall');
    const notice = (): string | undefined =>
      container.querySelector('.nk-task__notice')?.textContent ?? undefined;
    press('ф', 'KeyA');
    await act(tick);
    expect(notice()).toBe(t('stage.switchLayout'));
    press('a', 'KeyA');
    await act(tick);
    expect(notice()).not.toBe(t('stage.switchLayout'));
  });

  it('names the right option after a wrong choice and says the pair in the status', async () => {
    const env = await setup(5);
    await mount(env.session);
    await toTask(env, 'recognition');
    const task = env.session.task.value;
    if (task?.kind !== 'recognition') throw new Error('not recognition');
    const wrong = task.options.findIndex((key) => key !== task.key) + 1;
    const chosen = task.options[wrong - 1] ?? task.key;
    press(String(wrong), `Digit${String(wrong)}`);
    await settle(env);
    const kana = (key: string): string => key.slice(key.indexOf(':') + 1);
    const names = Array.from(container.querySelectorAll('.nk-opt')).map((b) =>
      b.getAttribute('aria-label'),
    );
    expect(names).toContain(t('learn.option.reveal', { kana: kana(task.key) }));
    expect(names).toContain(t('learn.option.wrong', { kana: kana(chosen) }));
    // `め is me · nu is ぬ`.
    expect(container.querySelector('[role="status"] .nk-task__fb-pair')?.textContent).toBe(
      t('session.feedback.chosen', {
        yours: kana(chosen),
        yoursRomaji: canonicalFor(chosen),
        romaji: task.romaji,
        kana: kana(task.key),
      }),
    );
  });

  it('announces a new recall task in a polite live region', async () => {
    const env = await setup(11);
    await mount(env.session);
    await toTask(env, 'recall');
    await act(tick);
    const task = env.session.task.value;
    if (task?.kind !== 'recall') throw new Error('not recall');
    expect(container.querySelector('[aria-live="polite"].sr-only')?.textContent).toBe(
      t('learn.session.ask.recall', { kana: task.kana }),
    );
  });

  describe('feedback that teaches (D23)', () => {
    const status = (): string => container.querySelector('[role="status"]')?.textContent ?? '';

    it('compares a wrong recall in the stage, with the difference of the pair and the promise', async () => {
      const env = await setup(1, undefined, dueLong('は'));
      await mount(env.session);
      expect(env.session.task.value).toMatchObject({ kind: 'recall', kana: 'は' });
      typeRomaji('hoa');
      await settle(env);

      const task = container.querySelector('.nk-task');
      expect(task?.className).toContain('is-wrong');
      expect(task?.className).toContain('is-held');
      // The right kana keeps its place with its romaji; the learner's stands left of it.
      expect(container.querySelector('.nk-task__yours')?.textContent).toBe(
        `${t('session.youTyped')}ほho`,
      );
      expect(container.querySelector('.nk-task__right [data-task-kana]')?.textContent).toBe('は');
      expect(container.querySelector('.nk-task__right-r')?.textContent).toBe('ha');
      expect(container.querySelector('.nk-task__fb-line')?.textContent).toBe(
        t('session.pair.h.ha.ho'),
      );
      // Its kana are in the Japanese face.
      expect(
        Array.from(container.querySelectorAll('.nk-task__fb-line [lang="ja"]'))
          .map((kana) => kana.textContent)
          .sort(),
      ).toEqual(['は', 'ほ']);
      expect(container.querySelector('.nk-task__promise')?.textContent).toBe(
        t('session.promise.one', { kana: 'は' }),
      );
      // A screen reader hears the pair as a sentence: `ho is ほ · this is は ha`.
      expect(status()).toContain(
        t('session.feedback.typed', { yoursRomaji: 'ho', yours: 'ほ', kana: 'は', romaji: 'ha' }),
      );
      // The key line says how to go on.
      expect(container.querySelector('.nk-task__foot kbd')?.textContent).toBe(t('key.enter'));
    });

    it('has no difference line for a pair the table does not hold', async () => {
      const env = await setup(1, undefined, dueLong('し'));
      await mount(env.session);
      typeRomaji('suhi');
      await settle(env);
      expect(container.querySelector('.nk-task__yours')?.textContent).toContain('す');
      expect(container.querySelector('.nk-task__fb-line')).toBeNull();
      expect(container.querySelector('.nk-task__promise')).not.toBeNull();
    });

    it('shows nothing for a slip, and its tick stays right', async () => {
      const env = await setup(1, undefined, dueLong('か'));
      await mount(env.session);
      typeRomaji('gka');
      await act(async () => {
        env.timers.flush();
        await tick();
      });
      expect(container.querySelector('.nk-task__feedback')).toBeNull();
      expect(container.querySelector('.nk-task')?.className).not.toContain('is-held');
      expect(container.querySelector('.nk-task__tick')?.className).not.toContain('is-miss');
    });
  });

  describe('the round (decision 162)', () => {
    it('lists its kana on a screen of its own, then shows its line, its ticks and no promise', async () => {
      const env = await setup(1, 1, dueLong('は'));
      await mount(env.session);
      typeRomaji('hoa');
      await settle(env);
      press('Enter');
      await act(tick);

      const task = container.querySelector('.nk-task');
      expect(task?.getAttribute('data-kind')).toBe('break');
      expect(container.querySelector('[data-testid="task-session"]')?.textContent).toBe(
        `${t('session.round')} · ${t('session.round.kana.one', { count: 1 })}`,
      );
      expect(container.querySelector('.nk-break__t')?.textContent).toBe(t('session.round.title'));
      expect(container.querySelector('.nk-break__k')?.textContent).toBe('は');
      expect(container.querySelector('.nk-break__d')?.textContent).toBe(t('session.round.line'));
      const start = Array.from(container.querySelectorAll('button')).find((button) =>
        button.textContent.startsWith(t('session.start')),
      );
      expect(start).toBeDefined();
      // Letters wait for `start`.
      typeRomaji('ha');
      expect(env.session.task.value?.kind).toBe('break');
      await act(() => {
        start?.click();
      });
      await act(tick);

      expect(container.querySelector('.nk-task')?.getAttribute('data-kind')).toBe('recall');
      expect(container.querySelector('[data-testid="task-session"]')?.textContent).toBe(
        `${t('session.round')} · 1 ${t('learn.session.of')} 1`,
      );
      expect(container.querySelectorAll('.nk-task__ticks-round .nk-task__tick')).toHaveLength(1);
      expect(container.querySelector('.nk-task__ticks-main .is-miss')).not.toBeNull();
      typeRomaji('hoa');
      await settle(env);
      expect(container.querySelector('.nk-task__ticks-round .is-miss')).not.toBeNull();
      expect(container.querySelector('.nk-task__fb-line')).not.toBeNull();
      expect(container.querySelector('.nk-task__promise')).toBeNull();
    });
  });

  it('writes no IndexedDB record inside a keystroke handler', async () => {
    const env = await setup(11);
    await mount(env.session);
    await toTask(env, 'recall');
    const before = env.writes.length;
    const current = env.session.task.value;
    if (current?.kind !== 'recall') throw new Error('not recall');
    for (const char of canonicalFor(current.key)) {
      press(char);
      expect(env.writes.length).toBe(before);
    }
    // The record follows outside the handler, and the write after it.
    env.timers.flush();
    await tick();
    env.timers.flush();
    await tick();
    expect(env.writes.length).toBeGreaterThan(before);
  });
});
