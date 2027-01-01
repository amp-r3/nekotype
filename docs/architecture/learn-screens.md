# The learning screens: the home and the session

Part of the [architecture description](README.md) of the current code. What `pages/learn` shows: the home, a session and its summary. The core that drives a session is in [learn-session.md](learn-session.md).

## The home

### The page

- `pages/learn` is the learning screen: the home, the learning session and its summary, the word session and its end, the placement test and its result, the reading session and its end (`ui/learn-page.tsx` switches between them; the hidden input field stays mounted through all of them, so "continue" and `learn words` can focus it inside their click).
- The home (`ui/home/home-screen.tsx`, P8, design decisions 140–145) is shown only while the learner is on it: when a session starts it unmounts and its page model stops, so nothing of the home runs during a session.

### The page model

- The page model is `createHomeModel(deps)` of `model/home.ts`; the real dependencies are wired in `home-screen.tsx`.
- `reason` is `reasonAt(now, track)` of the learn store, planned when the learn view or the track changes, when the tab becomes visible and on a timer of `REPLAN_MS` (60 s) through the injected `Scheduler`. It sets the signal only when the reason changed (same kind and numbers keep the old object), so a tick renders nothing.
- `canStart` is `ready && reason.kind !== 'none'`; `HomeScreen` checks it before it calls `onStart`, so neither a click nor Enter starts an empty session.
- `streak`, `first` (no answer yet), `asks` (ready, and the selected track has no kana introduced and no test) and `suggestKatakana` (hiragana selected, `view.suggestKatakana`, no katakana introduced) are derived from the view.
- The model asks `requestInsights(track)` for the outline, what got stronger and the forecast; they run in scheduler callbacks of the store ([entities](entities.md)), never in a render.
- `refreshWords` is called with each re-plan of the timer and of the tab, so the words follow the same moment.
- `dispose()` ends the effect, the timer and the visibility listener.

### The words of the set

- `createWordsNow(deps)` of `model/words-now.ts` (P13 PR 10) gives `now`, the `WordsNow` of the selected track (`loading`, `failed`, `none`, `due` with the two numbers, `done` with the day of the next check), and `held`, the texts the tiles leave out (`heldTexts` of the model; null until the set is in, empty after a failure). It works them out from `wordOutline` on the live state and the set, at a publish of the view, a change of the track and `refresh()`; the same result keeps its object.
- It is in the chunk of the panels (`homeWordsNow`), so `HomeScreen` creates it when they come and reads `loading` until then. Panels that fail to load read as `failed`, and `retry` asks for them again; else it is `retry()` of the model, which loads the set again.
- `HomeScreen` works out the main action from the reason and `WordsNow` in one place (`main`) and gives it the focus when it changes, unless the focus is in another part of the page.

### The initial chunk

These files of `ui/home/` are in the initial chunk; their words are in `lib/home-copy.ts`.

- `home-screen.tsx`: the track switch and the streak, and three bands from 640 px, the action and "since the last session" over the words over the path, in one column below, the words last.
  - The DOM follows the order at the width through `useMediaQuery('(min-width: 640px)')`, so `Tab` goes the way the eye does.
  - `.nk-home-page` fills the height of `main` and its two pseudo-elements share the free space 2 : 3.
  - The `Notice` has a reserved place.
- `home-action.tsx`: the sleeping `Cat` over the reason when there is nothing to do, the reason with its weak kana in a `lang="ja"` span, "continue" with `Kbd enter` hidden on a phone, the outline, the next review time, the katakana suggestion.
- `first-visit.tsx`: in the action's place while the model `asks`: the question, `start from zero`, which always starts a session even after a test that failed to load, `take the test`, which calls `requestPlacement`, and on the very first visit the cat and, for a guest on a host with sign-in, the line that offers it. The path is then a map, `HomePath map`, with no forecast line, and `.nk-home--first` gives the question the width.
- `continue` (or `start from zero`) takes the focus when the screen is ready; with nothing for the kana `learn words` does, else the button of the suggestion when it is shown (a ref, not "the first button").

### The lazy panels

