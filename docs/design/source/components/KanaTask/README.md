# KanaTask

One task of a learning session on `/` (decision 41; the frame of P9, decisions 159–162): the session line with its ticks, the task on a card — a caption naming the kind, the prompt, the options — the feedback lines, one reserved notice line and the key line. Kinds: `introduction`, `recall`, `recognition`, `word` (a typed task whose stage the consumer draws with `KanaWord` or `KanaParts`) and `break` (a screen of its own: the round, the closing word). Recall colour — decision 58.

**The consumer provides:** `kind`; `kana`, `romaji`, `promptKana` (a kana prompt of a choice); `caption` (default: `new kana` for an introduction, `which kana is it?` for recognition, none for recall); `row` (an introduction's row: `{ kana, known }`); `stage` (a custom stage); `session` (`{ kind: 'learning', n, total, misses, round: { n, size, misses } }`) or `progress` (the session line's text, for a break); `answered` (`right` | `slip` | `wrong`); `compare` (`{ yours, yoursRomaji, romaji, label }` — a recall answered wrong); `revealed` (the romaji `Esc` showed: the key line says `type nu`); `rejected` (a rejected key stands after the buffer: the key line says `enter show the answer`, decision 209); `feedback` (the lines under the card), `promise`; `held` (the answer waits for `Enter`); `footEnd` (`report a problem`); `foot` (the whole key line, in place of the hints and `footEnd`: under the answers of a sentence `report a problem` alone, decision 257; left out at the recall); `options` (`{ count, large, find, romaji, meaning, answers }`; `romaji` keeps the line under the kana of a choice, decision 211; `answers`: the card of the recall and the two answers of a sentence, in a task of the kind `word`, decisions 257, 259); `question` (the line over the two answers, decision 262); `notice`, `noticeLines`; `children` (the `OptionCard`s); `onLeave`, `onShow`, `onNext`, `labels` from i18n. The input engine takes the controller from `onReady` and calls only its methods while the user answers.

**Session line** — `mono-small`, words `fur-dim`, numbers `fur`: `learning · 7 of 30` / `обучение · 7 из 30`; in the round `round · 1 of 3` / `повтор · 1 из 3`; on the round's screen `round · 3 kana` / `повтор · 3 каны`. No clock, no countdown, no answer time on screen. On the right: `leave session` / `выйти` (`Button text`): returns to `/` without confirmation — answers are kept, the summary is lost.

**Ticks** (decision 149) — under the session line, one 2px tick per task, `stroke-mark` apart: done `fur-dim`, current `eye`, the rest `line-strong`, a task with the verdict `wrong` `miss`. The round's ticks follow after a `space-3` gap. A word or a run is one tick. The current tick turns `miss` when the task is answered, never on a keystroke. Decorative for screen readers: the session line says `7 of 30`.

**The card** (decision 159) — `bg-raised`, a `line` border, `radius-md`, `space-8` `space-6` padding; a `miss-dim` border once the task is answered wrong. It slides in from the right when the task appears (`dur-reveal`; none under reduced motion). The caption's line (`ui-caption`, `fur-dim`) is reserved even when empty, so the prompt stands in one place for every kind; the stage holds 184px for a typed task, and a choice's options follow its prompt.

