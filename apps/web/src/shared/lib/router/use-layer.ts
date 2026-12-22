import { useLayoutEffect, useRef } from 'preact/hooks';
import { openLayer } from './router';

/**
 * Holds a layer of the history while `open`: "Back" then calls the latest `onBack` instead of
 * leaving the screen (P16 plan, D12). The learning page holds one over a session and an end screen,
 * a dialog while it is open. The layer opens with the render, not after the paint: a "Back" between
 * the two would find a screen on display that holds nothing, and leave the site.
 */
export function useLayer(open: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  useLayoutEffect(() => {
    if (!open) return undefined;
    return openLayer(() => {
      onBackRef.current();
    });
  }, [open]);
}