- `ui/home/panels/` is a chunk of its own with the dictionary part `home`, loaded by `home-loader.ts` when the home mounts, in parallel with the model, and on idle. The panels are out of the first chunk so that the home stays within the initial budget (D14); until they load their places are empty.
- `home-forecast.tsx`: one line under the path's title: a range, "about n" when low equals high, a rough-estimate note for the `model` and `habits` basis, no forecast, complete. A pending forecast keeps its height and has no `data-testid`, so the latency probe waits for the forecast itself. It counts from the word index the words of its row that the view's statistics cannot read yet.
- `home-path.tsx`: the blocks of `pathOf(view, track)` as the app's `Segmented` radiogroup, each option a node, the first kana over the name and the count, with the string label as its name, and the arrows drawn by `.nk-blocks` in `index.css`. Only the open block's rows are rendered, as columns of the table's slots (`PathRow.cells`, a gap an empty hidden place), with no caret, `aria-current="step"` on the current row.
- `home-since.tsx`: the kana of what got stronger as the chart's cells, in four groups; each opens `openKanaDetails`.
- `learn-words.tsx`: `LearnWords`, the row under `continue`, in the slot `wordsRow` of `HomeAction` and `words` of `FirstVisit`; `WordsFirst`, the whole action when only words wait, in the slot `wordsFirst`. Their numbers are written by `lib/words-copy.ts`.
- `home-words.tsx`: the words the learner can read of the selected track, P12: `readableWords` of the index on the view's statistics; the tiles leave out `held`. It waits for the first "since the last session" of the track.
- `home-suggest-words.tsx`: the words katakana opens and how many of them are of the set (the set through `useWordSet`; without it the first number alone), at the end of the suggestion, in `HomeAction`'s slot `suggestNote`.
- `read-offer.tsx`: `read`, in the slot `readOffer`, which `HomeAction` mounts only with nothing to do, so only then are the indexes of the tracks with a kana introduced loaded. It shows from `WORDS_START` readable words of both, without those `heldNow` (`lib/held-words.ts`) leaves to the word session. Once it stands it calls `prefetchReading()` of the session runtime.
- The panels that need the word index read it through `ui/use-word-index.ts`, which the summary uses too. The word tiles and `and N more` are `ui/word-buttons.tsx`.

### The tests

- `home-states.test.tsx` draws every state of the home from plain props (the reason per kind, the outline, nothing to do, the suggestion, the forecast, the path, since the last session, in both languages).
- `home-learn.test.tsx` draws the home for every pair of the reason and `WordsNow`, with both models given: what stands, what Enter starts, where the focus is.
- `model/home.test.ts` tests the page model with fake signals and a held scheduler, `model/words-now.test.ts` the words on a real store, `learn-page*.test.tsx` the page on the real store.
- `e2e/words.spec.ts` takes a word session from the home and back by keyboard alone, and offline; `e2e/home.spec.ts` tests the home by keyboard, `e2e/home-cost.spec.ts` the budget of 300 ms (a report until P14, ADR 135).

## The session screen