| kind | caption | prompt | input |
| --- | --- | --- | --- |
| introduction | `new kana · the m row` / `новая кана · ряд m` | the kana in `jp-solo` (`jp-solo-sm` below 640px), `fur`; under it the romaji as a ghost hint — `mono-counter` 24px, `untyped`; under that the kana's row (`jp-cell`: the new one `fur` underlined `eye`, the known `fur-dim`, the rest `fur-faint`) | the user types the shown romaji once; **only the shown spelling is accepted** (decision 96). Typed letters turn `fur`, the `eye` caret stands before the next letter; a rejected key flashes it and turns that letter `miss`, underlined, until it is typed (decision 205); Backspace un-types the last letter. Nothing is timed, no errors are recorded. A rule (166), a transfer (169) and a build (170) introduce the same way with their own stage |
| recall | — (reserved) | the kana in `jp-solo` / `jp-solo-sm`, `fur` — the question, the most contrasting element on screen (principle 1); never dimmed | caret before the kana; the romaji buffer under it (`eye`, `mono-romaji`; `mono-small` below 640px). The buffer's line is reserved — the kana never moves. A rejected key flashes the caret `miss` and stays after the buffer in `miss`, underlined `miss-dim`, until the next accepted key or Backspace (decision 205); the error is recorded, the answer goes on until the kana is typed in full. One rejected key erased at once is a typo, no error, unless it named a kana that looks like the one asked (decision 209) |
| recognition | `which kana is it?` / `какая это кана?`; contrast, transfer, find the error, hiragana or katakana? have their own (168–172) | the romaji in `mono-hero` (`mono-hero-sm`), or a kana (`promptKana`, `jp-solo`; 48px on a 56px line below 640px) | `OptionCard`s; keys `1`–`4` (`1`–`2`, `1`–`9`), click or tap. Recognition, contrast and transfer keep a line under each kana for its romaji (decision 211) |
| word | `word` / `слово`, `a word of today's kana`, `run: type them in a row`, `type the kana they make` | `KanaWord` or `KanaParts` | romaji in one stream, one buffer under the current kana (163, 173, 170); rejected keys after it in `miss` (205) |
| break | — | the cat, a title, kana, one line, `start` (`primary`, `lg`, `Kbd enter`) | `Enter` (162, 165) |

