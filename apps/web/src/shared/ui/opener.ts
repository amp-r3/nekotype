/**
 * A click that opens a dialog: the button takes the focus first. Safari does not focus a button on a
 * click, and the dialog gives the focus back to what had it.
 */
export const focusThen =
  (open: () => void) =>
  (event: MouseEvent): void => {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
    open();
  };
