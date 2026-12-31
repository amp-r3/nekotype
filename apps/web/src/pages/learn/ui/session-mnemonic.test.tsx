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
import {
  Clock0,
  Timers,
  dueLong,
  key,
  learnKana,
  noWords,
  readyStore,
  seededRng,
  wordsOf,
  fakeSound,
} from '../lib/test-util';
import { SessionScreen } from './session-screen';

// The mnemonics on a session's screens (P11 plan, D9; design decision 185). The part is not loaded
// when the first test runs and stays loaded after the second one asks for it.
await loadDictionaryPart('session');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function setup(seedLog?: (store: LearnStore, clock: Clock0) => void, words = noWords) {
  const clock = new Clock0();
  const timers = new Timers();
  const store = await readyStore(clock, timers);
  seedLog?.(store, clock);
  const introduced: (boolean | undefined)[] = [];
  const session = createLearnSession({
    track: 'hiragana',
    ...words,
    store: {
      ...store,
      introduce: (each, mnemonic) => {
        introduced.push(mnemonic);
        store.introduce(each, mnemonic);
      },
    },
    clock,
    scheduler: timers,
    rng: seededRng(11),
    ...fakeSound(),
    strictness: () => 'learner',
  });
  return { timers, session, introduced };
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

  /** Types the romaji of the introduction on screen and lets its record run. */
  async function answerIntroduction(env: Awaited<ReturnType<typeof setup>>): Promise<void> {
    const task = env.session.task.value;
    if (task?.kind !== 'introduction') throw new Error('not an introduction');
    await act(async () => {
      for (const letter of task.romaji) press(letter);
      env.timers.flush();
      await tick();
    });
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
    // The log is told so (ADR 143).
    await answerIntroduction(env);
    expect(env.introduced).toEqual([false]);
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
    expect(narrow?.textContent).toBe(`${t('session.newKana')} · ${task.row.kana.join('')}`);
    expect(container.querySelector('.nk-task__row.is-up')?.textContent).toBe(
      task.row.kana.join(''),
    );
    await answerIntroduction(env);
    expect(env.introduced).toEqual([true]);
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
      t('session.stage.switchLayout'),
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
      // Two lines from the start, for the mnemonic a reveal shows (P16 plan, D9).
      expect(section()?.classList.contains('is-notice-2')).toBe(true);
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
  describe('after a reveal (P16 plan, D9; decision 210)', () => {
    const shownMnemonics = (): string[] =>
      Array.from(
        container.querySelectorAll<HTMLElement>('.nk-task__notice [data-testid="mnemonic"]'),
      )
        .filter((each) => each.parentElement?.hidden === false)
        .map((each) => each.textContent);
    const revealLine = (): Element | null =>
      container.querySelector('.nk-task__notice .sr-only [role="status"]');

    /** Answers the five recalls before the first word, which is `text`. */
    async function toWord(text: string, kana: readonly string[]) {
      const env = await setup(dueLong(...kana), wordsOf([text]));
      await mount(env.session);
      for (let n = 1; n <= 5; n++) {
        const task = env.session.task.value;
        if (task?.kind !== 'recall') throw new Error('not recall');
        await act(() => {
          for (const char of canonicalFor(task.key)) press(char);
          env.timers.drain();
        });
        await act(tick);
      }
      const task = env.session.task.value;
      if (task?.kind !== 'word') throw new Error('not a word');
      return { env, task };
    }

    it('shows the mnemonic of a recall, keeps `revealed` for a screen reader and renders nothing', async () => {
      await loadDictionaryPart('mnemonics');
      const env = await setup(due);
      await mount(env.session);
      const task = env.session.task.value;
      if (task?.kind !== 'recall') throw new Error('not recall');
      expect(task.mnemonic).toBe(mnemonicOf(task.key));
      expect(shownMnemonics()).toEqual([]);
      const reveal = await rendered(() => {
        press('Escape');
      });
      expect(reveal).toEqual([]);
      expect(shownMnemonics()).toEqual([mnemonicOf(task.key)]);
      expect(revealLine()?.textContent).toBe(`${t('session.revealed')} ${canonicalFor(task.key)}`);
      // A layout notice takes the line, with no render.
      const layout = await rendered(() => {
        press('ф', 'KeyA');
      });
      expect(layout).toEqual([]);
      expect(shownMnemonics()).toEqual([]);
    });

    it('shows the mnemonic of the kana at the caret of a word, gone when the caret goes on', async () => {
      await loadDictionaryPart('mnemonics');
      const kana = ['ぬ', 'い', 'ぐ', 'る', 'み'];
      const { task } = await toWord('ぬいぐるみ', kana);
      expect(task.mnemonics).toEqual(kana.map((each) => mnemonicOf(key(each))));
      expect(section()?.classList.contains('is-notice-2')).toBe(true);
      for (const char of 'nui') press(char);
      const reveal = await rendered(() => {
        press('Escape');
      });
      expect(reveal).toEqual([]);
      expect(shownMnemonics()).toEqual([mnemonicOf(key('ぐ'))]);
      await act(() => {
        press('g');
        press('u');
      });
      expect(shownMnemonics()).toEqual([]);
    });

    it('shows `wa` and no mnemonic for the particle は, whose mnemonic says `ha`', async () => {
      await loadDictionaryPart('mnemonics');
      const kana = ['こ', 'ん', 'に', 'ち', 'は'];
      const { env, task } = await toWord('こんにちは', kana);
      expect(task.mnemonics).toEqual([
        ...kana.slice(0, 4).map((each) => mnemonicOf(key(each))),
        null,
      ]);
      for (const char of 'konnichi') press(char);
      await act(() => {
        press('Escape');
      });
      expect(env.session.notice.value).toEqual({ kind: 'revealed', answer: 'wa', token: 4 });
      expect(shownMnemonics()).toEqual([]);
      expect(revealLine()).toBeNull();
      expect(container.querySelector('.nk-task__notice')?.textContent).toContain(
        `${t('session.revealed')} wa`,
      );
    });

    it('shows none in a row of the test, whose notice line keeps one line', async () => {
      await loadDictionaryPart('mnemonics');
      const env = await setup();
      await mount(env.session);
      await act(() => {
        env.session.startTest('hiragana');
      });
      await act(() => {
        env.session.advance();
      });
      await act(tick);
      expect(env.session.task.value?.kind).toBe('place');
      expect(section()?.classList.contains('is-notice-2')).toBe(false);
      await act(() => {
        press('Escape');
      });
      expect(env.session.notice.value.kind).toBe('revealed');
      expect(shownMnemonics()).toEqual([]);
      expect(container.querySelector('.nk-task__notice .sr-only')).toBeNull();
      expect(container.querySelector('.nk-task__notice')?.textContent).toContain(
        t('session.revealed'),
      );
    });
  });
});
