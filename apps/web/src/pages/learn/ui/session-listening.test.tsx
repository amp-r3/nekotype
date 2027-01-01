// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Fragment, createRef, options as preact, render } from 'preact';
import type { VNode } from 'preact';
import { act } from 'preact/test-utils';
import { canonicalFor, displayRomaji } from '@/entities/learn';
import { loadDictionaryPart, setLocale, t } from '@/shared/i18n';
import { createLearnSession } from '../model/session';
import type { TaskPort, TaskView } from '../model/session';
import {
  Clock0,
  Timers,
  fakeSound,
  key,
  learnKana,
  noWords,
  readyStore,
  seededRng,
} from '../lib/test-util';
import { SessionScreen } from './session-screen';

// A task by ear on the screen (docs/spec/learning-sound.md, "Listening"; P10, acceptance 2 and 5).

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));
await loadDictionaryPart('session');

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const noPort: TaskPort = {
  setBuffer: () => undefined,
  setMissed: () => undefined,
  type: () => undefined,
  setToken: () => undefined,
  reject: () => undefined,
  finish: () => undefined,
  reset: () => undefined,
};
type Listening = Extract<TaskView, { kind: 'listening' }>;

/** What a page could name a kana by: its romaji as a word of its own. */
const names = (html: string, romaji: string): boolean =>
  new RegExp(`(?<![a-z-])${romaji}(?![a-z-])`, 'i').test(html);

