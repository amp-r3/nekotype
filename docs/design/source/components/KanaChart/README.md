# KanaChart

The kana table of a track: where each kana stands. It is on `/progress`, and on the result of the placement test.

**Use it** where the learner looks at the whole track. For a few kana (the home, the summary, the card of a word) use the same cells without the table.

- The blocks (basic, voiced, combinations, extended) stand side by side on a wide screen and in one column on a phone. The table is never one long column on a wide screen.
- In the basic and voiced blocks the kana stand under each other by vowel, so the row `y` has gaps. The row of the vowels has no head: an `a` there would read as the name of the column.
- The four states and the mark of a due review are told apart in greyscale. The legend under the table is part of it and always there.
- A tooltip stands over its cell, never under it, so that it does not cover the next row. One at a time.
- Only a cell of an introduced kana opens something. A locked one can be reached with the keyboard and shows no romaji.
- The row that learning starts from, after a test, has its head in `eye`. There is no caret in the table: a caret stands only where one types.

**Do not**

- put the table on the home, or in a session;
- show a state by colour alone, or add a fifth state;
- open a panel inside the table: the details are a `Dialog`.
