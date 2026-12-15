import { useEffect, useRef } from 'preact/hooks';
import { openLayer } from './router';

/**
 * Holds a layer of the history while `open`: "Back" then calls the latest `onBack` instead of
 * leaving the screen (P16 plan, D12). The learning page holds one over a session and an end screen,
 * a dialog while it is open.
 */
export function useLayer(open: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  useEffect(() => {
    if (!open) return undefined;
    return openLayer(() => {
      onBackRef.current();
    });
  }, [open]);
}
