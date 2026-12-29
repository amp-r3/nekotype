# Button

An action. Four variants, three sizes.

| Variant     | Use it for                                                                        |
| ----------- | --------------------------------------------------------------------------------- |
| `primary`   | the one thing the screen is for: `continue`, `learn words`, `go home` at an end   |
| `secondary` | the alternative beside it, and an action inside a block: `take the test`, `retry` |
| `text`      | what should not pull the eye: `leave session`, `report a problem`                 |
| `danger`    | what cannot be undone. It opens a `Dialog`, or stands in one                      |

- `lg` is for the main row of a screen, `md` for a dialog and a form, `sm` for an action inside a block or a line.
- The key that presses the button stands in it after the label: the main button of a screen shows `enter`. On a touch screen the key is hidden.
- When what is ready to do changes, the primary button changes with it: with only words waiting, `learn words` is the primary one.
- It is always a real `button`. One that starts a session hands the focus to the hidden field in its own click handler, or a phone does not open its keyboard.

**Do not**

- put two `primary` buttons on a screen;
- fix the width: a Russian label is longer;
- use an icon without a label;
- leave a disabled button unexplained: a line near it says why, or the status beside it does.
