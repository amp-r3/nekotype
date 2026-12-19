# The learning home

Part of the [architecture description](README.md) of the current code. The home is the part of `pages/learn` shown while no session runs; the session is in [learn-session.md](learn-session.md).

## The page

- `pages/learn` is the learning screen: the home, the learning session and its summary, the placement test and its result, the reading session and its end (`ui/learn-page.tsx` switches between them; the hidden input field stays mounted through all of them, so "continue" can focus it inside its click).
- The home (`ui/home/home-screen.tsx`, P8, design decisions 140–145) is shown only while the learner is on it: when a session starts it unmounts and its page model stops, so nothing of the home runs during a session.

## The page model

- The page model is `createHomeModel(deps)` of `model/home.ts`; the real dependencies are wired in `home-screen.tsx`.
- `reason` is `reasonAt(now, track)` of the learn store, planned when the learn view or the track changes, when the tab becomes visible and on a timer of `REPLAN_MS` (60 s) through the injected `Scheduler`. It sets the signal only when the reason changed (same kind and numbers keep the old object), so a tick renders nothing.
- `canStart` is `ready && reason.kind !== 'none'`; `HomeScreen` checks it before it calls `onStart`, so neither a click nor Enter starts an empty session.
- `streak`, `first` (no answer yet), `asks` (ready, and the selected track has no kana introduced and no test) and `suggestKatakana` (hiragana selected, `view.suggestKatakana`, no katakana introduced) are derived from the view.
- The model asks `requestInsights(track)` for the outline, what got stronger and the forecast; they run in scheduler callbacks of the store ([entities](entities.md)), never in a render.
- `dispose()` ends the effect, the timer and the visibility listener.

## The initial chunk

These files of `ui/home/` are in the initial chunk; their words are in `lib/home-copy.ts`.

- `home-screen.tsx`: the track switch and the streak, and three bands from 640 px, the action and "since the last session" over the words over the path, in one column below, the words last.
  - The DOM follows the order at the width through `useMediaQuery('(min-width: 640px)')`, so `Tab` goes the way the eye does.
  - `.nk-home-page` fills the height of `main` and its two pseudo-elements share the free space 2 : 3.
  - The `Notice` has a reserved place.
- `home-action.tsx`: the sleeping `Cat` over the reason when there is nothing to do, the reason with its weak kana in a `lang="ja"` span, "continue" with `Kbd enter` hidden on a phone, the outline, the next review time, the katakana suggestion.
- `first-visit.tsx`: in the action's place while the model `asks`: the question, `start from zero`, which always starts a session even after a test that failed to load, `take the test`, which calls `requestPlacement`, and on the very first visit the cat and, for a guest on a host with sign-in, the line that offers it. The path is then a map, `HomePath map`, with no forecast line, and `.nk-home--first` gives the question the width.
- `continue` (or `start from zero`) takes the focus when the screen is ready; with nothing to do and the suggestion shown the suggestion's button does (a ref, not "the first button").

## The lazy panels

- `ui/home/panels/` is a chunk of its own with the dictionary part `home`, loaded by `home-loader.ts` when the home mounts, in parallel with the model, and on idle. The panels are out of the first chunk so that the home stays within the initial budget (D14); until they load their places are empty.
- `home-forecast.tsx`: one line under the path's title: a range, "about n" when low equals high, a rough-estimate note for the `model` and `habits` basis, no forecast, complete. A pending forecast keeps its height and has no `data-testid`, so the latency probe waits for the forecast itself. It counts from the word index the words of its row that the view's statistics cannot read yet.
- `home-path.tsx`: the blocks of `pathOf(view, track)` as the app's `Segmented` radiogroup, each option a node, the first kana over the name and the count, with the string label as its name, and the arrows drawn by `.nk-blocks` in `index.css`. Only the open block's rows are rendered, as columns of the table's slots (`PathRow.cells`, a gap an empty hidden place), with no caret, `aria-current="step"` on the current row.
- `home-since.tsx`: the kana of what got stronger as the chart's cells, in four groups; each opens `openKanaDetails`.
- `home-words.tsx`: the words the learner can read of the selected track, P12: `readableWords` of the index on the view's statistics. It waits for the first "since the last session" of the track.
- `home-suggest-words.tsx`: the words katakana opens, at the end of the suggestion, in `HomeAction`'s slot `suggestNote`.
- `read-offer.tsx`: `read words`, in the slot `readOffer`, which `HomeAction` mounts only with nothing to do, so only then are the indexes of the tracks with a kana introduced loaded. It shows from `WORDS_START` readable words of both.
- The panels that need the word index read it through `ui/use-word-index.ts`, which the summary uses too. The word tiles and `and N more` are `ui/word-buttons.tsx`.

## The tests

- `home-states.test.tsx` draws every state of the home from plain props (the reason per kind, the outline, nothing to do, the suggestion, the forecast, the path, since the last session, in both languages).
- `model/home.test.ts` tests the page model with fake signals and a held scheduler, `learn-page*.test.tsx` the page on the real store.
- `e2e/home.spec.ts` tests the home by keyboard, `e2e/home-cost.spec.ts` the budget of 300 ms (a report until P14, ADR 135).
