// @vitest-environment happy-dom
import { originOf } from '@nekotype/engine';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, options, createRef, Fragment } from 'preact';
import { signal } from '@preact/signals';
import type { VNode } from 'preact';
import { act } from 'preact/test-utils';
import { createMemoryDb, immersive, recordWrites } from '@/shared/lib';
import type { LearnStore } from '@/entities/learn';
import { canonicalFor } from '@/entities/learn';
import { setSoundOn, soundOn } from '@/entities/settings';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { createLearnSession } from '../model/session';
import type { Choice, LearnSession, LearnSessionDeps, TaskView } from '../model/session';
import type { Feedback } from '../lib/feedback';
import {
  Clock0,
  Timers,
  dueLong,
  key as kanaKey,
  learnKana,
  learnKey,
  noWords,
  readyStore,
  seededRng,
  wordsOf,
  fakeSound,
} from '../lib/test-util';
import { SessionScreen } from './session-screen';

// The report dialog waits for its styles, which happy-dom does not load.
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

// The session's strings, the lines of the similar pairs among them, come with its runtime.
await loadDictionaryPart('session');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function setup(
  seed: number,
  tasks?: number,
  seedLog?: (store: LearnStore, clock: Clock0) => void,
  words = noWords,
  extra: Partial<LearnSessionDeps> = {},
) {
  const clock = new Clock0();
  const timers = new Timers();
  const db = createMemoryDb();
  const writes = recordWrites(db);
  const store = await readyStore(clock, timers, db);
  seedLog?.(store, clock);
  const session = createLearnSession({
    track: 'hiragana',
    ...words,
    store,
    clock,
    scheduler: timers,
    rng: seededRng(seed),
    ...fakeSound(),
    strictness: () => 'learner',
    ...(tasks === undefined ? {} : { tasks }),
    ...extra,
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

  async function mount(
    session: LearnSession,
    onEnd: () => void = () => undefined,
    start: () => void = session.start,
  ): Promise<void> {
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
    start();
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

  const keydownOnBody = (key: string): void => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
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

  async function answerRecall(env: Awaited<ReturnType<typeof setup>>): Promise<void> {
    const task = env.session.task.value;
    if (task?.kind !== 'recall') throw new Error('not recall');
    typeRomaji(canonicalFor(task.key));
    await settle(env);
  }

  /** Answers tasks (introductions first) until the task on screen is `kind`. */
  async function toTask(
    env: Awaited<ReturnType<typeof setup>>,
    kind: 'recall' | 'recognition' | 'contrast' | 'script' | 'build' | 'transfer',
  ): Promise<void> {
    while (env.session.task.value?.kind !== kind) {
      const task = env.session.task.value;
      if (task === null || task.kind === 'break') throw new Error('no task');
      if (
        task.kind === 'word' ||
        task.kind === 'rule' ||
        task.kind === 'run' ||
        task.kind === 'meaning' ||
        task.kind === 'sentence' ||
        task.kind === 'place'
      ) {
        throw new Error('a word');
      }
      if (task.kind === 'recognition' || task.kind === 'contrast' || task.kind === 'transfer') {
        press(
          String(task.options.indexOf(task.key) + 1),
          `Digit${String(task.options.indexOf(task.key) + 1)}`,
        );
      } else if (task.kind === 'script') {
        press(task.key.startsWith('hiragana:') ? '1' : '2', 'Digit1');
      } else if (task.kind === 'mismatch') {
        press(String(task.index + 1), `Digit${String(task.index + 1)}`);
      } else {
        typeRomaji(canonicalFor(task.key));
      }
      await settle(env);
    }
  }

  /** ぬ and め given for one another, in a session of kana learned a month ago. */
  const confused =
    (...kana: string[]) =>
    (store: LearnStore, clock: Clock0): void => {
      for (const each of kana) learnKana(store, clock, each);
      for (const [asked, given] of [
        ['ぬ', 'め'],
        ['め', 'ぬ'],
      ] as const) {
        for (let i = 0; i < 3; i++) {
          store.recordAnswer({
            task: 'recognition',
            key: kanaKey(asked),
            ok: false,
            ms: 900,
            hint: false,
            wrong: kanaKey(given),
            alt: null,
            misses: 0,
          });
        }
      }
      clock.time += 30 * 86_400_000;
    };

  const cards = (): HTMLButtonElement[] => [
    ...container.querySelectorAll<HTMLButtonElement>('.nk-task__options .nk-opt'),
  ];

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

  describe('`listen again` of an introduction (P10, acceptance 6)', () => {
    const speaker = (): HTMLButtonElement | null => container.querySelector('.nk-say');
    const space = (repeat = false): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', {
        key: ' ',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      input.dispatchEvent(event);
      return event;
    };
    const switches = { soundOn, setSound: setSoundOn };

    afterEach(() => {
      setSoundOn(true);
    });

    it('plays by Space, once for a key held down, and by the speaker, rendering nothing', async () => {
      const env = await setup(3, undefined, undefined, noWords, fakeSound(true));
      await mount(env.session);
      await settle(env);
      const played = env.session.task.value;
      if (played?.kind !== 'introduction') throw new Error('not an introduction');
      const audio = vi.spyOn(env.session, 'listen');
      expect(speaker()?.getAttribute('aria-label')).toBe(t('session.listenAgain'));
      expect(speaker()?.textContent).toBe(t('session.key.space'));
      expect(speaker()?.hidden).toBe(false);

      let event: KeyboardEvent | null = null;
      expect(
        await rendered(() => {
          event = space();
          space(true);
        }),
      ).toEqual([]);
      expect(event).toMatchObject({ defaultPrevented: true });
      expect(audio).toHaveBeenCalledTimes(1);

      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      speaker()?.dispatchEvent(down);
      expect(down.defaultPrevented).toBe(true);
      expect(
        await rendered(() => {
          speaker()?.click();
        }),
      ).toEqual([]);
      expect(document.activeElement).toBe(input);
    });

    it('plays the kana of the task', async () => {
      const sound = fakeSound(true);
      const env = await setup(3, undefined, undefined, noWords, sound);
      await mount(env.session);
      await settle(env);
      sound.audio.play.mockClear();
      space();
      expect(sound.audio.play.mock.calls.map(([each]) => each)).toEqual([kanaKey('あ')]);
    });

    it('is not there while the switch is off, and Space does nothing', async () => {
      const env = await setup(3, undefined, undefined, noWords, switches);
      const play = vi.spyOn(env.session, 'listen');
      await mount(env.session);
      await act(() => {
        container.querySelector<HTMLButtonElement>('.nk-task__bar [role="switch"]')?.click();
      });
      expect(speaker()?.hidden).toBe(true);
      space();
      expect(play).not.toHaveBeenCalled();
      expect(env.session.phase.value).toBe('task');
    });
  });

  it('renders its switch alone when the sound is turned off, and keeps the field focused', async () => {
    const env = await setup(3, undefined, undefined, noWords, { soundOn, setSound: setSoundOn });
    await mount(env.session);
    const speaker = container.querySelector<HTMLButtonElement>('.nk-task__bar [role="switch"]');
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    speaker?.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    const names = await rendered(() => {
      speaker?.click();
    });
    expect(soundOn.value).toBe(false);
    expect([...new Set(names)].sort()).toEqual(['Icon', 'SoundOffIcon', 'SoundSwitch']);
    expect(document.activeElement).toBe(input);
    setSoundOn(true);
  });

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
    const romaji = canonicalFor(task.key);
    const missed = (): string | null | undefined =>
      container.querySelector('[data-task-missed]')?.textContent;
    const typeLine = (): HTMLElement | null =>
      container.querySelector<HTMLElement>('[data-testid="task-type"]');

    // A rejected key stays on screen until Backspace takes it away (decision 205); a reveal takes
    // every one away (P16 plan, D8).
    for (const key of ['x', 'Backspace', 'x'])
      expect(
        await rendered(() => {
          press(key);
        }),
      ).toEqual([]);
    expect(missed()).toBe('x');
    expect(
      await rendered(() => {
        press('Escape');
      }),
    ).toEqual([]);
    expect(missed()).toBe('');
    // After Esc the key line says what to type (decision 206).
    expect(typeLine()?.hidden).toBe(false);
    expect(typeLine()?.textContent).toBe(`${t('session.type')} ${romaji}`);
    for (const key of Array.from(romaji))
      expect(
        await rendered(() => {
          press(key);
        }),
      ).toEqual([]);
    expect(missed()).toBe('');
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
    expect(env.session.choice.value?.index).toBe(wrong - 1);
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
        expect(goOn?.textContent).toBe(t('session.next'));
        expect(hint?.querySelector('kbd')).toBeNull();
        await act(() => {
          goOn?.click();
        });
        await act(tick);
        expect(env.session.task.value).not.toBe(task);
      } else {
        expect(goOn).toBeUndefined();
        expect(hint?.querySelector('kbd')?.textContent).toBe(t('key.enter'));
        expect(hint?.textContent).toContain(t('session.next'));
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
    expect(notice()).toBe(t('session.stage.switchLayout'));
    press('a', 'KeyA');
    await act(tick);
    expect(notice()).not.toBe(t('session.stage.switchLayout'));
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
    expect(names).toContain(t('session.option.reveal', { kana: kana(task.key) }));
    expect(names).toContain(t('session.option.wrong', { kana: kana(chosen) }));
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
      t('session.ask.recall', { kana: task.kana }),
    );
  });

  describe('the keys of a typed task (P16 plan, D7, D8)', () => {
    const missed = (): string | null | undefined =>
      container.querySelector('[data-task-missed]')?.textContent;
    const hint = (id: string): HTMLElement | null =>
      container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const keydown = (target: EventTarget, init: KeyboardEventInit): void => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
      );
    };

    it('shows the answer on Enter only while a rejected key stands, rendering nothing', async () => {
      const env = await setup(11);
      await mount(env.session);
      await toTask(env, 'recall');
      const task = env.session.task.value;
      if (task?.kind !== 'recall') throw new Error('not recall');
      press('Enter');
      expect(env.session.notice.value.kind).toBe('none');
      expect(hint('task-show-answer')?.hidden).toBe(true);
      expect(
        await rendered(() => {
          press('q');
        }),
      ).toEqual([]);
      expect(hint('task-show-answer')?.hidden).toBe(false);
      expect(hint('task-show-answer')?.textContent).toBe(
        `${t('key.enter')} ${t('session.showAnswer')}`,
      );
      expect(container.querySelector<HTMLElement>('.nk-task__ask')?.hidden).toBe(true);
      expect(
        await rendered(() => {
          press('Enter');
        }),
      ).toEqual([]);
      expect(env.session.notice.value).toMatchObject({
        kind: 'revealed',
        answer: canonicalFor(task.key),
      });
      // A reveal takes the rejected keys away; the key line says what to type (decision 206).
      expect(missed()).toBe('');
      expect(hint('task-show-answer')?.hidden).toBe(true);
      expect(hint('task-type')?.hidden).toBe(false);
    });

    it('leaves Enter alone with a modifier, a composition, a repeat, a control or a dialog; Space never shows', async () => {
      const env = await setup(11);
      await mount(env.session);
      await toTask(env, 'recall');
      press('q');
      for (const init of [
        { key: 'Enter', ctrlKey: true },
        { key: 'Enter', altKey: true },
        { key: 'Enter', isComposing: true },
        { key: 'Enter', repeat: true },
        { key: ' ' },
      ]) {
        keydown(input, init);
      }
      const button = document.createElement('button');
      container.append(button);
      keydown(button, { key: 'Enter' });
      const dialog = document.createElement('dialog');
      dialog.setAttribute('open', '');
      document.body.append(dialog);
      keydown(input, { key: 'Enter' });
      dialog.remove();
      expect(env.session.notice.value.kind).toBe('none');
      expect(missed()).toBe('q');
      press('Enter');
      expect(env.session.notice.value.kind).toBe('revealed');
    });

    it('does nothing on Enter in an introduction, which has no answer to show', async () => {
      const env = await setup(11);
      await mount(env.session);
      expect(env.session.task.value?.kind).toBe('introduction');
      press('q');
      press('Enter');
      expect(env.session.phase.value).toBe('task');
      expect(env.session.notice.value.kind).toBe('none');
      expect(hint('task-show-answer')).toBeNull();
    });

    it('takes one rejected key a press with Backspace, rendering nothing', async () => {
      const env = await setup(11);
      await mount(env.session);
      await toTask(env, 'recall');
      typeRomaji('qwe');
      expect(missed()).toBe('qwe');
      for (const expected of ['qw', 'q', ''])
        expect(
          await rendered(() => {
            press('Backspace');
            expect(missed()).toBe(expected);
          }),
        ).toEqual([]);
      expect(hint('task-show-answer')?.hidden).toBe(true);
    });
  });

  describe('the romaji of a choice (P16 plan, D10)', () => {
    const subs = (): (string | undefined)[] =>
      cards().map((card) => card.querySelector('.nk-opt__sub')?.textContent);

    it('gives the romaji of the option picked and of the right one after a wrong choice', async () => {
      const env = await setup(5);
      await mount(env.session);
      await toTask(env, 'recognition');
      const task = env.session.task.value;
      if (task?.kind !== 'recognition') throw new Error('not recognition');
      expect(subs()).toEqual(task.options.map(() => '\u00a0'));
      const wrong = task.options.findIndex((key) => key !== task.key);
      press(String(wrong + 1), `Digit${String(wrong + 1)}`);
      await settle(env);
      expect(subs()).toEqual(
        task.options.map((option, i) =>
          i === wrong || option === task.key ? canonicalFor(option) : '\u00a0',
        ),
      );
    });

    it('keeps the line empty after a right choice', async () => {
      const env = await setup(5);
      await mount(env.session);
      await toTask(env, 'recognition');
      const task = env.session.task.value;
      if (task?.kind !== 'recognition') throw new Error('not recognition');
      const right = task.options.indexOf(task.key) + 1;
      press(String(right), `Digit${String(right)}`);
      // The record runs, the pause does not.
      await act(async () => {
        env.timers.flush();
        await tick();
      });
      expect(env.session.choice.value?.correct).toBe(true);
      expect(subs()).toEqual(task.options.map(() => '\u00a0'));
    });
  });

  describe('a click on a held answer (P16 plan, D11)', () => {
    async function heldChoice() {
      const env = await setup(5);
      await mount(env.session);
      await toTask(env, 'recognition');
      const task = env.session.task.value;
      if (task?.kind !== 'recognition') throw new Error('not recognition');
      const wrong = task.options.findIndex((key) => key !== task.key) + 1;
      press(String(wrong), `Digit${String(wrong)}`);
      await settle(env);
      expect(env.session.phase.value).toBe('waiting');
      return { env, task };
    }
    const click = (target: Element | null | undefined): void => {
      target?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    };

    it('neither goes on nor moves the focus on a click inside the feedback', async () => {
      const { env, task } = await heldChoice();
      input.blur();
      click(container.querySelector('.nk-task__feedback p'));
      await act(tick);
      expect(env.session.task.value).toBe(task);
      expect(document.activeElement).not.toBe(input);
      // Enter gives the field its focus back, then goes on.
      keydownOnBody('Enter');
      await act(tick);
      expect(document.activeElement).toBe(input);
      expect(env.session.task.value).not.toBe(task);
    });

    it('does not go on with a click that ends a selection of text, and goes on with any other', async () => {
      const { env, task } = await heldChoice();
      const prompt = container.querySelector('[data-testid="task-prompt"]');
      if (prompt === null) throw new Error('no prompt');
      document.getSelection()?.selectAllChildren(prompt);
      expect(document.getSelection()?.isCollapsed).toBe(false);
      click(container.querySelector('.nk-task__stage'));
      await act(tick);
      expect(env.session.task.value).toBe(task);
      document.getSelection()?.removeAllRanges();
      click(container.querySelector('.nk-task__stage'));
      await act(tick);
      expect(env.session.task.value).not.toBe(task);
    });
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
        `${t('session.round')} · 1 ${t('session.of')} 1`,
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

  describe('a word (decisions 163–167)', () => {
    const KANA = ['ぬ', 'い', 'ぐ', 'る', 'み'];

    /** A session at its first word or rule introduction, after 5 reviews. */
    async function atWord(
      texts: readonly string[],
      kana: readonly string[],
      rest: readonly string[] = [],
      seedRules: (store: LearnStore) => void = () => undefined,
    ) {
      const env = await setup(
        7,
        undefined,
        (store, clock) => {
          seedRules(store);
          dueLong(...kana)(store, clock);
        },
        wordsOf(texts, rest),
      );
      await mount(env.session);
      for (let n = 1; n <= 5; n++) {
        const task = env.session.task.value;
        if (task?.kind !== 'recall') throw new Error('not recall');
        typeRomaji(canonicalFor(task.key));
        await settle(env);
      }
      return env;
    }

    const caption = (): string => container.querySelector('.nk-task__caption')?.textContent ?? '';
    const reading = (): string =>
      container.querySelector('.nk-word__reading')?.textContent.trim() ?? '';
    const meaning = (): string | null =>
      container.querySelector('.nk-word__meaning')?.textContent ?? null;
    const reportButton = (): HTMLButtonElement | null =>
      container.querySelector<HTMLButtonElement>('.nk-task__report');
    const enter = async (): Promise<void> => {
      press('Enter');
      await act(tick);
    };

    it('renders nothing for its keys, Esc among them, and once for its answer', async () => {
      const env = await atWord(['ぬいぐるみ'], KANA);
      expect(env.session.task.value).toMatchObject({ kind: 'word', text: 'ぬいぐるみ' });
      for (const each of [
        'n',
        'q',
        'Backspace',
        'u',
        'i',
        'Escape',
        'g',
        'Backspace',
        ...Array.from('gurumi'),
      ])
        expect(
          await rendered(() => {
            press(each);
          }),
        ).toEqual([]);
      const answer = await rendered(() => {
        env.timers.drain();
      });
      expect(renders(answer, 'SessionScreen')).toBe(1);
      expect(renders(answer, 'KanaTask')).toBe(1);
    });

    it('moves the caret by token and shows the romaji of the current kana on Esc', async () => {
      await atWord(['ぬいぐるみ'], KANA);
      const typed = (): string =>
        Array.from(container.querySelectorAll('.nk-word__t.is-typed'))
          .map((token) => token.textContent.replace(/[^ぁ-ん]/g, ''))
          .join('');
      typeRomaji('nuig');
      expect(typed()).toBe('ぬい');
      expect(container.querySelector('.nk-word__buf')?.textContent).toBe('g');
      press('Escape');
      await act(tick);
      expect(container.querySelector('.nk-task__notice')?.textContent).toContain('gu');
      press('u');
      await act(tick);
      expect(container.querySelector('.nk-task__notice')?.textContent).not.toContain('gu');
    });

    it('has its reading, its meaning and the report action only once answered', async () => {
      const env = await atWord(['ぬいぐるみ'], KANA);
      expect(caption()).toBe(t('session.caption.word'));
      typeRomaji('nuigurum');
      expect(container.textContent).not.toContain('meaning of');
      expect(reading()).toBe('');
      expect(reportButton()).toBeNull();
      press('i');
      await settle(env);
      expect(reading()).toBe('nuigurumi');
      expect(meaning()).toBe('meaning of ぬいぐるみ');
      expect(container.querySelector('.nk-word__meaning')?.getAttribute('lang')).toBe('en');
      expect(reportButton()?.textContent).toBe(t('session.report.open'));
      const task = container.querySelector('.nk-task');
      expect(task?.className).toContain('is-held');
      expect(task?.className).not.toContain('is-wrong');
      expect(container.querySelector('.nk-task__foot kbd')?.textContent).toBe(t('key.enter'));
      // A screen reader hears the reading and the meaning.
      expect(container.querySelector('[aria-live="polite"].sr-only')?.textContent).toBe(
        'nuigurumi · meaning of ぬいぐるみ',
      );
      await enter();
      expect(env.session.task.value?.n).toBe(7);
    });

    it('says under its meaning how a particle inside it is read (decision 252)', async () => {
      const env = await atWord(['こんにちは'], ['こ', 'ん', 'に', 'ち', 'は']);
      typeRomaji('konnichiha');
      await settle(env);
      expect(reading()).toBe('konnichiwa');
      const line = container.querySelector('.nk-word__meaning + .nk-word__line');
      expect(line?.textContent).toBe('は is a particle here: read wa');
      expect(line?.querySelector('[lang="ja"]')?.textContent).toBe('は');
      expect(container.querySelector('[aria-live="polite"].sr-only')?.textContent).toBe(
        'konnichiwa · meaning of こんにちは · は is a particle here: read wa',
      );
    });

    it('compares its first wrong kana, then marks each wrong kana and promises them', async () => {
      // happy-dom leaves the rejection of a cancelled animation unhandled: several keys are rejected.
      const flashes = vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([]);
      const env = await atWord(['ぬいぐるみ'], KANA);
      const card = container.querySelector('.nk-task__card');
      typeRomaji('nuaiguremirumi');
      await settle(env);
      expect(caption()).toBe(`${t('session.caption.word')} · ぬいぐるみ`);
      expect(container.querySelector('.nk-task__yours')?.textContent).toBe(
        `${t('session.youTyped')}あa`,
      );
      expect(container.querySelector('.nk-task__right [data-task-kana]')?.textContent).toBe('い');
      expect(container.querySelector('.nk-task__promise')?.textContent).toBe(
        t('session.promise.one', { kana: 'い' }),
      );
      expect(meaning()).toBeNull();
      expect(reportButton()).toBeNull();

      await enter();
      const marked = Array.from(container.querySelectorAll('.nk-word__t.is-wrong'));
      expect(marked.map((token) => token.textContent)).toEqual(['い', 'る']);
      expect(meaning()).toBe('meaning of ぬいぐるみ');
      expect(container.querySelector('.nk-task__promise')?.textContent).toBe(
        t('session.promise.other', { kana: 'い, る' }),
      );
      expect(container.querySelector('.nk-task')?.className).toContain('is-wrong');
      expect(reportButton()).not.toBeNull();
      // The screens of one task share its card: only a new task slides in.
      expect(container.querySelector('.nk-task__card')).toBe(card);
      await enter();
      expect(env.session.task.value?.n).toBe(7);
      flashes.mockRestore();
    });

    it('shows the rule of a rule error with the mark in the word, and no promise', async () => {
      const env = await atWord(['もっと'], ['も', 'と', 'い', 'か', 'き'], [], (store) => {
        store.introduce('rule:sokuon');
      });
      typeRomaji('mototo');
      await settle(env);
      expect(caption()).toBe(`${t('session.caption.word')} · ${t('session.caption.rule')}`);
      expect(container.querySelector('.nk-word__rule')?.textContent).toBe('っ');
      expect(container.querySelector('.nk-task__fb-line')?.textContent).toBe(
        t('session.rule.sokuon.error', { mark: 'っ', word: 'もっと', romaji: 'motto' }),
      );
      expect(container.querySelector('.nk-task__promise')).toBeNull();
      expect(meaning()).toBeNull();
      await enter();
      expect(meaning()).toBe('meaning of もっと');
      expect(container.querySelector('.nk-word__rule')?.textContent).toBe('っ');
      expect(container.querySelector('.nk-task__promise')).toBeNull();
      expect(container.querySelector('.nk-task__feedback')).toBeNull();
    });

    it('introduces a rule on its example: the mark and its letters, the line, the shown romaji', async () => {
      const env = await atWord(['いか'], ['も', 'と', 'い', 'か', 'き'], ['もっと']);
      expect(env.session.task.value?.kind).toBe('rule');
      expect(container.querySelector('.nk-task')?.getAttribute('data-kind')).toBe('introduction');
      expect(caption()).toBe(t('session.caption.rule'));
      expect(container.querySelector('.nk-word__mark')?.textContent).toBe('っ');
      expect(
        Array.from(container.querySelectorAll('.nk-word__ghost-mark'))
          .map((letter) => letter.textContent)
          .join(''),
      ).toBe('tt');
      expect(container.querySelector('.nk-word__note')?.textContent).toBe(
        t('session.rule.sokuon', { mark: 'っ' }),
      );
      for (const each of 'motto')
        expect(
          await rendered(() => {
            press(each);
          }),
        ).toEqual([]);
      await settle(env);
      expect(env.session.task.value?.n).toBe(7);
    });

    it('opens the closing word with a screen of the kana of the session', async () => {
      const env = await setup(7, 2, dueLong('い'), wordsOf(['いい']));
      await mount(env.session);
      typeRomaji('i');
      await settle(env);
      expect(container.querySelector('.nk-task')?.getAttribute('data-kind')).toBe('break');
      expect(container.querySelector('.nk-break__t')?.textContent).toBe(t('session.closing.title'));
      expect(container.querySelector('.nk-break__k')?.textContent).toBe('い');
      expect(container.querySelector('.nk-break__d')?.textContent).toBe(t('session.closing.line'));
      expect(container.querySelector('[data-testid="task-session"]')?.textContent).toBe(
        `${t('session.learning')} · 2 ${t('session.of')} 2`,
      );
      await enter();
      expect(caption()).toBe(t('session.caption.closing'));
      typeRomaji('ii');
      await settle(env);
      expect(meaning()).toBe('meaning of いい');
      await enter();
      expect(env.session.phase.value).toBe('summary');
    });

    it('opens the report dialog after the answer; the session waits and gets the focus back', async () => {
      // Turnstile's script is outside the test; the dialog's own tests load a fake one.
      const script = vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
      const env = await atWord(['ぬいぐるみ'], KANA);
      typeRomaji('nuigurumi');
      await settle(env);
      const open = (): boolean => container.querySelector('dialog')?.open === true;
      await act(() => {
        reportButton()?.click();
      });
      await vi.waitFor(() => {
        expect(open()).toBe(true);
      });
      expect(container.querySelector('dialog')?.textContent).toContain('meaning of ぬいぐるみ');
      expect(env.session.task.value?.n).toBe(6);
      // Enter on the page under the dialog is not the session's.
      await enter();
      expect(env.session.task.value?.n).toBe(6);

      input.blur();
      const cancel = Array.from(container.querySelectorAll('dialog button')).find(
        (button) => button.textContent === t('session.report.cancel'),
      );
      await act(async () => {
        cancel?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await tick();
      });
      expect(open()).toBe(false);
      expect(document.activeElement).toBe(input);
      await enter();
      expect(env.session.task.value?.n).toBe(7);
      script.mockRestore();
    });

    it('keeps the report and its text when the pointer of the device changes', async () => {
      const script = vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
      let touch = true;
      const listeners = new Set<() => void>();
      vi.stubGlobal('matchMedia', (query: string) => ({
        get matches() {
          return touch && query.includes('pointer: coarse');
        },
        media: query,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      }));
      // A mouse joins a tablet, or goes.
      const turn = (): Promise<void> =>
        act(() => {
          touch = !touch;
          for (const listener of listeners) listener();
        });
      const env = await atWord(['ぬいぐるみ'], KANA);
      typeRomaji('nuigurumi');
      await settle(env);
      await act(() => {
        reportButton()?.click();
      });
      // While the dialog loads.
      await turn();
      await vi.waitFor(() => {
        expect(container.querySelector('dialog')?.open).toBe(true);
      });
      const comment = container.querySelector('textarea');
      if (comment === null) throw new Error('no comment');
      await act(() => {
        comment.value = 'the reading is of another word';
        comment.dispatchEvent(new Event('input', { bubbles: true }));
      });
      // While it is open.
      await turn();
      expect(container.querySelector('.nk-task')?.className).toContain('is-coarse');
      expect(container.querySelector('dialog')?.open).toBe(true);
      expect(container.querySelector('textarea')?.value).toBe('the reading is of another word');
      vi.unstubAllGlobals();
      script.mockRestore();
    });

    it('has the report action disabled offline', async () => {
      const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      const env = await atWord(['ぬいぐるみ'], KANA);
      typeRomaji('nuigurumi');
      await settle(env);
      expect(reportButton()?.disabled).toBe(true);
      online.mockRestore();
    });
  });

  describe('a reading session (P12 plan, D10; decision 201)', () => {
    const KANA = Array.from('ぬいぐるみめ');
    const TEXTS = KANA.flatMap((a) => KANA.flatMap((b) => (a === b ? [] : [a + b])));

    it('says where it is, renders nothing for a key and once for an answer', async () => {
      const given = wordsOf(TEXTS);
      const env = await setup(7, undefined, dueLong(...KANA), given);
      const { session } = env;
      const onEnd = vi.fn();
      await mount(session, onEnd, () => {
        // `wordsOf` repeats its words to open those of a session; a reading session takes each once.
        session.startReading(given.words.slice(0, TEXTS.length));
      });
      const line = (): string | undefined =>
        container.querySelector('[data-testid="task-session"]')?.textContent;
      expect(line()).toBe('reading · 1 of 20');
      expect(container.querySelectorAll('.nk-task__tick')).toHaveLength(20);

      const task = session.task.value;
      if (task?.kind !== 'word') throw new Error('no word');
      for (const each of ['q', 'Escape', ...Array.from(task.reading)]) {
        expect(
          await rendered(() => {
            press(each);
          }),
        ).toEqual([]);
      }
      const answer = await rendered(() => {
        env.timers.drain();
      });
      expect(renders(answer, 'SessionScreen')).toBe(1);
      // The promise names the reading, not the session (decision 223).
      expect(container.querySelector('.nk-task__promise')?.textContent).toContain(
        'back at the end of the reading',
      );

      for (let guard = 0; session.task.value?.kind !== 'break'; guard++) {
        if (guard > 100) throw new Error('no round');
        const now = session.task.value;
        if (session.phase.value === 'task' && now?.kind === 'word') typeRomaji(now.reading);
        else press('Enter');
        await settle(env);
      }
      expect(container.querySelector('.nk-break__d')?.textContent).toBe(
        'each comes back once, then the end',
      );
      expect(onEnd).not.toHaveBeenCalled();
      press('Enter');
      await act(tick);
      for (let guard = 0; session.phase.value !== 'read'; guard++) {
        if (guard > 20) throw new Error('no end');
        await answerRecall(env);
      }
      expect(onEnd).toHaveBeenCalledTimes(1);
    });
  });

  describe('choices of the plan (decisions 168, 171, 172)', () => {
    it('draws a contrast with larger kana in as many columns as it has options', async () => {
      const env = await setup(1, undefined, confused('ぬ', 'め', 'あ', 'い', 'う'));
      await mount(env.session);
      await toTask(env, 'contrast');
      const task = env.session.task.value;
      if (task?.kind !== 'contrast') throw new Error('not a contrast');
      expect(container.querySelector('[data-kind="recognition"]')).not.toBeNull();
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.contrast'),
      );
      expect(container.querySelector('[data-testid="task-prompt"]')?.textContent).toBe(task.romaji);
      const group = container.querySelector('.nk-task__options');
      expect(group?.classList.contains('is-large')).toBe(true);
      expect(group?.classList.contains(`nk-task__options--${String(task.options.length)}`)).toBe(
        task.options.length < 4,
      );
      // The line under each kana is kept from the start (decision 211).
      expect(group?.classList.contains('nk-task__options--romaji')).toBe(true);
      expect(cards().map((card) => card.textContent)).toEqual(
        task.options.map(
          (option, i) => `${String(i + 1)}${option.slice(option.indexOf(':') + 1)}\u00a0`,
        ),
      );
    });

    it('answers a contrast with its number: one render, and a wrong one waits with its pair', async () => {
      const env = await setup(1, undefined, confused('ぬ', 'め', 'あ', 'い', 'う'));
      await mount(env.session);
      await toTask(env, 'contrast');
      const task = env.session.task.value;
      if (task?.kind !== 'contrast') throw new Error('not a contrast');
      const wrong = task.options.findIndex((option) => option !== task.key) + 1;
      const names = await rendered(() => {
        press(String(wrong), `Digit${String(wrong)}`);
        env.timers.drain();
      });
      expect(renders(names, 'SessionScreen')).toBe(1);
      expect(env.session.phase.value).toBe('waiting');
      expect(cards().filter((card) => card.classList.contains('is-wrong'))).toHaveLength(1);
      expect(cards().filter((card) => card.classList.contains('is-reveal'))).toHaveLength(1);
    });

    it('draws hiragana or katakana? as a kana and two cards of words, keys 1 and 2', async () => {
      const env = await setup(2, undefined, confused('ぬ', 'め', 'あ', 'い', 'う', 'ア', 'イ'));
      await mount(env.session);
      await toTask(env, 'script');
      const task = env.session.task.value;
      if (task?.kind !== 'script') throw new Error('not script');
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.script'),
      );
      expect(container.querySelector('.nk-task__prompt-kana')?.textContent).toBe(task.kana);
      expect(cards().map((card) => card.textContent)).toEqual([
        `1${t('session.script.hiragana')}`,
        `2${t('session.script.katakana')}`,
      ]);
      expect(container.querySelector('.nk-task__options--2')).not.toBeNull();
      const wrong = task.key.startsWith('hiragana:') ? '2' : '1';
      press(wrong, `Digit${wrong}`);
      await settle(env);
      expect(env.session.phase.value).toBe('waiting');
      const line = container.querySelector('[role="status"] .nk-task__fb-line')?.textContent;
      expect(line).toContain(task.kana);
      // No promise: nothing of it comes back in the round.
      expect(container.querySelector('.nk-task__promise')).toBeNull();
    });

    /**
     * The screen of a find-the-error task, which the plan gives on its own conditions: the real
     * session with the task's signals set, as its core sets them.
     */
    async function mismatch(): Promise<{
      view: TaskView;
      choice: ReturnType<typeof signal<Choice | null>>;
      feedback: ReturnType<typeof signal<Feedback | null>>;
      choose: ReturnType<typeof vi.fn>;
      session: LearnSession;
    }> {
      const view: TaskView = {
        kind: 'mismatch',
        n: 4,
        round: null,
        key: kanaKey('し'),
        text: 'しんぶん',
        keys: ['しんぶん'.slice(0, 1), 'ん', 'ぶ', 'ん'].map((kana) => kanaKey(kana)),
        romaji: ['chi', 'n', 'bu', 'n'],
        index: 0,
      };
      const choice = signal<Choice | null>(null);
      const feedback = signal<Feedback | null>(null);
      const choose = vi.fn();
      const { session: base } = await setup(1);
      const session: LearnSession = {
        ...base,
        task: signal(view),
        choice,
        feedback,
        phase: signal('task'),
        choose,
        start: () => undefined,
      };
      return { view, choice, feedback, choose, session };
    }

    it('draws find the error as a card per kana with the romaji it wears, keys 1 to 9', async () => {
      const env = await mismatch();
      await mount(env.session);
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.mismatch'),
      );
      // No prompt: the cards are the task.
      expect(container.querySelector('[data-testid="task-prompt"]')?.textContent).toBe('');
      expect(container.querySelector('.nk-task__options--find')).not.toBeNull();
      expect(cards().map((card) => card.textContent)).toEqual(['1しchi', '2んn', '3ぶbu', '4んn']);
      press('3', 'Digit3');
      expect(env.choose).toHaveBeenCalledWith(2);
      press('7', 'Numpad7');
      expect(env.choose).toHaveBeenLastCalledWith(6);
      cards()[0]?.click();
      expect(env.choose).toHaveBeenLastCalledWith(0);
    });

    it('strikes the wrong romaji of the odd card after a wrong pick, with the line and the promise', async () => {
      const env = await mismatch();
      await mount(env.session);
      await act(() => {
        env.choice.value = { index: 2, right: 0, correct: false };
        env.feedback.value = {
          compare: null,
          pair: null,
          difference: null,
          mnemonic: null,
          line: { kind: 'mismatch', kana: 'し', wrong: 'chi', right: 'shi' },
          promise: ['し'],
        };
      });
      const [odd, , picked] = cards();
      expect(odd?.classList.contains('is-reveal')).toBe(true);
      expect(picked?.classList.contains('is-wrong')).toBe(true);
      expect(odd?.querySelector('.nk-opt__was')?.textContent).toBe('chi');
      expect(odd?.querySelector('.nk-opt__sub')?.textContent).toBe('chi shi');
      expect(cards()[3]?.querySelector('.nk-opt__was')).toBeNull();
      expect(container.querySelector('.nk-task__fb-line')?.textContent).toBe(
        t('session.mismatch.line', { kana: 'し', wrong: 'chi', right: 'shi' }),
      );
      expect(container.querySelector('.nk-task__promise')?.textContent).toContain('し');
      expect(cards().every((card) => card.disabled)).toBe(true);
    });
  });

  describe('build and transfer (decisions 169, 170)', () => {
    /**
     * Kana learned and reviewed over three months, so that none is due and the session goes on to
     * the new kana at once.
     */
    const grown =
      (...kana: string[]) =>
      (store: LearnStore, clock: Clock0): void => {
        for (const each of kana) learnKana(store, clock, each);
        for (const days of [2, 6, 16, 40, 90]) {
          clock.time += days * 86_400_000;
          for (const each of kana) {
            store.recordAnswer({
              task: 'recall',
              key: kanaKey(each),
              ok: true,
              keystrokes: [{ t: 700, accepted: true }],
              hint: false,
              wrong: null,
              alt: null,
              misses: 0,
            });
            clock.time += 5000;
          }
        }
        clock.time += 3 * 86_400_000;
      };
    const TEN = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ'];
    /**
     * TEN grown, and the katakana vowels learned: カ is the next katakana. Since ADR 131 a session
     * of quick answers learns no kana, so the vowels could not make room for it within the session.
     */
    const grownWithVowels = (store: LearnStore, clock: Clock0): void => {
      grown(...TEN)(store, clock);
      for (const vowel of ['ア', 'イ', 'ウ', 'エ', 'オ'])
        learnKey(store, clock, `katakana:${vowel}`);
    };
    const BASIC = Array.from(
      'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
    );
    const origins = { 加: { s: ['M10,10 L90,10', 'M10,50 L90,50'], kept: [1] } };

    /** Answers the tasks right, until the introduction of `kana` is on screen. */
    async function toIntroduction(
      env: Awaited<ReturnType<typeof setup>>,
      kana: string,
    ): Promise<Extract<TaskView, { kind: 'introduction' }>> {
      for (let i = 0; i < 60; i++) {
        const task = env.session.task.value;
        if (task === null || task.kind === 'break') throw new Error('no task');
        if (task.kind === 'introduction' && task.kana === kana) return task;
        if (task.kind === 'introduction') typeRomaji(task.romaji);
        else if (task.kind === 'recognition' || task.kind === 'transfer') {
          const at = String(task.options.indexOf(task.key) + 1);
          press(at, `Digit${at}`);
        } else if (task.kind === 'script') {
          press(task.key.startsWith('hiragana:') ? '1' : '2', 'Digit1');
        } else if (
          task.kind === 'word' ||
          task.kind === 'rule' ||
          task.kind === 'run' ||
          task.kind === 'place' ||
          task.kind === 'meaning' ||
          task.kind === 'sentence' ||
          task.kind === 'mismatch'
        ) {
          throw new Error(`a ${task.kind}`);
        } else if (task.kind === 'contrast') throw new Error('a contrast');
        else typeRomaji(canonicalFor(task.key));
        await settle(env);
      }
      throw new Error(`no introduction of ${kana}`);
    }

    it('draws a transfer introduction: the origin kanji with its kept strokes, the pair, the hint', async () => {
      const env = await setup(3, undefined, grownWithVowels, noWords, {
        track: 'katakana',
        origins,
        originOf,
      });
      await mount(env.session);
      await toIntroduction(env, 'カ');
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.transferIntro'),
      );
      const strokes = container.querySelector('.nk-parts__node .nk-strokes.is-origin');
      expect(strokes?.getAttribute('aria-label')).toBe('加');
      expect(strokes?.querySelectorAll('.is-kept')).toHaveLength(1);
      expect(container.querySelector('.nk-parts__node')?.textContent).toContain(
        t('session.from', { kanji: '加' }),
      );
      expect(
        [...container.querySelectorAll('.nk-parts__k')].map((kana) => kana.textContent),
      ).toEqual(['か', 'カ']);
      // One letter of the hint per key, and no render for a keystroke.
      const names = await rendered(() => {
        press('k');
      });
      expect(names).toEqual([]);
      expect(container.querySelectorAll('.nk-task__letter.is-typed')).toHaveLength(1);
    });

    it('shows the pair alone when the origins did not load, or the kana has none', async () => {
      const env = await setup(3, undefined, grownWithVowels, noWords, { track: 'katakana' });
      await mount(env.session);
      const task = await toIntroduction(env, 'カ');
      if (task.via?.kind !== 'transfer') throw new Error('not a transfer introduction');
      expect(container.querySelector('.nk-strokes')).toBeNull();
      expect(
        [...container.querySelectorAll('.nk-parts__k')].map((kana) => kana.textContent),
      ).toEqual(['か', 'カ']);
    });

    it('draws a transfer as the hiragana and four katakana, and a wrong pick shows its line', async () => {
      const env = await setup(3, undefined, grown(...TEN), noWords, { track: 'katakana' });
      await mount(env.session);
      await toTask(env, 'transfer');
      const task = env.session.task.value;
      if (task?.kind !== 'transfer') throw new Error('not a transfer');
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.transfer'),
      );
      expect(container.querySelector('.nk-task__prompt-kana')?.textContent).toBe(
        task.from.slice(task.from.indexOf(':') + 1),
      );
      expect(cards()).toHaveLength(4);
      const wrong = task.options.findIndex((option) => option !== task.key) + 1;
      const names = await rendered(() => {
        press(String(wrong), `Digit${String(wrong)}`);
        env.timers.drain();
      });
      expect(renders(names, 'SessionScreen')).toBe(1);
      expect(env.session.phase.value).toBe('waiting');
      const line = container.querySelector('[role="status"] .nk-task__fb-line');
      expect(line?.textContent).toContain('→');
      expect(line?.textContent).toContain(task.key.slice(task.key.indexOf(':') + 1));
      expect(line?.querySelector('.nk-fb-yours')).not.toBeNull();
    });

    it('shows the answer of a build on Enter after a rejected key, with no render (D7)', async () => {
      const env = await setup(5, undefined, grown(...BASIC));
      await mount(env.session);
      await toTask(env, 'build');
      const task = env.session.task.value;
      if (task?.kind !== 'build') throw new Error('not a build');
      const keys = await rendered(() => {
        press('q');
        press('Enter');
      });
      expect(keys).toEqual([]);
      expect(env.session.notice.value).toEqual({
        kind: 'revealed',
        answer: canonicalFor(task.key),
        token: 0,
      });
      expect(container.querySelector('[data-task-missed]')?.textContent).toBe('');
    });

    it('draws a build, types it with no render and shows its result once', async () => {
      const env = await setup(5, undefined, grown(...BASIC));
      await mount(env.session);
      await toTask(env, 'build');
      const task = env.session.task.value;
      if (task?.kind !== 'build') throw new Error('not a build');
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.build'),
      );
      expect(
        [...container.querySelectorAll('.nk-parts__k')].map((kana) => kana.textContent),
      ).toEqual(task.parts);
      expect(container.querySelector('.nk-parts .nk-caret')).not.toBeNull();
      const romaji = canonicalFor(task.key);
      for (const char of romaji.slice(0, -1)) {
        expect(
          await rendered(() => {
            press(char);
          }),
        ).toEqual([]);
      }
      expect(container.querySelector('.nk-word__buf')?.textContent).toBe(romaji.slice(0, -1));
      const names = await rendered(() => {
        press(romaji.slice(-1));
        // The record, not the pause after it.
        env.timers.flush();
      });
      expect(renders(names, 'SessionScreen')).toBe(1);
      expect(
        [...container.querySelectorAll('.nk-parts__k')].map((kana) => kana.textContent),
      ).toEqual([...task.parts, task.kana]);
      expect(container.querySelector('.nk-word__reading')?.textContent).toBe(romaji);
      expect(env.session.phase.value).toBe('answered');
    });
  });

  describe('the fluency run (decision 173)', () => {
    const KANA = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ'];

    /** A session of 10 accurate kana, at its run. */
    async function atRun() {
      const env = await setup(7, undefined, (store, clock) => {
        for (const each of KANA) learnKana(store, clock, each);
      });
      await mount(env.session);
      for (let guard = 0; guard < 40 && env.session.task.value?.kind !== 'run'; guard++) {
        const task = env.session.task.value;
        if (
          task === null ||
          task.kind === 'break' ||
          task.kind === 'word' ||
          task.kind === 'meaning' ||
          task.kind === 'place'
        ) {
          throw new Error('task');
        }
        if (task.kind === 'recognition' || task.kind === 'contrast' || task.kind === 'transfer') {
          press(String(task.options.indexOf(task.key) + 1), 'Digit1');
        } else if (task.kind === 'script') {
          press(task.key.startsWith('hiragana:') ? '1' : '2', 'Digit1');
        } else if (task.kind === 'mismatch') {
          press(String(task.index + 1), 'Digit1');
        } else if (task.kind === 'rule' || task.kind === 'sentence') {
          throw new Error('unexpected');
        } else {
          typeRomaji(canonicalFor(task.key));
        }
        await settle(env);
      }
      const run = env.session.task.value;
      if (run?.kind !== 'run') throw new Error('no run');
      return { ...env, run };
    }

    it("is one line of the plan's kana, renders nothing for a key and once for its end", async () => {
      const env = await atRun();
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.run'),
      );
      expect(container.querySelector('.nk-word__kana.is-run')).not.toBeNull();
      expect(
        [...container.querySelectorAll('.nk-word__t')].map((token) => token.textContent.trim()),
      ).toEqual(env.run.tokens);
      const letters = env.run.keys.map(canonicalFor).join('');
      for (const char of letters.slice(0, -1)) {
        expect(
          await rendered(() => {
            press(char);
          }),
        ).toEqual([]);
      }
      await rendered(() => {
        press(letters.slice(-1));
      });
      const answer = await rendered(() => {
        env.timers.drain();
      });
      expect(renders(answer, 'SessionScreen')).toBe(1);
      expect(renders(answer, 'KanaTask')).toBe(1);
    });

    it('ends with done and Enter, and shows no timer, count or score', async () => {
      const env = await atRun();
      typeRomaji(env.run.keys.map(canonicalFor).join(''));
      await settle(env);
      expect(container.querySelector('.nk-task')?.className).toContain('is-held');
      // Every kana was right: nothing is red.
      expect(container.querySelector('.nk-task')?.className).not.toContain('is-wrong');
      // The reference's pair line, in `ui-body` at every width (decision 173).
      const done = container.querySelector('[role="status"] .nk-task__fb-pair');
      expect(done?.textContent).toBe(t('session.run.done'));
      expect(done?.className).toBe('nk-task__fb-pair text-ui-body');
      expect(container.querySelector('.nk-task__fb-line')).toBeNull();
      expect(container.querySelector('.nk-task__promise')).toBeNull();
      expect(container.querySelector('.nk-task__foot kbd')?.textContent).toBe(t('key.enter'));
      // Nothing but the kana and the session's own line carries a digit.
      expect(container.querySelector('.nk-word')?.textContent).not.toMatch(/\d/);
      const n = env.run.n;
      press('x');
      await act(tick);
      expect(env.session.task.value?.n).toBe(n);
      press('Enter');
      await act(tick);
      expect(env.session.task.value?.n).toBe(n + 1);
    });

    it('marks a wrong kana, names it in the promise and brings it back', async () => {
      const flashes = vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([]);
      const env = await atRun();
      typeRomaji('zz');
      typeRomaji(env.run.keys.map(canonicalFor).join(''));
      await settle(env);
      flashes.mockRestore();
      expect(container.querySelector('.nk-task')?.className).toContain('is-wrong');
      const first = env.run.tokens[0] ?? '';
      expect(
        [...container.querySelectorAll('.nk-word__t.is-wrong')].map((token) => token.textContent),
      ).toEqual([first]);
      expect(container.querySelector('.nk-task__promise')?.textContent).toBe(
        t('session.promise.one', { kana: first }),
      );
      // The pair of the first wrong kana is the small pair line (decision 173).
      const pair = container.querySelector('[role="status"] .nk-task__fb-pair');
      expect(pair?.textContent).toContain(first);
      expect(pair?.className).toBe('nk-task__fb-pair text-ui-label');
      for (const line of container.querySelectorAll('[role="status"] .nk-task__fb-line')) {
        expect(line.className).toBe('nk-task__fb-line text-ui-label');
      }
      expect(env.session.misses.value).toContain(env.run.n - 1);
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

  describe('the placement test (P11 plan, D6; decisions 181–183)', () => {
    async function mountTest(env: Awaited<ReturnType<typeof setup>>): Promise<void> {
      const ref = createRef<HTMLInputElement>();
      await act(() => {
        render(
          <>
            <input ref={ref} />
            <SessionScreen
              session={env.session}
              inputRef={ref}
              onLeave={() => undefined}
              onEnd={() => undefined}
            />
          </>,
          container,
        );
      });
      env.session.startTest('hiragana');
      await act(tick);
      if (ref.current === null) throw new Error('no input');
      input = ref.current;
    }

    const lineText = (): string =>
      container.querySelector('[data-testid="task-session"]')?.textContent ?? '';

    it('opens with its screen: the track, how it goes, not to guess, and start', async () => {
      const env = await setup(11);
      await mountTest(env);
      expect(container.querySelector('h2')?.textContent).toBe(
        t('test.open.title', { track: t('learn.track.hiragana') }),
      );
      expect(
        [...container.querySelectorAll('.nk-break__d')].map((line) => line.textContent),
      ).toEqual([t('test.open.order'), t('test.open.skip'), t('test.open.stop')]);
      expect(lineText()).toBe(`${t('test.name')} · ${t('learn.track.hiragana')}`);
      expect(container.querySelector('.nk-task__leave')?.textContent).toBe(t('test.leave'));
      expect(container.querySelectorAll('.nk-task__tick')).toHaveLength(env.session.total);
      expect(container.querySelectorAll('.nk-task__tick.is-done')).toHaveLength(0);
      const start = [...container.querySelectorAll('button')].find((button) =>
        button.textContent.includes(t('session.start')),
      );
      expect(start).toBeDefined();
      press('Enter');
      await act(tick);
      expect(env.session.task.value?.kind).toBe('place');
    });

    it('a tap on the opening screen starts the first row and focuses the field, for a phone', async () => {
      const env = await setup(11);
      await mountTest(env);
      input.blur();
      const cat = container.querySelector('.nk-break__t');
      await act(() => {
        cat?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(env.session.task.value?.kind).toBe('place');
      expect(document.activeElement).toBe(input);
    });

    it('shows a row as one line, names neither the row nor its consonant, and skips with Esc', async () => {
      const env = await setup(11);
      await mountTest(env);
      press('Enter');
      await act(tick);
      const task = env.session.task.value;
      if (task?.kind !== 'place') throw new Error('no row');
      expect(lineText()).toBe(
        `${t('test.name')} · ${t('learn.track.hiragana')} · ${t('test.row')} 1 ${t('session.of')} ${String(env.session.total)}`,
      );
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(t('test.caption'));
      expect(container.querySelector('.nk-word__kana.is-place')).not.toBeNull();
      expect(
        [...container.querySelectorAll('.nk-word__t')].map((token) => token.textContent.trim()),
      ).toEqual(task.tokens);
      expect(container.querySelector('.nk-task__hint')?.textContent).toContain(t('session.show'));
      expect(container.querySelector('.nk-task__leave')?.textContent).toBe(t('test.leave'));
    });

    it('renders nothing for the keys of a row, Esc among them, and once for the next row', async () => {
      const env = await setup(11);
      await mountTest(env);
      press('Enter');
      await act(tick);
      const task = env.session.task.value;
      if (task?.kind !== 'place') throw new Error('no row');
      const before = env.writes.length;
      const [first = '', ...rest] = task.keys.map(canonicalFor);
      for (const key of ['Escape', ...Array.from(first + rest.join(''))]) {
        expect(
          await rendered(() => {
            press(key);
          }),
        ).toEqual([]);
      }
      expect(env.session.phase.value).toBe('answered');
      expect(env.writes.length).toBe(before);
      const next = await rendered(() => {
        env.timers.drain();
      });
      expect(renders(next, 'SessionScreen')).toBe(1);
      expect(renders(next, 'KanaTask')).toBe(1);
      expect(env.session.task.value).toMatchObject({ kind: 'place', n: 2 });
      expect(container.querySelector('.nk-task')?.className).not.toContain('is-held');
    });
  });
});
