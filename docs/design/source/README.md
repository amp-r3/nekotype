Nekotype teaches hiragana and katakana from zero, one kana at a time, and then the frequent words that are written in them. Its symbol is a white fluffy cat with blue eyes, and the palette comes from her: the fur is the text, the eyes are the only accent, the night around her is the background.

This book holds the rules that a picture of the app does not show. The rest has a place of its own:

- **the values** of colours, sizes and durations, each with its use: `tokens.json`;
- **how a screen or a component looks:** its card, a snapshot of the running app. The guide beside a component says when to use it and what not to do with it;
- **what a screen does, says and answers to a key:** the specification, `docs/spec/` in the repository, which wins over this book.

## Principles

1. **The kana is the hero.** On any screen with kana, the largest and most contrasting element is the kana of the task; in a task by ear, which cannot show it, the button that plays it. During a task the screen holds only what the task needs: no navigation, no footer.
2. **One accent.** `eye` marks "where you are now": the caret, the romaji buffer, the current tick, the selected item, the open page, the current row of the path, focus, the revealed romaji, and the mark of a mastered kana. It never fills an area larger than the knob of a switch.
3. **Structure through spacing.** Blocks are separated by space, not by cards, borders or fills. A line appears only where groups would otherwise run together, as the rows of a table do. What has a surface, as an exception: a field, a dialog, the task of a session, and the box of the sentences that were not clear.
4. **Nothing without a function.** Every element shows a state or performs an action. Progress shows as state, not as words: a right answer is not praised, a new kana is not celebrated, a result is not judged by colour.

## Tone and copy

- The interface is in English and Russian, and every string has both, the ones only a screen reader hears included. Examples here come in pairs: `continue` / `продолжить`.
- Lower case in buttons, segments, navigation and the labels of figures, in both languages: `answer time` / `время ответа`. The title of a page takes a capital: `Profile` / `Профиль`. So does a sentence that explains something. The end of a session is titled as a label: `session summary` / `итог сессии`.
- Calm and short. No exclamation marks, no praise, no emoji: `No answers yet` / `Ответов пока нет`, `the task started over: the tab was hidden` / `задание заново: вкладка была скрыта`.
- A description addresses the learner politely (Russian `вы`); a label is impersonal.
- An error says what happened and what to do next: `failed to load. check the connection and try again.` / `не удалось загрузить. проверьте соединение.` A disabled control says why it is disabled, in words near it.
- An action is named by what it does, not by `OK`: `delete forever`, `go home`. A button that starts something names the thing: `learn words` / `учить слова`.
- Russian strings are 20–30% longer, so no width is fixed to fit a text: only padding is.
- Quotes are « » in Russian and " in English.
- A key is always a `Kbd`, in lower case, and the key that takes a screen further is shown on it.

## Colour

One theme, dark. Every colour is a token, and a page defines none of its own, so that a theme can be added without changing the structure.

- **Layers** differ by the lightness of the background: `bg` (the page) → `bg-raised` (a field, a dialog, the card of a task) → `bg-hover`. `scrim` lies under a dialog. A field inside a dialog or a card is `bg`, or it would vanish.
- **Lines:** `line` divides and carries no meaning; `line-strong` is the edge of a control, at least 3:1.
- **Text:** `fur` is what is read now, `fur-dim` what stands beside it, `untyped` a ghost hint and only from 24px, `fur-faint` what is disabled or locked. `fur-faint` is under the threshold of contrast on purpose: what cannot be used must not look as if it could.
- **`miss`** is an error or a blocked action, and nothing else; `miss-dim` is its underline and border, never a text. There is no green in the system.
- **Hover** goes one step lighter. **Focus** is a solid outline of `stroke-mark` in `focus`, with a 2px offset.
- **Never colour alone.** A state has a shape, a line or a word beside its colour, and every value on a chart or a map is in its tooltip and its accessible name.

In a task:

| What                                                | Colour                                                           |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| the kana asked                                      | `fur`, never dimmed: it is the question                          |
| a kana already typed in a word, a run or a sentence | `fur-dim`: the question is what is left                          |
| a kana already typed in a row of the placement test | `fur`: the row stays readable                                    |
| the caret and the buffer                            | `eye`                                                            |
| a rejected key                                      | `miss` with a `miss-dim` underline, while it is shown            |
| the romaji revealed on request                      | `eye`                                                            |
| a wrong answer                                      | the learner's kana in `miss`, the right one in `fur`             |
| the right option after a wrong choice               | a `fur` border and the `eye` mark                                |
| the ticks of the session line                       | done `fur-dim`, current `eye`, ahead `line-strong`, wrong `miss` |

A kana has the same four states everywhere: in the table, on the home, in the summary and in the card of a word.

| State    | Marker                                          |
| -------- | ----------------------------------------------- |
| locked   | no border, no fill, `fur-faint`                 |
| learning | a `line-strong` border                          |
| learned  | a `heat-fur-3` fill                             |
| mastered | a `heat-fur-4` fill and the `eye` mark under it |

