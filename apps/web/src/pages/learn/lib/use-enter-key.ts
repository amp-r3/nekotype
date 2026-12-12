import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

/**
 * Enter on an end screen is its primary action wherever the focus is, except on a link, a control
 * other than the page's hidden field, or in a dialog.
 */
export function useEnterKey(
  inputRef: RefObject<HTMLInputElement | null>,
  onEnter: () => void,
): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target !== inputRef.current &&
        target.closest('a, button, select, textarea, input, [role="radio"], dialog[open]') !== null
      ) {
        return;
      }
      if (document.querySelector('dialog[open]') !== null) return;
      event.preventDefault();
      onEnter();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onEnter, inputRef]);
}
