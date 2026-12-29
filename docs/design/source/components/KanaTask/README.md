# KanaTask

The frame of one task of a session: the session line with its ticks, the task on a card, the feedback under it, one line for notices and one for keys. Every session uses it: learning, words, reading, the placement test. What each kind of task shows and how it is answered is in the specification.

**Use it** for anything that is asked in a session, and for the screens between tasks (the round, the closing word, the start of a test), which are a card with the cat, a title, a line and `start`.

- **One place for one thing.** The kana asked stands in the same place in every kind of task, so the line of the caption is kept even when it is empty. The lines of notices and keys are kept too: nothing moves when they fill.
- **The caption** names the kind of the task. A recall has none: it is the usual one.
- **After a right answer** the screen holds still for a moment and goes on. No word, no mark, no colour. A slip looks the same.
- **After a wrong one** the border of the card turns `miss-dim` and the task waits. It compares what was answered with what is right, says how the two differ, and promises that the kana comes back. It never only says "wrong".
- **The line of keys** says what can be done now, and changes with it: how to see the answer, what to type after it is shown, how to go on. On a touch screen the same things are buttons.
- **The ticks** are decoration for a screen reader: the session line says the same in words. A tick turns `miss` when the task is answered, never on a keystroke.
- **When the window loses the focus** the task dims and says how to return; when only the field has lost it, the line of keys says so.
- **On a phone** the card loses its frame, and what says the least gives way first: an empty caption, the cat, then the promise.

**Do not**

- show a clock, a speed, a score or the time of an answer;
- render on a keystroke: the caret, the buffer and the classes are written by the controller of the task;
- shift the prompt when the state changes;
- praise, or mark a right answer with colour;
- add a control that only one kind of task needs to the frame: it belongs to the stage of that kind.
