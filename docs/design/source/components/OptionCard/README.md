# OptionCard

One of the answers to choose from: a kana, a word (`hiragana`, `katakana`), a meaning, or what to do with a sentence.

**Use it** for the answers of a task. For a setting use `Segmented` or `RadioGroup`, for an action a `Button`.

| State      | When                          | Look                                      |
| ---------- | ----------------------------- | ----------------------------------------- |
| idle       | before the answer             | `fur` on `bg` with a `line-strong` border |
| right      | the right one was chosen      | a `fur` border and the `eye` mark         |
| wrong      | a wrong one was chosen        | `miss` with a `miss-dim` underline        |
| revealed   | the right one, beside a wrong | as right                                  |
| not chosen | the others, after the answer  | `fur-dim` with a `line` border            |

- The number that chooses it stands in the card, and the whole card is the target. A touch screen shows no number.
- After a wrong choice the card chosen and the right one say what they are: the romaji under a kana, a name over a meaning. The line for it is kept from the start, so that the card does not grow.
- In a task by ear the same two cards then play their kana, and a small speaker after the romaji says so. The others do nothing.
- Four kana stand in one row, on a phone too. Meanings stand two by two and may take two lines.
- Kana that look alike are drawn larger, because the difference is the question.
- The two answers about a sentence are neither right nor wrong: choosing one marks nothing. Each says what follows.

**Do not**

- colour a right answer green, or praise it;
- cut a meaning;
- show the romaji or any other hint before the answer, for a screen reader neither.
