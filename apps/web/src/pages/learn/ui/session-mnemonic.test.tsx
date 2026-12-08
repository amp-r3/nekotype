// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, options, createRef, Fragment } from 'preact';
import type { VNode } from 'preact';
import { act } from 'preact/test-utils';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { canonicalFor, mnemonicOf } from '@/entities/learn';
import type { LearnStore } from '@/entities/learn';
import { createLearnSession } from '../model/session';
import type { LearnSession } from '../model/session';
import { Clock0, Timers, learnKana, noWords, readyStore, seededRng } from '../lib/test-util';
import { SessionScreen } from './session-screen';

// The mnemonics on a session's screens (P11 plan, D9; design decision 185). The part is not loaded
// when the first test runs and stays loaded after the second one asks for it.
await loadDictionaryPart('session');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function setup(seedLog?: (store: LearnStore, clock: Clock0) => void) {
  const clock = new Clock0();
  const timers = new Timers();
  const store = await readyStore(clock, timers);
  seedLog?.(store, clock);
  const session = createLearnSession({
    track: 'hiragana',
    ...noWords,
    store,
    clock,
    scheduler: timers,
    rng: seededRng(11),
    audio: { play: vi.fn() },
    strictness: () => 'learner',
  });
  return { timers, session };
}

/** Kana learned a month ago: the session starts with their recalls. */
const due = (store: LearnStore, clock: Clock0): void => {
  for (const kana of ['あ', 'い', 'う', 'え', 'お']) learnKana(store, clock, kana);
  clock.time += 30 * 86_400_000;
};

describe('the mnemonics of a session', () => {
  let container: HTMLDivElement;
  let input: HTMLInputElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  async function mount(session: LearnSession): Promise<void> {
    const ref = createRef<HTMLInputElement>();
    await act(() => {
      render(
        <>
          <input ref={ref} />
          <SessionScreen
            session={session}
            inputRef={ref}
            onLeave={() => undefined}
            onEnd={() => undefined}
          />
        </>,
        container,
      );
    });
    session.start();
    await act(tick);
    if (ref.current === null) throw new Error('no input');
    input = ref.current;
  }

  const press = (key: string, code = ''): void => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }),
    );
  };

  /** The components that rendered while `action` ran and Preact had its turn. */
  async function rendered(action: () => void): Promise<string[]> {
    const previous = options.diffed?.bind(options);
    const names: string[] = [];
    options.diffed = (vnode: VNode) => {
      if (typeof vnode.type === 'function' && vnode.type !== Fragment) names.push(vnode.type.name);
      previous?.(vnode);
    };
    action();
    await tick();
    if (previous === undefined) delete options.diffed;
    else options.diffed = previous;
    return names;
  }

  const section = (): Element | null => container.querySelector('[data-testid="kana-task"]');
  const line = (): HTMLElement | null =>
    container.querySelector('.nk-task__notice [data-testid="mnemonic"]');

  it('shows the introduction without one while the part is not loaded', async () => {
    const env = await setup();
    await mount(env.session);
    const task = env.session.task.value;
    if (task?.kind !== 'introduction') throw new Error('not an introduction');
    expect(task.mnemonic).toBeNull();
    // The line keeps its two lines.
    expect(section()?.classList.contains('is-notice-2')).toBe(true);
    expect(line()).toBeNull();
  });

  it('shows the mnemonic of a new kana, and the row in both places', async () => {
    await loadDictionaryPart('mnemonics');
    const env = await setup();
    await mount(env.session);
    const task = env.session.task.value;
    if (task?.kind !== 'introduction') throw new Error('not an introduction');
    expect(line()?.textContent).toBe(mnemonicOf(task.key));
    expect(line()?.parentElement?.hidden).toBe(false);
    // Below 640px the row stands in the caption; CSS picks one of the two.
    const narrow = container.querySelector('.nk-task__cap-narrow');
    expect(narrow?.textContent).toBe(`${t('learn.session.newKana')} · ${task.row.kana.join('')}`);
    expect(container.querySelector('.nk-task__row.is-up')?.textContent).toBe(
      task.row.kana.join(''),
    );
  });

  it('gives the line to a layout notice, with no render', async () => {
    const env = await setup();
    await mount(env.session);
    const holder = line()?.parentElement;
    const wrongLayout = await rendered(() => {
      press('ф', 'KeyA');
    });
    expect(wrongLayout).toEqual([]);
    expect(holder?.hidden).toBe(true);
    expect(container.querySelector('.nk-task__notice')?.textContent).toContain(
      t('stage.switchLayout'),
    );
    const task = env.session.task.value;
    if (task?.kind !== 'introduction') throw new Error('not an introduction');
    const right = await rendered(() => {
      press(task.romaji.charAt(0), 'KeyA');
    });
    expect(right).toEqual([]);
    // A kana of one letter is answered by it; the notice is gone either way.
    expect(holder?.hidden).toBe(false);
  });

  it("shows the right kana's mnemonic on a revealed recall, and none when a kana was named", async () => {
    // happy-dom leaves the rejection of a cancelled animation unhandled: several keys are rejected.
    const flashes = vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([]);
    for (const named of [false, true]) {
      const env = await setup(due);
      await mount(env.session);
      const task = env.session.task.value;
      if (task?.kind !== 'recall') throw new Error('not recall');
      expect(section()?.classList.contains('is-notice-2')).toBe(false);
      await act(() => {
        // Another learned vowel, twice: more than a slip, and it names a kana.
        if (named) {
          const other = canonicalFor(task.key) === 'a' ? 'i' : 'a';
          press(other);
          press(other);
        } else {
          env.session.handleIntent({ kind: 'reveal' });
        }
        for (const char of canonicalFor(task.key)) press(char);
        env.timers.drain();
      });
      await act(tick);
      const shown = container.querySelector('.nk-task__feedback [data-testid="mnemonic"]');
      expect(env.session.feedback.value).not.toBeNull();
      expect(shown?.textContent ?? null).toBe(named ? null : mnemonicOf(task.key));
      render(null, container);
    }
    flashes.mockRestore();
  });
});
