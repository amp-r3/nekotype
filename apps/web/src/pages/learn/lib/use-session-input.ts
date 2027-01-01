import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import { createInputSource } from '@/shared/lib';
import type { InputSource } from '@/shared/lib';
import type { TaskController } from '@/shared/ui/task-controller';
import type { LearnSession } from '../model/session';

export type SessionInput = {
  readonly source: InputSource;
  /** Hand the controller of a task on screen to the session and to the focus markers. */
  readonly onReady: (controller: TaskController) => void;
};

// The number row and the numeric keypad: `Digit1`–`Digit9`, `Numpad1`–`Numpad9` (find the error has
// up to nine cards; a choice ignores a number it has no option for).
function optionIndex(event: KeyboardEvent): number {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
  return match?.[1] === undefined ? -1 : Number(match[1]) - 1;
}

function isLinkOrControl(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('a, button, select, textarea, [role="radio"]') !== null
  );
}

/**
 * Binds a learning session to the keyboard: letters through the input source (also Esc and
 * Backspace), the numbers 1–9 for the choice, which after a wrong one by ear play the two kana, and
 * Enter or Space for the pause after a wrong one, Enter for the answer while a rejected key stands
 * (P16 plan, D7), 1 for `I already know it`, Space for the sound of a task that has one, and the
 * markers of a task that lost the window or the field. The hidden field belongs to the page and
 * keeps the focus through the session. Nothing here sets component state, so a key renders nothing.
 */
export function useSessionInput(
  session: LearnSession,
  inputRef: RefObject<HTMLInputElement | null>,
): SessionInput {
  const controller = useRef<TaskController | null>(null);

  const source = useMemo(
    () =>
      createInputSource({
        onIntent: (intent) => {
          session.handleIntent(intent);
        },
      }),
    [session],
  );

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (input === null) return undefined;
    input.focus();
    const unbind = source.bind(input);
    const onFocus = (): void => {
      controller.current?.setInputFocus(true);
    };
    const onBlur = (): void => {
      controller.current?.setInputFocus(false);
    };
    input.addEventListener('focus', onFocus);
    input.addEventListener('blur', onBlur);
    return () => {
      unbind();
      input.removeEventListener('focus', onFocus);
      input.removeEventListener('blur', onBlur);
    };
  }, [source, inputRef]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      // The report dialog is open and the session waits: a digit typed into its comment answers
      // nothing, and a click inside it leaves the focus on the page.
      if (document.querySelector('dialog[open]') !== null) return;
      const index = optionIndex(event);
      // `I already know it`, once a new word is read (design decision 230).
      if (index === 0 && session.phase.value === 'waiting' && session.word.value?.kind === 'new') {
        event.preventDefault();
        if (!event.repeat) session.second();
        return;
      }
      const compares =
        session.phase.value === 'waiting' && session.task.value?.kind === 'listening';
      if (index >= 0 && (session.phase.value === 'task' || compares)) {
        event.preventDefault();
        if (event.repeat) return;
        session.choose(index);
        // An answer gives the field its focus back, as Enter does.
        if (session.phase.peek() !== 'task') inputRef.current?.focus({ preventScroll: true });
        return;
      }
      if ((event.key !== 'Enter' && event.key !== ' ') || isLinkOrControl(event.target)) return;
      // `listen again` (P10 plan, D11): Space, on a task with a sound that waits for its answer.
      if (event.key === ' ' && session.hears.peek()) {
        event.preventDefault();
        if (!event.repeat) session.listen();
        return;
      }
      const phase = session.phase.value;
      if (phase === 'waiting') {
        event.preventDefault();
        if (event.repeat) return;
        // A click on the feedback left the field without the focus: it takes it back, so the next
        // task is typed at once (P16 plan, D11).
        inputRef.current?.focus({ preventScroll: true });
        // Pressed too early on a guarded screen, Enter acts when the guard ends; Space, which may
        // follow the last word of a line as it follows the others, does not (design decision 260).
        session.advance(event.key === 'Enter');
        return;
      }
      // While a rejected key stands after the buffer, Enter shows the answer as Esc does (D7).
      if (phase === 'task' && event.key === 'Enter' && session.rejected.value) {
        event.preventDefault();
        if (!event.repeat) session.reveal();
      }
    };
    const onWindowFocus = (on: boolean) => (): void => {
      controller.current?.setWindowFocus(on);
    };
    const onFocus = onWindowFocus(true);
    const onBlur = onWindowFocus(false);
    let wasHidden = false;
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') wasHidden = true;
      else if (wasHidden) {
        wasHidden = false;
        session.restart();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      // The screen is gone (Back, another page): stop the pause timer so no session is counted.
      session.leave();
    };
  }, [session, inputRef]);

  return {
    source,
    onReady: (next) => {
      controller.current = next;
      next.setWindowFocus(document.hasFocus());
      next.setInputFocus(document.activeElement === inputRef.current);
      session.attach(next);
    },
  };
}