A review that is due is a mark over learned or mastered, not a fifth state: a folded corner in the ink of the cell. It is neither `eye`, which is "where you are now", nor `miss`, which is an error.

The full scale, `heat-fur-1` to `heat-fur-5`, belongs to `/progress`.

## Typography

Three families, set as tokens, so a font changes in one place. The files are subsets made by the project; no font comes from a CDN.

- **`jp`, Noto Sans JP 400:** every kana. A kana inside a line of interface text is set in it too, with `lang="ja"`.
- **`mono`, JetBrains Mono 400 and 500:** everything that is typed or counted: romaji, numbers, keys, axes.
- **`ui`, Golos Text 400 and 500:** everything else. No other weights.

One large number or prompt per screen. A kana of two characters takes a smaller style, so that it fits the cell of one.

**Glyphs.** The subsets hold Latin, Cyrillic, the kana the content uses and the few signs listed in `apps/web/scripts/subset-fonts.mjs`. A character outside them falls back to a font of the system and looks foreign, so an interface string has no `↑ ↓ ✓ ≤ ≥ ±` and no curly quotes. A new glyph is added to that script in the pull request that first uses it.

## Grid, spacing, shapes

- A step of 4px. Between the blocks of a screen `space-12`, `space-8` on a phone; a title and what it names are closer to each other than to the next block.
- One centred column: up to `layout-max` for a page, up to 640px for a task and for a column of settings.
- The width of a block comes from the screen, never from the data: a history of three weeks stands in the same frame as one of half a year.
- **Nothing moves when a state changes.** A place that may be filled later (a notice, a buffer, a reading, the romaji under an option) is kept from the start.
- **A phone** is what is narrower than `bp-narrow`: the `*-sm` styles, one column, a control under its text. A session is drawn for 360px of width and the 280px that stay above the on-screen keyboard, and every state of it fits.
- **A touch screen** (`pointer: coarse`) has targets of at least `touch-min`. A key it does not have is replaced by a button, not shown.
- Radii are 2, 4 and 6px, never more. Lines are 1px, and 2px for a mark: the caret, the selected item, a mastered kana, a tick, focus. The caret and the mark of a selection are one shape, and that is the signature of the system.
- No shadows.

## Motion

Short and without a bounce, never longer than `dur-reveal`. Only `transform` and `opacity` animate; a colour changes at once on the way of a keystroke.

- **What moves:** the caret to the next letter of an introduction, the flash of the caret on a rejected key, the card of the next task (from the right), a dialog as it opens, hover and focus, the dimming of a task when the window loses focus.
- **What does not:** a loading text, a caret that waits, a chart, anything on the home.
- The pause after a right answer is a hold, not an animation.
- **Strokes** are the one exception to `transform` and `opacity`: they are drawn at the speed of a pen, one after another, because the drawing is what they teach. Never on the way of a keystroke.
- **Under `prefers-reduced-motion`** nothing moves. The flash of a rejected key becomes a change of colour, and strokes stand complete until the learner asks to see them drawn.

## Cat

One style, `geometry`: the logo, the favicon and the illustrations. She stands where the learner is not at work:

- `sleep`: an empty screen, and the home with nothing to do;
- `neutral`: the very first visit, a page not found, the screens before the round, before the sentences and before the placement test, and the question about a sentence;
- `content`, with closed smiling eyes: the screen before the closing word;
- `grumpy` is drawn and waits for a place, an error or a failure.

She is not beside a kana that is being typed or chosen, not on the home in any other state, not on `/about` and not in a summary. She does not move, does not speak and does not comment on a result. Her eyes are the only spot of colour in the drawing.

## Prohibitions

- Japanese decoration: sakura, torii, Fuji, waves, the red circle, maneki-neko, paper textures, kanji as ornament. The one kanji of the interface is the origin of a katakana, drawn from its strokes.
- Gradients, glass, glow, shadows, sparkles, emoji, hero blocks, confetti, shimmering skeletons, pulsing loaders.
- Cards for the sake of cards.
- A second accent, green for "correct", praise, a celebration.
- A clock, a countdown, a speed or a score during a task.
- An element that does nothing, a switch without an effect included.

## Iconography

Everything is text: navigation and actions are words, keys are `Kbd`, the arrow between two blocks of the path and the `✕` of a dialog are characters. An icon stands next to a label, with two exceptions, where a word would compete with the task. The switch of the sound in the session line is a speaker alone, and it says its state in words under the pointer and to a screen reader. `listen again` beside the romaji of a new kana is a speaker with its key, `space`, and alone on a touch screen; its name is for a screen reader. In a task by ear that speaker is the large button in the place of the kana, and after a wrong choice a small one stands on each of the two cards that play. There are four, `reset`, `play` (the drawing of the strokes), `sound` (`listen`, `listen again`, a voice) and `sound off`, the same speaker crossed: linear SVG on a grid of 24, a stroke of 2 with round caps, the colour of the text, drawn at `space-4`. A new one follows the same rules.
