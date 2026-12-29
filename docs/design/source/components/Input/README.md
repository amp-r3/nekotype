# Input

A field of a form: the word typed before an account is deleted, and its form of several lines, the comment of a report.

- The label stands over the field and stays there while one types. A placeholder is only an example, in `fur-dim`.
- In a `Dialog` the field takes the full width and is filled with `bg`, because the dialog is `bg-raised` already.
- A comment is optional, and its label says so.

**Do not**

- use it for the answer of a task: `KanaTask` draws what is typed, and the field that takes the keys is hidden;
- put the label into the placeholder: it is gone as soon as one types;
- use `untyped` for a placeholder: that colour is only for letters from 24px.