- `KanaTask` draws a tick per task under the session line (P8, design decision 149; P9, design decision 162): `session.misses` (a signal of the 0-based numbers of the tasks with a `wrong` verdict; a slip keeps its tick) turns them, and in the round its ticks follow after a gap, turned by `session.roundMisses`; both grow in the deferred record callback, with the rest of what the answer shows, so a keystroke renders nothing and an answer at most once.
- The round's screen is a `KanaTask` of kind `break`: the session line `round · 3 kana` (`progress`), and as its `stage` the cat (`neutral`), the title, the round's kana, one line and `start` (`Kbd enter`, hidden below 640px), which goes on as Enter does. With sentences it is another ([learn-reading.md](learn-reading.md#the-round-and-the-end-with-sentences)).
- `forecastBefore` is read in `start()` before `store.startSession()`, which drops the insights request; the session never calls `requestInsights`.

## The task frame

- `KanaTask` draws the frame (design decisions 159–162, P9 PR 7): the session line (`barEnd` stands in it before `leave`: the `SoundSwitch` of `ui/session-sound.tsx`, which reads `soundOn` itself, so a press renders nothing else; `listen` is the speaker of an introduction, `shared/ui/listen-again.tsx`, which `KanaParts` draws in a stage of parts, hidden through a signal while the switch is off), the ticks (the round's in their own group after a gap), the task on a card (a caption whose line is held when empty, the stage, the options), the feedback lines (`role="status"`), the notice line and the key line.
- The card is keyed by whether it is a break, `session.n` and `session.round.n`, so each task is a new element that slides in (not under reduced motion) while an answer keeps it, also when its screens are of other kinds (an error in a word: a `recall`, then a `word`); the controller is rebuilt when the kind, the prompt, one of the numbers or `step` changes (under one number a sentence is typed, then answered; its recall keeps the controller of the typing).
- `options.answers` draws the cards of a sentence, one at its recall and two at its answer, as the options of a task that stays a `word` (design decisions 257, 259). `question` is the line over them and the name of their group; without it, at the recall, the line stands empty and hidden from a screen reader, so the cards keep their place.
- `foot` is the whole key line in place of the hints, the promise and `footEnd`: `report a problem` under the two answers. At the recall, `options.answers` with no `foot`, the key line has nothing but the promise, below 640px.
- `answered`, `compare`, `feedback`, `promise`, `held`, `footEnd`, `progress`, `stage`, `onNext` and the kinds `word` and `break` are built and tested by their props. The session passes an introduction's caption and row (`TaskView.row`, worked out by the typed mechanic, so the screen reads no learn view), a held answer's `answered`, `compare`, `feedback`, `promise`, `held` and `onNext`, and the round's screen as a `break` (PR 15).
- A recall's comparison is drawn in new elements, so the classes the controller wrote do not carry over; for a `break`, and a `word` without tokens, the controller leaves any caret where the markup put it (a stream's it moves, below).

## The word and parts stages

- `shared/ui/kana-word.tsx` (a word, a fluency run, a rule's example) and `kana-parts.tsx` (a build and its introduction, a transfer's introduction) are static stages for `KanaTask`'s `stage` (design decisions 163, 166, 169, 170, 173, P9 PR 8).
- The session draws `KanaWord` from PR 17, through `ui/session-word.tsx`, which gives `KanaTask` the props of a word's screens and of a rule introduction. Its `lines` stand under the meaning of the answered word: how a particle is read (`particleLine` of `ui/session-text.tsx`, design decision 252), and the live region says them after the meaning.
- **The controller of a stream.** In a task of kind `word`, `KanaWord` renders the caret and the buffer once, in token 0. The controller measures each `data-task-token` where it measures the rest (creation, resize, fonts), and `setToken(index)` moves both by transform, to the token's offset from token 0 (a run wraps, so both axes), and sets `is-typed` on the tokens before it. The token count as the index puts the caret after the last one, and `reset` returns to token 0.
- No node moves, so a render of the task while it is typed keeps what the controller wrote; the answered word (`done`) is drawn in new elements, so no `is-typed` stays.
- A rule's example is an `introduction`: it has no token caret, and `type(n)` moves the hint's.
- A build has no tokens: its caret stays in the first kana and the controller writes only the buffer.

## The choices

- Contrast, hiragana or katakana? and find the error are `KanaTask kind="recognition"` with their own caption (design decisions 168, 171, 172, P9 PR 18), and `taskKind` of `ui/session-screen.tsx` maps them.
- `KanaTask` gains `promptKana` (a kana as the prompt) and `options` (`count` 2 or 3, `large`, `find`: the classes of the options' grid); `OptionCard` gains `text` (a word in the heading face) and `sub` (the romaji under a kana).
- A task by ear is a recognition with a stage of its own ([learn-sound.md](learn-sound.md#a-task-by-ear)).
- A `Choice` is the position picked and the right one (`index`, `right`, `correct`), so a word that holds a kana twice has two cards of it and a script has two; the cards take their states from it.
- The keys 1–9 reach `choose(index)`, which ignores a position the task has no card for.
- A task's own line (a script, find the error) is a `TaskLine` of `lib/feedback.ts`, values only; the screen holds the strings.
- Find the error lays its cards in the grid of the reference, four to a row on a desktop (five below 640px): a word of more than four kana takes a second row.

## Build and transfer

- A build is a recall to the parts of its kana (design decisions 169, 170, P9 PR 19). `model/typed.ts` runs it with `recallRun(key, ctx, 'build')`, the event is `build`, and its `Judged` has `built`, which the core turns into the signal `session.built` in the one render of the answer. The screen draws `KanaTask kind="word"` with `KanaParts` as its stage (`ui/session-parts.tsx`: the parts with the caret, then dim with `→`, the kana and its reading), so the keystrokes of a build render nothing.
- The parts are `lib/parts.ts` (`partsOfKana`: the base and the spacing mark U+309B or U+309C, or the characters of a yōon).
- A transfer is a pick like a recognition of katakana (`model/choice.ts`, event `transfer`, `transferError` of `lib/feedback.ts` for its line).
- The introductions of both are the plan's `introduction` with `via`: the view carries the parts, or the hiragana and the origin kanji with its glyph.
- The origins (`origins.json` of `entities/prompt`, `loadOrigins`) and the table of `originOf` (`lib/origins.ts`, a chunk of its own) are loaded by `openSession` only for the katakana track, and a failure of either leaves the pair without its kanji; the session's loader links `shared/ui/strokes.css` beside `session.css`.

## The word session

- The states of a word session (P13 PR 8, design decisions 226–232) are props of the same `KanaTask`, made in `ui/session-meaning.tsx`, a part of the session runtime. `session.ofWords` gives the name of the line and `session.kind: 'words'`, whose class sets the heights below 640px.
- **A word:** `wordProps` gives the caption (`new word`, or `word` with `quietCaption` for a check) and hands the screens `new`, `later` and `meaning` to `setWordProps`. The screen `new` has `second`, the action of the key `1`, beside `next`, which reads `show the meaning`.
- **The question** is a `recognition` with `options.meaning` and the word as its `stage`. `MeaningCards` draws four cards, or after a wrong one the chosen and the right one under their names (`OptionCard`'s `caption`). `I don't know` turns the task into a `word` with its meaning, and `answered` stays null: nothing is red.
- **The lines under the card** are `meaningLines`: the pair as a sentence (`sr-only`), the hint in the language of the interface and, after a wrong meaning, the lines of the particles, which otherwise stand under the meaning. The polite live region says the rest (`wordSentence`): the reading with the meaning, with the two actions, or with `the meaning comes later`.
- **The round's screen** is `wordsBreakProps`: the title by what comes back, the unit of the line (kana, words or tasks), and the list. `roundListSize` works out its size for both widths from the number of characters, so a resize renders nothing.
- **The end page** (P13 PR 9, design decisions 233, 234) is `ui/session-words-end.tsx`, in the chunk `session-words`, which draws the `WordsEnd` of the signal `words`. `LearnPage` gets it by `wordsEndScreen()` of the runtime, which holds it once `loadWords` has brought the chunk, so it is there before a word session starts. The error tiles are its own; the new and learned words are `WordTiles`.

## A held answer

- `session.feedback` (null, or the `Feedback` of a task answered wrong) and a wrong `choice` set `KanaTask`'s `answered="wrong"` and `held` (design decision 160): the key line reads `enter next` (a `next` button under `pointer: coarse`) and the notice line is hidden.
- A recall compares in the stage (`compare`); the lines under the card are the pair as a sentence (`sr-only`) and the difference of a similar pair (its key built with `displayRomaji`, shown only when the `session` part holds it), with the kana in `jp-inline` spans.
- The promise is `session.promise`, plural by the number of kana.
- The screen writes a dictionary string's `{name}` placeholders as elements (`rich`), so a kana is in the Japanese face and the learner's answer in `miss`.
- A click anywhere goes on; a button acts for itself and gives the field the focus back.

## The summary

- The model `model/summary.ts` (P8, design decision 148; `createSummaryModel`, wired in `session-runtime.tsx`, owned by `LearnPage` while the summary shows) asks `requestInsights(track)` on creation and at every publish of the learn view, plans `reason` again at the same moments, and gives `change` (the forecast of the same version and track, else pending), `canStart` and `words` (P13, design decision 236: the `now` of a `createWordsNow` of its own, on the store and set the home reads, disposed with the summary's model). `refresh`, which `SummaryScreen` calls when the page is visible again, plans both again.
- `ui/summary-screen.tsx` (the actions: `learn words` with its numbers while words are waiting and the panel, which brings their strings, is in; else `continue`, or `home` as the primary action with nothing to do; Enter is the primary action) is in the session runtime chunk.
- `ui/summary-panel.tsx` and `summary-forecast.tsx` are the lazy chunk with the dictionary part `home`. The panel joins the ordered `mixups` of the summary into one line a pair.
- `ui/kana-buttons.tsx` (the cell button and the bare kana button, which open `openKanaDetails`) is shared with `home-since.tsx`.

### The new words

- `SessionSummary.stats` keeps the statistics `before` and `after` the session (P12 PR 7, design decision 199), and `summaryWords(indexes, before, after)` of `lib/summary-words.ts` gives the words readable in the second and not in the first.
- The panel loads the index of the session's track, and the other track's only when `mayOpenWords` finds a kana of it, or a rule, introduced in the session.
- `ui/summary-panel-words.tsx` draws the new words by track with `ui/word-buttons.tsx`; `summary-forecast.tsx` names the words of an opened row through `shownCount`.
- The test result counts the readable words of its track from the index, which it imports dynamically.
