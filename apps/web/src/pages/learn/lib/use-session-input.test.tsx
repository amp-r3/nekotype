// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, createRef } from 'preact';
import { act } from 'preact/test-utils';
import { signal } from '@preact/signals';
import { createLearnSession } from '../model/session';
import type { LearnSession, Phase, WordScreen } from '../model/session';
import { Clock0, Timers, noWords, readyStore, seededRng } from './test-util';
import { useSessionInput } from './use-session-input';

function Probe({ session }: { session: LearnSession }) {
  const ref = createRef<HTMLInputElement>();
  useSessionInput(session, ref);
  return <input ref={ref} />;
}

describe('useSessionInput', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('does not end a session when the screen unmounts during the last pause', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const clock = new Clock0();
    const timers = new Timers();
    const store = await readyStore(clock, timers);
    const endSession = vi.spyOn(store, 'endSession');
    const session = createLearnSession({
      track: 'hiragana',
      ...noWords,
      store,
      clock,
      scheduler: timers,
      rng: seededRng(1),
      audio: { play: vi.fn() },
      strictness: () => 'learner',
      tasks: 1,
    });
    await act(() => {
      render(<Probe session={session} />, container);
    });
    session.start();
    session.attach({
      setBuffer: () => undefined,
      setMissed: () => undefined,
      type: () => undefined,
      setToken: () => undefined,
      reject: () => undefined,
      finish: () => undefined,
      reset: () => undefined,
    });
    session.handleIntent({ kind: 'char', char: 'a' });
    expect(session.phase.value).toBe('answered');

    await act(() => {
      render(null, container);
    });
    timers.flush();

    expect(endSession).not.toHaveBeenCalled();
    expect(session.phase.value).toBe('idle');
  });

  it('takes 1 for `I already know it` on a new word read, a held key never', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const clock = new Clock0();
    const timers = new Timers();
    const store = await readyStore(clock, timers);
    const session = createLearnSession({
      track: 'hiragana',
      ...noWords,
      store,
      clock,
      scheduler: timers,
      rng: seededRng(1),
      audio: { play: vi.fn() },
      strictness: () => 'learner',
    });
    const word = signal<WordScreen | null>({ kind: 'later', marks: {} });
    const second = vi.fn();
    const probed = { ...session, phase: signal<Phase>('waiting'), word, second };
    await act(() => {
      render(<Probe session={probed} />, container);
    });
    const press = (init: KeyboardEventInit): void => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', ...init }));
    };
    press({});
    expect(second).not.toHaveBeenCalled();
    word.value = { kind: 'new' };
    press({ repeat: true });
    press({ key: '2', code: 'Digit2' });
    expect(second).not.toHaveBeenCalled();
    press({});
    press({ code: 'Numpad1' });
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('gives the field its focus back after a digit that answers, and takes no key under a dialog', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const clock = new Clock0();
    const timers = new Timers();
    const store = await readyStore(clock, timers);
    const session = createLearnSession({
      track: 'hiragana',
      ...noWords,
      store,
      clock,
      scheduler: timers,
      rng: seededRng(1),
      audio: { play: vi.fn() },
      strictness: () => 'learner',
    });
    const phase = signal<Phase>('task');
    const word = signal<WordScreen | null>({ kind: 'new' });
    // The second option answers; the first is ignored, as in the guard of an answer.
    const choose = vi.fn((index: number) => {
      if (index === 1) phase.value = 'answered';
    });
    const second = vi.fn();
    const advance = vi.fn();
    const probed = { ...session, phase, word, choose, second, advance };
    await act(() => {
      render(<Probe session={probed} />, container);
    });
    const input = container.querySelector('input');
    const press = (key: string, init: KeyboardEventInit = {}): void => {
      const code = key === 'Enter' ? key : `Digit${key}`;
      document.dispatchEvent(new KeyboardEvent('keydown', { key, code, ...init }));
    };
    input?.blur();

    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    container.append(dialog);
    press('2');
    phase.value = 'waiting';
    press('1');
    press('Enter');
    expect([choose, second, advance].map((action) => action.mock.calls.length)).toEqual([0, 0, 0]);
    dialog.remove();
    // An early Enter is kept for a guarded screen, a Space is not (design decision 260).
    press('Enter');
    press(' ');
    press('Enter', { repeat: true });
    expect(advance.mock.calls).toEqual([[true], [false]]);
    input?.blur();
    phase.value = 'task';

    press('2', { repeat: true });
    expect(choose).not.toHaveBeenCalled();
    press('1');
    expect(choose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(input);
    press('2');
    expect(document.activeElement).toBe(input);
  });
});