describe('a task by ear on the screen', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
  });

  afterEach(async () => {
    render(null, container);
    container.remove();
    await setLocale('en');
  });

  const input = (): HTMLInputElement => container.querySelector('input') ?? never();
  const cards = (): HTMLButtonElement[] =>
    [...container.querySelectorAll('button.nk-opt')].map(asButton);
  const listen = (): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>('[data-testid="task-listen"]');
  const foot = (): string => container.querySelector('.nk-task__foot')?.textContent ?? '';
  const press = (name: string, code = ''): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', {
      key: name,
      code,
      bubbles: true,
      cancelable: true,
    });
    input().dispatchEvent(event);
    return event;
  };
  const digit = (index: number): KeyboardEvent =>
    press(String(index + 1), `Digit${String(index + 1)}`);

  /** A session with a task by ear on the screen, its sound heard. */
  async function open() {
    for (let seed = 1; seed < 60; seed++) {
      const clock = new Clock0();
      const timers = new Timers();
      const store = await readyStore(clock, timers);
      for (const kana of ['あ', 'い', 'う', 'え', 'お']) learnKana(store, clock, kana);
      for (const kana of ['か', 'き', 'さ']) store.introduce(key(kana));
      clock.time += 60_000;
      const sound = fakeSound(true);
      const session = createLearnSession({
        track: 'hiragana',
        ...noWords,
        store,
        clock,
        scheduler: timers,
        rng: seededRng(seed),
        ...sound,
        strictness: () => 'learner',
      });
      session.start();
      // The reviews and the recalls before it, answered without a screen.
      for (let n = 0; n < 12; n++) {
        const before = session.task.value;
        if (before?.kind !== 'recall' && before?.kind !== 'introduction') break;
        session.attach(noPort);
        for (const char of canonicalFor(before.key)) session.handleIntent({ kind: 'char', char });
        timers.drain();
      }
      const task = session.task.value;
      if (task?.kind !== 'listening') continue;
      sound.audio.play.mockClear();
      const ref = createRef<HTMLInputElement>();
      await act(async () => {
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
        await tick();
      });
      timers.flush();
      expect(sound.audio.play.mock.calls.map(([each]) => each)).toEqual([task.key]);
      sound.audio.play.mockClear();
      const heard = () => sound.audio.play.mock.calls.map(([each]) => each);
      return { clock, timers, store, session, task, heard };
    }
    throw new Error('no session asks by ear');
  }
  type Env = Awaited<ReturnType<typeof open>>;

  const settle = async ({ timers }: Env): Promise<void> => {
    await act(async () => {
      timers.flush();
      await tick();
    });
  };

  const rightOf = ({ options, key: asked }: Listening): number => options.indexOf(asked);

  async function answerWrong(env: Env): Promise<number> {
    const wrong = (rightOf(env.task) + 1) % 4;
    digit(wrong);
    await settle(env);
    return wrong;
  }

  it.each(['en', 'ru'] as const)(
    'names the kana asked nowhere before the answer (%s)',
    async (lang) => {
      await setLocale(lang);
      await loadDictionaryPart('session');
      const { task } = await open();
      // The lines of the signs are letters too.
      const html = container.innerHTML.replace(/ d="[^"]*"/g, '');
      for (const option of task.options) {
        expect(names(html, canonicalFor(option)), option).toBe(false);
        expect(names(html, displayRomaji(option)), option).toBe(false);
        // Every option stands there alike: once, as the text of its card.
        expect(html.split(option.slice(option.indexOf(':') + 1))).toHaveLength(2);
      }
      expect(html).not.toMatch(/hiragana:|\.mp3/);
      expect(container.querySelector('[data-testid="task-prompt"]')).toBeNull();
      expect(container.querySelector('.nk-task__caption')?.textContent).toBe(
        t('session.caption.listening'),
      );
      expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe(
        t('session.ask.listening'),
      );
      expect(listen()?.getAttribute('aria-label')).toBe(t('session.listenAgain'));
      expect(foot()).toContain(t('session.cantListen'));
      expect(cards()).toHaveLength(4);
    },
  );

  it('plays again by Space and by the button, rendering nothing', async () => {
    const { task, heard } = await open();
    const rendered: string[] = [];
    const before = preact.diffed?.bind(preact);
    preact.diffed = (vnode: VNode) => {
      if (typeof vnode.type === 'function' && vnode.type !== Fragment)
        rendered.push(vnode.type.name);
      before?.(vnode);
    };
    expect(press(' ').defaultPrevented).toBe(true);
    listen()?.click();
    await tick();
    if (before === undefined) delete preact.diffed;
    else preact.diffed = before;
    expect(heard()).toEqual([task.key, task.key]);
    expect(rendered).toEqual([]);
  });

  it('keeps its button after a right choice, and names no romaji', async () => {
    const env = await open();
    digit(rightOf(env.task));
    await settle(env);
    expect(env.session.choice.value?.correct).toBe(true);
    expect(listen()).not.toBeNull();
    expect(foot()).not.toContain(t('session.cantListen'));
    expect(cards().every((card) => card.disabled)).toBe(true);
    expect(container.querySelectorAll('.nk-opt svg')).toHaveLength(0);
    listen()?.click();
    expect(env.heard()).toEqual([]);
  });

  it('after a wrong choice shows the romaji, and the two marked cards play their kana', async () => {
    const env = await open();
    const { task, session, heard } = env;
    const wrong = await answerWrong(env);
    const right = rightOf(task);
    const chosen = task.options[wrong] ?? never();
    expect(heard()).toEqual([task.key]);
    expect(listen()).toBeNull();
    expect(container.querySelector('[data-testid="task-prompt"]')?.textContent).toBe(
      displayRomaji(task.key),
    );
    const kanaOf = (each: string): string => each.slice(each.indexOf(':') + 1);
    cards().forEach((card, index) => {
      const marked = index === wrong || index === right;
      expect(card.disabled, String(index)).toBe(!marked);
      expect(card.querySelectorAll('svg')).toHaveLength(marked ? 1 : 0);
    });
    expect(cards()[wrong]?.getAttribute('aria-label')).toBe(`${kanaOf(chosen)}, wrong, listen`);
    expect(cards()[right]?.getAttribute('aria-label')).toBe(
      `${kanaOf(task.key)}, the right answer, listen`,
    );
    expect(foot()).not.toContain(t('session.cantListen'));

    digit(wrong);
    digit(right);
    digit([0, 1, 2, 3].find((each) => each !== wrong && each !== right) ?? never());
    await act(() => {
      cards()[wrong]?.click();
    });
    expect(heard()).toEqual([task.key, chosen, task.key, chosen]);
    // Comparing goes nowhere and leaves the field its focus; Space goes on.
    expect(session.phase.value).toBe('waiting');
    expect(document.activeElement).toBe(input());
    press(' ');
    expect(session.task.value?.n).toBe(task.n + 1);
  });

  it('gives its place to the same kana without sound by Esc, which the keys then answer', async () => {
    const env = await open();
    const { task, session } = env;
    await act(async () => {
      press('Escape');
      await tick();
    });
    const next = session.task.value;
    expect(next).toMatchObject({ key: task.key, n: task.n });
    expect(next?.kind).not.toBe('listening');
    expect(listen()).toBeNull();
    expect(foot()).not.toContain(t('session.cantListen'));
    if (next?.kind !== 'recognition') throw new Error('か, き and さ have no parts');
    // The task is attached anew: its controller is its own.
    digit(next.options.indexOf(next.key));
    expect(session.phase.value).toBe('answered');
  });
});

function asButton(element: Element): HTMLButtonElement {
  if (!(element instanceof HTMLButtonElement)) throw new Error('no button');
  return element;
}

function never(): never {
  throw new Error('missing');
}
