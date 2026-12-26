# KanaWord

The stage of a word, a run and a rule's example inside `KanaTask kind="word"` or `"introduction"` (decisions 163, 166, 173), `KanaLine`, the stage of a sentence (decision 247), and `KanaParts`, the stage of a build and a transfer's introduction (decisions 169, 170). Static markup: in the app the task's controller writes the caret, the buffer and the classes on a keystroke; a keystroke renders nothing.

**KanaWord** — `tokens` (the kana by reading token; a merged っX is one token: `も`, `っと`), `cur`, `buffer`, `missed` (the rejected keys after the buffer), `marks` (per token: `wrong`, `rule`, `eye`), `done`, `reading`, `meaning`, `meaningLang`, `meaningDim`, `lines`, `run`, `place`, `ghost` (`{ text, marks }`), `note`.

- **Size** by length: up to 4 kana `jp-solo`, up to 7 `jp-solo-sm`, longer `jp-test-sm`; below 640px up to 5 `jp-solo-sm`, then `jp-test-sm`. A run: `jp-test-sm` in one line, 22px wrapping below 640px.
- **A row of the placement test** (`place`, decision 183): the row's new kana, shuffled, typed as one stream. From 640px `jp-solo`, `jp-solo-sm` from 7 characters and `jp-test-sm` from 9 (`ヴァ ヴィ ヴ ヴェ ヴォ`, `ティ トゥ ディ ドゥ テュ デュ`), so every row stays one line, with `space-8` between kana; below 640px `jp-cell`, as a run. Typed kana keep `fur`: the whole row stays readable while it is typed and during the pause. A screen reader reads the kana one by one.
- **Typing:** the `eye` caret before the current token, the buffer under it (`mono-romaji`, `eye`; `mono-small` below 640px); typed tokens `fur-dim`, the rest `fur` — the question is what is left. A rejected key stays after the buffer in `miss`, underlined `miss-dim`, until the next accepted key or Backspace (decision 205); Backspace erases only what the current token has not yet made a kana. The line under the word is reserved: nothing moves when it fills.
- **Answered:** the word `fur`; the reading in the reserved line (`mono-romaji`, `fur-dim`); the meaning under it (`ui-body`, `fur`, at most 40 characters a line). A word of the set has its meaning in the interface's language (`meaningLang`); any other word has it too, and while the Russian meanings are not loaded it is in English with `англ.` (`ui-caption`, `fur-dim`) after it (decisions 242, 246). `meaningDim`: the line is `fur-dim` and says that the meaning comes later (227).
- **Marks:** `wrong` — `miss` with a `miss-dim` underline; `rule` — the first character of the token (the っ of っと) the same way; `eye` — the rule's mark of an example.
- **A rule's example:** the ghost hint (`mono-counter`, `untyped`) with the letters the mark gives in `eye` (`eye-bright` once typed), and `note` — the rule in one line (`ui-body`, `fur-dim`; 14px below 640px).

- **A particle inside the word** (`lines`, decision 252): under the meaning, `ui-body` `fur-dim`, 14px on a 20px line below 640px: `は is a particle here: read wa` / `は здесь частица: читается wa`.

**KanaLine** (decision 247) — `groups` (`{ tokens, reading }`: a word with its particles, its endings and the mark after it), `cur` and `marks` counted over the whole line, `buffer`, `missed`, `done`, `meaning`, `meaningLang`, `meaningDim`, `lines`.

- **Size:** `jp-test-sm` for every line, `space-3` between groups; below 640px `jp-cell`, `space-2`. The line breaks between groups only; every sentence of the table is one row at 360px.
- **Typing** as in a word: the caret, the buffer under it, typed kana `fur-dim`. The space is not a token: the caret goes over it by itself.
- **The reading** stands under each group (`mono-romaji`, `mono-small` below 640px, `fur-dim`), its place kept from the start. No group is wider in romaji than in kana, so nothing moves when it appears.
- **Under the line,** once it is typed: `recall what it means` / `вспомните, что это значит` (`meaningDim`), then in the same place the translation (`fur`) and at most three `lines` (`fur-dim`), each one row: the changed form, the note, the particle (decision 249). From 640px the card has room for them from the start.
- **A screen reader** reads the line as one text; the groups are for the eye.

**KanaParts** — `items`: `{ kana, tone }` (`dim` a part, `q` a part to read, `new` the kana being introduced), `{ op }` (`+`, `→` in `mono-counter`, `fur-dim`), `{ node }` (the origin kanji with `from 加` / `из 加` under it); `typing` and `buffer` (and `missed`) put the caret before the first kana; `ghost` (an introduction) or `reading` (a build once answered).
