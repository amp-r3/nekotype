import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef } from 'preact/hooks';
import { cx, useLayer } from '../lib';

export type DialogProps = {
  readonly open: boolean;
  // Omitted while a request runs (design decisions 115, 122): no `✕`, `Esc` and the backdrop do nothing.
  readonly onClose?: (() => void) | undefined;
  // Text, or the runs of a title that is not plain text (the kana details: a kana and its romaji).
  readonly title: ComponentChildren;
  readonly closeLabel: string;
  // The safe action comes first and receives the initial focus (design Dialog); without it the
  // dialog's own first control, `✕`, gets it.
  readonly initialFocusRef?: { readonly current: HTMLElement | null };
  readonly children: ComponentChildren;
  // One reserved line (a `Notice`) in the actions row, left of the buttons (decision 127).
  readonly note?: ComponentChildren;
  readonly actions?: ComponentChildren;
  readonly className?: string;
};

export function Dialog({
  open,
  onClose,
  title,
  closeLabel,
  initialFocusRef,
  children,
  note,
  actions,
  className = '',
}: DialogProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  // The `open` of the latest render, read by the `close` listener.
  const openRef = useRef(open);
  // Several dialogs may be mounted at once (the kana details, the word card): each has its own title.
  const titleId = useId();

  // "Back" closes an open dialog as `Esc` does, and does nothing while a request runs: the dialog
  // still holds its history entry, so "Back" cannot leave the screen under it (P16 plan, D12).
  useLayer(open, () => {
    onClose?.();
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      if (document.activeElement instanceof HTMLElement) {
        previouslyFocusedElementRef.current = document.activeElement;
      }
      dialog.showModal();
      initialFocusRef?.current?.focus();
    }
  }, [open, initialFocusRef]);

  // A dialog closes with the render and opens after the paint: when one replaces another, the focus
  // is back at the opener of the first before the second takes note of where it was.
  useLayoutEffect(() => {
    openRef.current = open;
    if (open) return;
    if (dialogRef.current?.open === true) dialogRef.current.close();
    if (previouslyFocusedElementRef.current) {
      previouslyFocusedElementRef.current.focus();
      previouslyFocusedElementRef.current = null;
    }
  }, [open]);

  // With the render, not after the paint: once a request ends and the dialog can be closed, a handler
  // of the render before must not swallow `Esc`.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      // The browser dispatches `close` as a task of its own. A `close` that arrives once the dialog has
      // been opened again is stale: handling it would close the dialog just reopened.
      if (dialog.open) return;
      if (previouslyFocusedElementRef.current) {
        previouslyFocusedElementRef.current.focus();
        previouslyFocusedElementRef.current = null;
      }
      // Only a close the owner has not asked for (`Esc`) is reported: after `✕`, the backdrop or a
      // closing render, the owner already knows.
      if (openRef.current) onClose?.();
    };
    // `Esc` cannot close a dialog whose request is running: for the browsers without `closedby`.
    const handleCancel = (event: Event) => {
      if (onClose === undefined) event.preventDefault();
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose]);

  const handleBackdropClick = (e: MouseEvent) => {
    if (e.target === dialogRef.current) {
      onClose?.();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      // Chromium lets a page refuse only the first of several `Esc` in a row; this refuses them all.
      closedby={onClose === undefined ? 'none' : undefined}
      onClick={handleBackdropClick}
      className={cx(
        'bg-bg-raised border-line text-fur animate-reveal backdrop:bg-scrim m-auto max-h-[calc(100vh-var(--space-16))] w-[calc(100vw-var(--space-8))] max-w-120 overflow-y-auto rounded-md border p-0',
        className,
      )}
      aria-labelledby={titleId}
    >
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex items-start justify-between">
          <h2 id={titleId} className="text-ui-heading text-fur">
            {title}
          </h2>
          {onClose !== undefined && (
            <button
              type="button"
              onClick={onClose}
              className="text-fur-dim hover:text-fur hover:bg-bg-hover pointer-coarse:min-h-touch-min pointer-coarse:min-w-touch-min h-control-sm w-control-sm -mt-1 -mr-2 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm font-mono transition-colors"
              aria-label={closeLabel}
            >
              ✕
            </button>
          )}
        </div>
        <div className="nk-dialog__body flex flex-col gap-4">{children}</div>
        {actions !== undefined && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {note !== undefined && (
              <div className="flex min-h-10 min-w-0 flex-[1_1_0] items-center max-sm:basis-full">
                {note}
              </div>
            )}
            {actions}
          </div>
        )}
      </div>
    </dialog>
  );
}
