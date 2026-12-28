# OptionCard

An option in a choice (`KanaTask kind="recognition"`): the number key and the kana. Four in one row in recognition and transfer; 2–4 in contrast, 2 in hiragana or katakana?, up to 9 in find the error. Picked with keys `1`–`4` (`1`–`2`, `1`–`9`) — from the number row and from the numeric keypad — with a click or a tap.

- `line-strong` border, `radius-sm`, no fill. Hover — `bg-hover`. Kana in `jp-test-sm`, the key in `Kbd`.
- Desktop: 112px tall, the key top left, the kana at the bottom. Below 640px: 56px tall (≥ `touch-min`), about 76px wide at 360, kana centred — four fit in one row above the on-screen keyboard.
- Under `pointer: coarse` the key numbers are not shown (a tap is the input); on desktop they stay. Keys `1`–`4` still work if a hardware keyboard is attached.
- `aria-label`: `2: ぬ`. The row is a `group` labelled `options` / `варианты`.

**States**

| state | when | look |
| --- | --- | --- |
| `idle` | before the answer | `fur` kana, `line-strong` border |
| `correct` | the chosen option is right | `fur` border and the `eye` mark; held 400ms, then the next task |
| `wrong` | the chosen option is wrong | `miss` with a `miss-dim` underline; its romaji in `miss` (211; below 640px the underline is under the romaji, 225) |
| `reveal` | the right option after a wrong choice | `fur` border and the `eye` mark; its romaji in `fur` (211; below 640px the mark on the top edge, 225) |
| `idle` + `disabled` | every option not chosen, after the answer | `fur-dim`, `line` border |

- After a wrong choice the next task waits for `Enter`, `Space` or a click; the key line shows `Kbd enter` + `next` / `дальше` (a `next` text button under `pointer: coarse`), the feedback lines under the card say what tells the kana apart (decision 160).

**P9 options** (decisions 168, 171, 172):

- `options.large` (contrast): as many columns as options, 136px tall, the kana 48px; below 640px 56px and 32px.
- `sub` (find the error): the romaji the kana wears under it (`mono-romaji`, `fur-dim`; `mono-small` below 640px); after the answer the odd card shows its wrong romaji struck in `miss` and the right one in `fur`. The card's mark sits under the romaji.
- `sub` (recognition, contrast, transfer; decision 211): a line under the kana kept from the start with a no-break space, so the card never grows. After a wrong choice it gives the romaji of the option picked (`miss`) and of the right one (`fur`), as `displayRomaji` spells them; after a right choice, and under the other options, it stays empty. Below 640px the romaji stands under the kana in the same card (`mono-small`, 2px from the bottom, centred), and the card keeps 56px (decision 225): the two marked cards lift their kana 8px, the `reveal` card's mark moves to the top edge (1px under the border) and the `wrong` card's underline goes under its romaji. One layout for every length, `あ a` to `きゃ kya`. The task's `options.romaji` sets this layout; the sentence for a screen reader stays as it was.
- `meaning` (the question of the word session, decision 226): the meaning in `ui-body` from the left beside its key, two cards in a row, at least 60px tall; below 640px 14px and 44px, 7px at the sides (decision 245), at most two lines. `wrong` underlines the text, `reveal` has the `eye` mark at the bottom left (below 640px at the top right).
- The answers of a sentence (`once more` / `ещё раз`, `got it` / `понятно`, decisions 257, 262) are two cards `meaning` in one row, always `idle`: nothing is right or wrong in them. `detail` says what follows, under the label (`ui-caption`, `fur-dim`); below 640px a screen reader alone hears it, and the text is centred. `show the translation` / `показать перевод` is one such card across the row with the key `enter` (`n="enter"`, decision 259).
- `caption` (decision 229): the name over the card, `you chose` / `вы выбрали`, `the right meaning` / `верное значение` (`ui-caption`, `fur-dim`). The two cards of the pair show no key (`n` left out).
- `text` (hiragana or katakana?): a word in `ui-heading` instead of a kana, 72px tall (56px below 640px).
- In the task's card the options are filled with `bg` (the card is `bg-raised`).
- Keys pressed before the next task appears are ignored (behaviour, not a visual state).
- No green, no praise for a correct answer: correctness reads from the `eye` mark.

**Choosing the options** (engine rule, recorded here so the previews follow it): one right kana and three others — at most one of the kana the user gave instead (め for ぬ), at most one visually similar kana, then kana from the same row (ね, の), then the rest of the track. An option never shares a spelling with the right one: じ / ぢ, ず / づ, お / を never appear together under `relaxed`.
