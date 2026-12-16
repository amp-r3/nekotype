# Mnemonic

The memory aid for a kana's shape (decisions 185, 186): one or two lines that tie the shape to the sound. The text comes from the `mnemonics` part of the dictionary in the learner's language (at most 80 characters); the component only sets it.

**The consumer provides:** `text`; `className`.

- `ui-body`, `fur-dim`, centred, at most 52 characters a line, balanced; in the kana details aligned left, at the column's width; 14px below 640px, 12px inside a task's feedback below 640px. No caption in a session; the kana details put `how to remember` / `как запомнить` (`ui-caption`) over it.
- A kana inside the text (`あ`–`ヿ`) is set in its own font (`jp-inline`, `lang="ja"`) and `fur`, so the kana a text names stands out from the words around it.
- **Where:** an introduction's notice line (`KanaTask noticeLines={2}`), from the moment the introduction is shown; the notice line of a recall, a build, a word and a run after `Esc`, until the caret leaves the kana or the answer ends (decision 210; a merged っX has the mnemonic of X); the held error of a typed kana whose keys named no kana or that was revealed, under the compare; the kana details, right of the stroke order (`StrokeOrder aside`).
- **Never:** with a similar pair's line (an error that named another kana shows the pair instead), on a rule introduction or a reveal of っ and ー, on a row of the test, while its part has not loaded. Nothing waits for it: until the part has loaded, or after it failed, the place stays empty at its height.
