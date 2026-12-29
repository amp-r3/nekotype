# Dialog

A window over the page that takes the whole attention: a question before something that cannot be undone, a report, the details of a kana, the card of a word.

**Use it** when the page underneath must wait, or for details that belong to one element of the page. For a message use `Notice`; for an empty screen, `EmptyState`.

- The title says what is asked or shown, and the text says what will be lost. A dialog of details has the kana or the word as its title.
- **A question before a loss:** the safe action comes first and has the focus; the other one is `danger` and names what it does. Where the loss is final for an account, a word is typed first.
- `Esc`, `✕`, the backdrop and "Back" are one and the same: the safe way out. The focus returns to what opened the dialog.
- **While its request runs** the fields and the actions are disabled, the action names what goes on (`deleting…`), and there is no way out: closing would not stop the request.
- **A failure** stands in one reserved line of the actions row, so the dialog never changes its height. After it the same action is the retry.
- A field takes the full width and is filled with `bg`.

**Do not**

- open a dialog when nothing would be lost: signing out with everything sent asks nothing;
- open one over another: the second takes the place of the first. The report is the one exception;
- open one during a task. The report waits for the answer, and the session waits for the report;
- draw a line under the title, or a shadow.
