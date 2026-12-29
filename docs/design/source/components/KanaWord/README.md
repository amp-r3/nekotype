# KanaWord

What stands on the card of a `KanaTask` when more than one kana is read: a word, a run, a row of the placement test, the example of a rule. `KanaLine` is the same for a sentence, `KanaParts` for a kana made of parts.

**Use** `KanaWord` for kana typed in one stream, `KanaLine` when they are grouped by word and each group has its reading, `KanaParts` when signs stand between the kana (`+`, `→`).

- The caret stands before the kana to type and the buffer under it. What is typed goes dim, because the question is what is left. In a row of the test it stays bright: the row is read as a whole.
- The size follows the length, so that a word stays on one line. A run is one line on a wide screen and wraps on a phone.
- The place of the reading and of the meaning is kept from the start. No group of a sentence is wider in romaji than in kana, so nothing moves when the reading appears.
- A sentence breaks only between groups.
- A wrong kana is marked in its place, in `miss` with its underline; the mark of a rule (`っ`, `ー`) in the same way.
- The meaning is nowhere on the screen before the answer, for a screen reader neither.
- A meaning in the other language says so, in a caption after it.
- A screen reader reads a word or a sentence as one text, and a row of the test kana by kana. The groups are for the eye.

**Do not**

- render on a keystroke;
- put a space where the learner would have to type it: the caret goes over it by itself;
- show the reading together with the question about the meaning.