**Romaji shown to the learner** (introduction hint, recognition prompt, `revealed: …`, the table's tooltip and details): the kana table's first IME spelling, except ん / ン, shown as `n` — decision 96. Recall accepts every spelling of the learning strictness.

**After the answer** (decision 160):

- Right: recall stays `fur`, the caret moves past the kana, the buffer clears; held 400ms, then the next task. A choice marks its card. No words, no "correct" marks. A **slip** (one wrong key, answered quickly) looks right.
- Wrong: the card's border turns `miss-dim`; the task is `held` until `Enter`, `Space` or a click. A click that ends a selection of text, or a click inside the feedback lines, neither goes on nor moves the focus; `Enter` and `Space` first give the hidden input its focus back, so the next task is typed at once (decision 212). Recall compares in the stage: the right kana in its place, `fur`, with its romaji under it; the learner's kana on its left, `jp-solo-sm` (`jp-test-sm` below 640px), `miss`, `you typed` / `вы ввели` over it and its romaji under it; after `Esc` only the right kana and its romaji. A choice keeps its cards' marks, and the line under the kana gives the romaji of the option picked (`miss`) and of the right one (`fur`); after a right choice, and under the other options, it stays empty (decision 211).
- **Feedback lines** under the card (`role="status"`): the pair as a sentence (`me is め · this is ぬ nu`) for a screen reader only (`sr-only`); the difference of a similar pair (`ui-body`, `fur`); the promise `ぬ comes back at the end of the session` / `ぬ вернётся в конце сессии` (`ui-label`, `fur-dim`) while the round has room. A word, a rule error, find the error, transfer and hiragana or katakana? write their own line (164, 171, 172).
- 400ms is a hold, not an animation; it is the engine's constant, not a token. **Keys pressed before the next task appears are ignored.**
- No green, no praise. A new kana is not celebrated: the signal is the next task.

**The word session** (`session.kind: 'words'`, decisions 226–232): the same frame, its line `words · 7 of 18` / `слова · 7 из 18`. The total grows by one when a word read wrong comes back, up to 30.

| step | look |
| --- | --- |
| a new word, the reading | `kind="word"`, caption `new word` / `новое слово`; `KanaWord` typed as in any word |
| … typed | `held`; the key line has two actions: `Kbd enter` + `show the meaning` / `показать значение` (`labels.next`) and `Kbd 1` + `I already know it` / `уже знаю` (`second`); under `pointer: coarse` two text buttons, `second` on the left. A reading typed wrong shows the meaning at once, without the second action |
| … the meaning | the meaning under the reading, the hint in the feedback lines, `report a problem` |
| a check, the reading | caption `word` / `слово` with `quietCaption`: below 640px it takes no line and only a screen reader hears it, so the word stands still from the typing to the answer |
| the question | `kind="recognition"`, `options.meaning`, the word as `stage` without its reading, caption `what does it mean?` / `что это значит?`; four `OptionCard meaning` two by two, `1`–`4`; `Kbd esc` + `I don't know` / `не знаю` |
| a right meaning | the card's mark, held 400ms, then the next task |
| a wrong meaning | only the chosen and the right one stay, side by side, under `you chose` / `вы выбрали` and `the right meaning` / `верное значение`; the reading comes back, the hint and the promise stand under the card, `report a problem` in the key line. A screen reader hears `you chose A · it means B` |
| `I don't know` | the right meaning alone, as at the introduction; nothing is red, the tick included |
| a check read wrong | the word with its reading and, dim, `the meaning comes later` / `значение будет позже` |

Below 640px the promise gives way to `report a problem`: the key line has no room for both. The highest state is 280px (four meanings of two lines).

**A sentence of a reading** (`session.kind: 'reading'`, `kind="word"`, the stage a `KanaLine`; decisions 247–250, 257–264). A reading with sentences opens with a `break`: from 640px the cat, a title (`nk-break__t`), three lines (`nk-break__text`), `start` (decision 258). Then three steps under one number and one tick:

| step | look |
| --- | --- |
| type | caption `sentence` / `предложение` with `quietCaption`; the line typed as a word |
| recall | `held`: the reading under each word, the cat with `what does it mean?` / `что это значит?` (`KanaLine` `ask`); `options.answers` with one `OptionCard meaning` across the card, `n="enter"`, `show the translation` / `показать перевод`, and no `question` (decision 259). After an error the wrong kana is marked, the border turns `miss-dim`, the promise stands under the card; no comparison |
| answer | `held`: the translation and its notes; `question` `is it clear now?` / `теперь понятно?` over two `OptionCard meaning` side by side, `once more` / `ещё раз` (`1`) and `got it` / `понятно` (`2`), with what follows as their `detail` (decision 262); in the round `not yet` / `пока нет` in place of the first (263); `foot`: `report a problem`. Neither card is right or wrong: a choice marks nothing, the next task follows at once. `Enter`, `Space`, `Esc` and a click on the card do nothing |

From 640px the stage keeps its height and the recall keeps the line of the question empty, so the cards stand in one place for every sentence and both steps; the card grows by them once, at the recall. The recall and the answer take no key and no tap in their first 400ms, but an `Enter` or a tap on `show the translation` pressed then is kept and acts when they end (decision 260).

Below 640px a row more would end under the 280px (decision 264): the two answers share the last row with `report a problem`, which stands on the left in two lines, in a column of 82px; each card is 44px high, its text centred, its `detail` for a screen reader only. At the recall the one card takes the whole width, with the promise on a line of its own over it. With three notes the reading is hidden at the answer. The highest state is 275px (three notes).

**Notice line** (one at a time, reserved, `control-h-sm` high; two lines of `ui-body` with `noticeLines={2}`: an introduction with a mnemonic — decision 185 — and, from the start, a recall, a build, a word and a run — decision 210): after `Esc` the mnemonic of the kana (`Mnemonic`), until the caret leaves the kana or the answer ends, with `revealed: nu` / `ответ: nu` kept for a screen reader (`sr-only`); a kana without a mnemonic — the part not loaded, っ, ー — shows `revealed: nu` (`Notice reveal`) instead; either way the kana counts as not known. A row of the test keeps one line and shows `revealed: shi`, never a mnemonic. The layout and IME notices take the line's place; `the task started over: the tab was hidden` / `задание заново: вкладка была скрыта`. While an answer is held the line is not shown: the feedback takes its place.

**Key line:** recall, a word, a build, a run — `Kbd esc` + `I don't know this kana` / `не знаю эту кану` (under `pointer: coarse` the text button `I don't know` / `не знаю`, same effect; the kana counts as not known — decision 206). While a rejected key stands after the buffer it reads `Kbd enter` + `show the answer` / `показать ответ`: `Enter` then does what `Esc` does (decision 209); without one `Enter` does nothing, and `Space` never shows the answer. Under `pointer: coarse` the button stays. An introduction has no answer to show: no hint, and `Enter` does nothing. After `Esc` it reads `type nu` / `наберите nu` (`revealed`, `nu` in `mono-inline`) until the answer ends or a word's caret goes on; a second `Esc` changes nothing. A held answer — `Kbd enter` + `next` / `дальше` (a `next` button under `pointer: coarse`). At its end `footEnd` (`report a problem`) or the reserved `click to focus` / `нажмите для ввода`.

**Rejected keys and Backspace** (decisions 205, 209): a rejected key shows what was typed, in `miss` after the buffer (the last 3 since the last accepted key), and the caret flashes; the next accepted key clears them. Nothing moves, so reduced motion shows the same. Backspace erases what is not yet a kana, a letter a press — the last rejected key first, then the buffer's letters (an introduction: the mark of its letter due at once, as it shows no rejected keys); a typed kana stays, in a word and a run too. A reveal (`Esc`, `Enter`, the button) takes every rejected key away. The answer never waits for Backspace or `Enter`. One rejected key taken back with Backspace before any other key is a typo: the answer looks right and grades as a slip, unless the key named a kana that looks like the one asked (ぬ for め), which stays an error. Two rejected keys, a reveal or a wrong letter left on screen stay errors.

**Focus and tabs:** when the window loses focus the prompt dims to 25% and `return to the window to continue` appears; when the hidden input loses focus while the window keeps it, `click to focus` appears. If the tab is hidden during a task, the task starts over (`reset`): input cleared, time reset; an error made before stays recorded.

**Phone with the on-screen keyboard open** (360 × 640 → about 280px visible; decision 161). `continue` hands focus to the hidden input; it keeps focus for the whole session. Below 640px every state fits 280px (the highest, 277; with the two notice lines of 210 a recall takes 256, a build and a run 276): the card loses its frame and fill; recall drops the empty caption line; the romaji of a choice stands under its kana, in the same card (225); the promise moves into the key line left of `next`; the difference line is 12px; the pair of an error stands centred as a group; `report a problem` stands left of `next`. Every target ≥ `touch-min`. See `ScreenLessonKeyboard`.

**Controller** (`createTaskController`) — classList / textContent / transform only, positions cached after layout and on `ResizeObserver` / `document.fonts.ready`; the component renders once per task and once per answer:

| method | does |
| --- | --- |
| `setBuffer(s)` | recall: the pending romaji |
| `setMissed(s)` | the rejected keys since the last accepted one, in `miss` after the buffer; an introduction's next letter `miss`; `''` clears (decision 205) |
| `type(n)` | introduction: `n` letters of the ghost hint typed |
| `reject()` | the 120ms `miss` flash of the caret (`dur-reject`, opacity layer, WAAPI) |
| `finish('correct' \| 'miss')` | the answer is complete: kana colour, caret after the kana, buffer and rejected keys cleared |
| `reset()` | the task starts over (hidden tab) |
| `setWindowFocus(on)`, `setInputFocus(on)` | the window or the hidden input lost or regained focus |

A word and a run move the caret from token to token and write the typed tokens' class the same way; the code's controller gains that for `KanaWord` (PR 7).

The sound of the kana after each task (from P10) has no UI here. A task never waits for the sound.

**The placement test and the mnemonic** (decisions 181–185):

- **The placement test** runs in this frame: `progress` gives `test · hiragana · row 3 of 26` (below 640px without the track), `session` one tick per row of the track and no `misses`; `kind="word"` with `stage` a `KanaWord place` and the caption `type them in a row`; the key line as in a session (`I don't know this kana`, `I don't know` under `pointer: coarse`, then `type shi`), `labels.leave` `leave the test`. The opening screen is `kind="break"`, as the round's.
- **`noticeLines={2}`** — the introduction of a kana with a mnemonic, and every recall, build, word and run (decision 210): the notice line is reserved two lines of `ui-body` (40px below 640px). Below 640px an introduction's row moves into the caption line (`new kana · ま み む め も`, 16px, the new kana underlined `eye`, the known `fur-dim`), so a mnemonic of 80 characters, two lines at 14px, stays above the keyboard. The consumer puts a `Mnemonic` in `notice`, or the layout or IME notice instead.
- The held error of a typed kana whose keys named no kana, or that was revealed, carries a `Mnemonic` in `feedback`, under the compare.

**Later task types** (decision 152): `later` replaces the prompt and the options with the place of a task type of P10 in the previews; the session line, its ticks and the notice line stay.
