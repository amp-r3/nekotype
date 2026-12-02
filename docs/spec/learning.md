# Learning

Learning is the core of the product ([ADR 058](../adr/058-learning-first.md)): it teaches hiragana and katakana from zero on `/`. A knowledge model ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md)) decides what each task of a session is: it introduces new kana, brings learning kana back after a few minutes and reviews learned kana before they are forgotten. A session mixes recall and recognition tasks. Learning uses the input engine and a romaji buffer of its own, with a session and no timer. Answer time, errors, grades and the streak are defined in [Metrics](metrics.md#learning-metrics); the data model is in [Metrics](metrics.md#data-model).

## Tracks

- Hiragana and katakana are separate tracks, each with items of its own (A7, amended by [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md)): an answer in one does not change the memory of the other. Either can be started at any time. `settings.learn.track` selects the track shown on `/` and the one new kana come from; a session reviews the due kana of both tracks ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), point 5).
- The model suggests katakana once the 46 basic hiragana are learned. In P7 the suggestion is a value of the model (`suggestKatakana`) that nothing shows yet; P8 shows it.
- A track's kana are the entries of the selectable rows of the kana table (`allKanaRows` in `packages/engine`), in table order, which is also the order of introduction: the basic rows (vowels, k, s, t, n, h, m, y, r, w_n), the dakuten and handakuten rows (g, z, d, b, p), the yōon rows (ky, sh, ch, ny, hy, my, ry, gy, j, by, py) and, in katakana only, the extended rows (ext_fa, ext_va, ext_wi, ext_ti, ext_che). Hiragana has 104 kana, katakana 125.
- っ, ー, small kana, ゐ and ゑ are not learned: they belong to no selectable row (see "Tokens" in [Input engine rules](engine.md)).

## Unlocking

- The planner introduces a new kana when fewer than `LEARN_MAX` = 5 kana are learning (fewer under pressure, see "Memory"; [ADR 109](../adr/109-five-kana-learning-at-once.md)) and every kana it is built from is learned, so a first session introduces the five vowels. It takes the first such kana of the selected track in track order; once both tracks have an introduced kana, it takes the first of the other track when that track is more than `TRACK_LAG` = 10 introduced kana behind. Nothing is unlocked in advance: a kana the planner has not introduced is locked.
- **Dependencies** are derived from the kana table, not listed by hand:
  - a kana with a dakuten or handakuten depends on its base kana, found by Unicode canonical decomposition: が → か, ぱ → は, ヴ → ウ;
  - a kana of two characters (yōon, extended katakana) depends on the full-size form of each character: きゃ → き, や; ファ → フ, ア; ヴァ → ヴ, ア.

  In the current table this changes the order in one row: ヴァ and ヴィ come before ヴ in `ext_va`, so ヴ is introduced first and they follow once it is learned.

- An introduced kana never goes back to locked: a kana that is forgotten returns to learning and is trained again.

## Learning session

"Continue" starts a learning session. It is always available. There is one kind of session: reviews, learning steps and introductions mix in it ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), point 2).

- A session has `SESSION_TASKS` = 30 tasks, then the round (see "The session plan"), and ends early, with its round and its summary, when the planner has nothing to offer. The session writes a `start` event when it begins and an `end` event after the round, when it reaches its summary; leaving it early, during the round too, writes no `end`.
- **The session plan chooses each task when it is shown** (see "The session plan"); the kana of a task come from the planner, which works from the model's state: the due kana with the lowest predicted recall (a recall); a learning kana whose step has passed, the one waiting longest first; an introduction; a learning kana whose step has not passed. The kana of the previous task is left out when another is available. A task on a learning kana is a recognition task with probability `RECOGNITION_SHARE` = 0.25 and a recall task otherwise; a review is always recall. Random choices use the injected `Rng`, so a session is reproducible in tests.
- **Introduction.** The kana and its displayed romaji (see "Displayed romaji") are shown large; the user types that romaji once with a ghost hint. Only the shown spelling is accepted: another spelling of the kana is a rejected key, which flashes the caret and is not recorded (ADR 062). An introduction is not an answer: nothing is timed and errors are not recorded. It is an `intro` event of the log and puts the kana in learning.
- **Recall.** The kana is shown; the user types its romaji in the learning strictness (`settings.learn.strictness`, relaxed by default), with the romaji buffer next to the kana. A rejected key flashes the caret; Esc shows the displayed romaji, and on a touch screen, which has no Esc, a "Show the romaji" button does the same; either counts as an error. The answer ends when the kana is typed in full. The wrong answer given is the kana that the typed romaji matched: the accepted prefix plus the first rejected key, when that is exactly one spelling of exactly one kana of the track in the strictness; otherwise none (Esc alone gives none).
- **Recognition.** The displayed romaji is shown; the user picks the kana from 4 numbered options by click, tap or keys 1–4. A wrong choice is recorded as the wrong answer given and reveals the right option. The time from showing the task to the choice is recorded.
- **Recording is deferred.** The key handler of a task finishes its view (the buffer, the caret, the sound) and does nothing else; the record is made by a timer a moment later, before the next task is chosen. It gives the answer's verdict ([Metrics](metrics.md#learning-metrics)), and with it what the screen shows: the pause, or the held answer and its feedback. No fold, grade, verdict or IndexedDB call runs in a keystroke handler ([Frontend](frontend.md#hot-path-d16)). An answer recorded is in the log whatever the learner does next, including leaving the session.
- **After an answer** (decision 160) a right answer and a slip (one rejected key that named no kana, and no reveal: verdict `slip`) stay on screen for `ANSWER_PAUSE_MS` = 400 and the next task follows; a slip looks right: the caret flashed, nothing else. A task with a `wrong` verdict and a wrong choice are held: the card's border turns `miss-dim` and the task waits for Enter, Space, a click or `next`. Keys pressed before the next task is shown are ignored.
- **Feedback that teaches** (a held answer, decision 160):
  - a recall answered wrong compares in the stage: the right kana in its place with its romaji under it, and, when the typed romaji named a kana, that kana on its left, smaller, in `miss`, under `you typed` / `вы ввели`; after Esc or keys that named no kana, the right kana and its romaji alone. A choice keeps the marks of its options;
  - for a screen reader the pair is also a sentence in the status line: `me is め · this is ぬ nu` / `me — это め · а здесь ぬ nu` (after Esc `this is ぬ nu` / `здесь ぬ nu`), and for a choice `め is me · nu is ぬ` / `め — это me · nu — это ぬ`;
  - when the two kana are a pair of the table of similar kana, a line under the card says how they differ (one line per pair, the `session` part of the dictionary, en and ru);
  - the promise names the kana the round will bring back: `ぬ comes back at the end of the session` / `ぬ вернётся в конце сессии` (several kana, in a word or a run: `ぬ, め come back …` / `ぬ, め вернутся …`), while the kana is among the first `ROUND_MAX` kana answered wrong in the session; none in the round. Below 640px it stands in the key line, left of `next`.
- **Displayed romaji.** Wherever learning shows a kana's romaji (the introduction, the recognition prompt, the romaji revealed by Esc, the chart's tooltip and details), it is `canonicalFor`, except ん and ン, shown as `n`: one `n` completes them at the end of a task, so `nn` would teach a keystroke the learner does not need (ADR 062). Recall accepts every spelling of the learning strictness.
- **Screen.** Every task is drawn by the design system's `KanaTask` ([Frontend](frontend.md#hot-path-d16), ADR 059): a session line with the progress (`learning · 7 of 30`; in the round `round · 1 of 3` / `повтор · 1 из 3`) and "Leave session", under it a row of ticks, one per task (done, the current one, the rest; a task with a `wrong` verdict is `miss`, a slip is not; the tick turns when the answer is recorded, never on a keystroke; the round's ticks follow after a gap once it starts, decision 162), the task on a card (over the prompt a caption naming its kind: a recall has none, but its line is held; an introduction names the kana's row and shows it), one reserved notice line and a line of key hints. The strings P9 adds to the session and the styles of its tasks load with the session's code, not with the first load ([Frontend](frontend.md#loading)). There is no timer, and the answer time is not shown. The navigation and the footer are not rendered during a session; "Leave session" returns to the home without a confirmation. A session that ends early ends with ticks left.
- **The round's screen** (decision 162) comes before the round's first task: the session line `round · 3 kana` / `повтор · 3 каны`, the cat, `once more: the kana you missed` / `ещё раз: каны с ошибками`, the round's kana, `each comes back once, then the summary` / `каждая — один раз, потом итог` and `start` / `начать` (Enter). It logs nothing and adds no tick.
- The session ends after its last task, or after the round when it has one, with the summary. A session is not resumable (A30): leaving it early keeps every recorded answer, because each answer is in the log, but the summary, held in memory, is lost.

### The session plan

From P9 a session is made by the session plan of the model (`createSessionPlan`, A54, [ADR 126](../adr/126-the-session-plan-in-the-model.md)). It asks the planner for the kana and places the other tasks around them; the screen shows a kind of task once the pull request that draws it turns its feature on, and until then the plan falls back to the planner's own task. `packages/sim` runs the same plan.

- **Words.** A word is a word of the selected track written in kana, never one of the other track. It is readable when every kana of it is introduced, the learning step of each of its learning kana has passed (30 s after its last answer and up, see [Memory and phases](#memory-and-phases)) and every rule it needs (っ, ー) is introduced (A55, [ADR 127](../adr/127-the-model-on-the-production-plan.md)); a word of one kana is a recall. Words open for a whole session when at least `WORDS_START` = 25 of the track's words are readable at its first task. Then a word slot comes after every `WORD_EVERY` = 5 planner tasks: a word drawn at random among the readable words that are neither among the learner's last `WORDS_RECENT` = 30 words (of any device, folded from the log) nor given in this session. With no such word the slot waits, and the next task tries again.
- **Counting.** Words, rule introductions and the run count toward the 30 tasks; the round comes after them.
- **The closing word.** The last task of a session with words open is a word whose every kana was the kana of a task of this session (an introduction, a recall, a choice, a word's or a run's kana), drawn the same way; when the planner ends the session early, the closing word comes then. With no such word the session ends as before.
- **The round.** After the 30 tasks, each kana answered wrong in the session (verdict `wrong`: a slip does not count) comes back once as a recall, in the order of its first error, at most `ROUND_MAX` = 5. The plan gives the screen the round's kana once it starts.
- **The rules of っ and ー.** At a word slot, when the session has shown no rule yet, a rule is introduced when it is not introduced and a word that needs it would be readable with it, or when it is introduced and its last `RULE_ERRORS` = 2 rule tokens were wrong; っ comes first. The introduction shows an example word that needs the rule, drawn as a word is (with none, the rule waits for another session); the learner types it. The next `RULE_WORDS` = 2 word slots take words that need the rule, when there are any.
- **The mix.** A task of the planner becomes another kind when its condition holds, in this precedence (at most one "hiragana or katakana?" and one "find the error" a session):
  - an introduction of a kana with parts (dakuten, handakuten, yōon, extended) is a build introduction; of a katakana whose hiragana is learned, a transfer introduction; otherwise plain;
  - a recognition is a contrast when the kana's contrast set holds a kana it was confused with at least `WEAK_CONFUSIONS` = 2 times; else "hiragana or katakana?" when both tracks have a learned kana; else a build when the kana has parts; else a transfer when it is a katakana whose hiragana is learned; else a recognition;
  - a review recall is "find the error" when the first kana of its contrast set has such a confusion and a readable word, not recent, of at most `MISMATCH_MAX_KANA` = 9 kana holds it; else a recall;
  - a learning recall stays a recall.

  The contrast set of a kana: the introduced kana of its track that are similar to it or that it was confused with, without a kana that shares a spelling with it (じ/ぢ, ず/づ, お/を), ordered by confusions, then by the table of similar kana, then by track order. A contrast shows the kana and the first `CONTRAST_OPTIONS` − 1 = 3 of its set.

- **The fluency run** comes at the `FLUENCY_AT` = 15th task when at least `FLUENCY_MIN` = 8 learned kana of the track are accurate (at least `WEAK_MIN_RECALLS` = 5 of their last 10 recalls, with a share right of at least `WEAK_ACCURACY` = 0.8): the `FLUENCY_MAX` = 12 slowest of them by their median recall time, in a random order.
- The words, the run and a rule introduction leave the planner's previous kana as it was: the kana of the last planner or round task.

## Memory and phases

Every introduced kana has a phase and a memory ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), points 1–2); the state is a fold of the log, never stored.

- **Learning.** A kana comes back 30 s after its last answer; the step doubles after each correct recall (30 s, 1, 2, 4, 8 min). It is learned after 5 correct recalls in a row (`GRADUATE`); an error sets the count to 0, a correct recognition keeps it. A kana read in a word counts as a recall, and a slip (one rejected key that named no kana, however long the answer took) as a correct one (A53, A55).
- **Learned.** A learned kana is due when its predicted recall would fall below the requested retention (`RETENTION` = 0.90) by the expected start of the next session: now plus the median of the learner's last 10 gaps of over an hour between two answers, or 12 hours until there is one. A learned kana is never due sooner than `REVIEW_WAIT_MS` = 1 min after its last answer: a freshly learned kana has a stability under the horizon, and without the wait it would be due again right after each review, two such kana taking turns. A failed review puts the kana back in learning.
- **Mastered** is a learned kana whose stability is at least 21 days (A52).
- **One task per moment.** The events of one device at one `at` are one task: a word of three kana moves the learner's clock once ([ADR 124](../adr/124-the-fold-of-p9.md)). The model also keeps the words of the last `WORDS_RECENT` = 30 word tasks, from the log of every device.
- **The rules of っ and ー** have no memory and no place on the chart. The model keeps, for each rule introduced, its errors in a row: an introduction of the rule and a right rule token set the count to 0, a rule error adds 1. A rule error is no error of a kana (A53).
- **Pressure.** A moving average of the outcomes of reviews (rate 0.05, starting at 0.90) below 0.90 raises the requested retention towards 0.98, lowers the number of kana learning at once from 5 towards 1 (`max(1, round(5 − 4p))`) and adds up to 2 recalls before a kana is learned.
- A review is a recall on a learned kana; a late review has no penalty. Only reviews move the review retention the model observes: a kana of a word changes its own memory, phase and streak, but words meet a learned kana long before it is due, so their answers say nothing of the retention (A55, [ADR 127](../adr/127-the-model-on-the-production-plan.md)). A learned kana is never reviewed on a calendar schedule: the model's predicted recall decides.

## Recognition options

Three distractors are picked in this order, skipping duplicates and any kana that fails the rule below:

1. at most one from the kana that were given instead of this one (its confusions, from the log), highest count first;
2. at most one from the visually-similar kana table in `packages/engine` (curated pairs such as さ/ち, ぬ/め, わ/ね/れ, シ/ツ, ソ/ン);
3. from the same row;
4. from the rest of the track, introduced kana first, then in track order.

A distractor MUST be of the same script and MUST NOT share any accepted spelling with the correct answer in the current strictness (for example じ/ぢ, ず/づ, お/を in relaxed mode). Spellings come from `spellingsFor`. Option positions are shuffled with `Rng`.

## `/` screen

The learning home: it answers "what now". No kana table is here; it is on `/progress` ([Metrics](metrics.md#screens)). On a desktop the action and "since the last session" stand on the left and the path on the right; below 640px they stack in the order action, path, since the last session.

- **Top.** The track switch (the choice is saved and everything below follows it) and, from the first answer on, the current streak, shared by both tracks (`streak: 6 days`; a zero shows as it is).
- **The action.** The _reason_ for Continue, one line, then "continue" (Enter) with the outline of the session. The reason is a label of what the session does first, read from the planner's first task, so it never promises what the session does not do:

  | Reason     | When                                                               | Wording                                                                             |
  | ---------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
  | `review`   | the first task is a review: kana of either track are due           | `5 kana are due for review`                                                         |
  | `weak`     | a learning kana first, and some learning kana are weak             | `practise 1 weak kana: ぬ`                                                          |
  | `learning` | a learning kana first, none weak                                   | `finish learning 2 kana`                                                            |
  | `new`      | the first task introduces a kana; the row may be the other track's | `next: the m row`; the first visit `next: the vowels`; `next: the vowels, katakana` |
  | `none`     | the planner offers nothing                                         | `nothing to review now`                                                             |

  A kana is weak while it is learning and either has at least 5 recall answers among the last 10 with an accuracy under 0.8, or confusions summing to at least 2; the weak kana are listed after the reason. The reason is planned again when the learn view or the track changes, when the tab becomes visible and every minute while the home is shown; it changes the screen only when it changed.

- **The outline** after "continue": `about 30 tasks: 6 reviews, 2 new kana`, computed after the first paint with a fixed seed; a part at 0 is left out, and learning tasks count in the total only. Not shown with nothing to do. From P9, once one of the learner's recent words is of the selected track (by the script of its first character), the outline plays a word slot after every `WORD_EVERY` planner tasks, as the session does, and names the words: `about 30 tasks: 5 reviews, 2 new kana, 5 words`. A slot counts as a task and grades nothing; the words' part is left out until its strings have loaded with the home's panels. The rules, the run and the round are not named: it is an outline, not a promise. The forecast plays the planner alone.
- **Nothing to do** (`none`): the reason and, under it, `next review: tomorrow at 9:15` (`at 18:40` today, `12 Nov, 9:15` later); there is no "continue", and neither a click nor Enter starts a session. One kind of session exists, and it would end with no task.
- **The katakana suggestion.** While hiragana is selected, the 46 basic hiragana are learned and no katakana kana is introduced: the line `The basic hiragana are learned. You can start katakana.` with `start katakana`, over the reason; with nothing to do it comes after the reason and its button is the primary action. It sets the track to katakana, cannot be dismissed and ends once a katakana kana is introduced.
- **The path** of the selected track: the forecast line, then the blocks (basic, voiced, combinations, and extended for katakana) as a chain of the kinds of kana in the order they open: a radiogroup (`blocks of the path`) whose items show the first kana of the block over its name and `introduced/total`, an arrow between two of them, `←` `→` between them; the choice is kept per track, and the current block is open by default. The open block lists its rows as columns, no lines: the row's head, its kana, and a caret before the kana that opens next; the current row says `1/5` under it. A row is _done_ when every kana of it is introduced, _current_ when it is the first row not done (the row the forecast names), _locked_ otherwise, also when it holds a kana introduced out of order.
- **The layout** (design decisions 153–155). From 640px two bands over the page's width: the action and "since the last session" side by side, the path under them; the home takes the height between the navigation and the footer and stands at two fifths of the free height (the free space falls above and below it, 2 : 3). Below 640px one column: the action, the path, since the last session. The page is built in the order of the screen at its width, so `Tab` goes the way the eye does: "continue", the kana of since the last session, the path's blocks on a desktop; "continue", the blocks, the kana on a phone. With nothing to do the cat sleeps over the reason (on `/` in this state only).
- **The forecast line** under the path's title is the [Forecast](#forecast) of the selected track: a range (`the whole m row opens in 2–4 sessions`), one number with "about" when low equals high, a rough-estimate note while the basis is the model or the learner's habits, `no forecast for the m row yet` when over 60 sessions, `every hiragana is open` when the track is complete. While it computes the line keeps its height.
- **Since the last session** ([What got stronger](#what-got-stronger)): the kana as table cells in the state they have now, grouped `new`, `learned`, `mastered`, `stronger` (a kana is in one group; one that was locked is new); each is a button that opens the kana's details. `no changes since the last session` when none; not shown on the first visit (no answer yet).
- A reserved status line under the action: loading, storage unavailable, a load error with retry, a sign-in notice. Until the progress has loaded "continue" is disabled and the numbers are not shown.
- "Continue" takes the focus when the screen is ready (with nothing to do, the katakana suggestion does if it is shown), so Enter starts the session. The reason, the forecast, the path and the cells are never computed in a key handler of a task, and nothing of them runs during a session.
- Sessions count in the `learn` counters, read from the log. The daily median and the best streak are on `/progress`.

## Forecast

The home and the session summary show how many sessions the next row of the selected track needs: `low`, `median` and `high` (the 10th, 50th and 90th percentile of the model's plays), for the first row of the track with a kana not introduced. Its states:

- `ready`: a range of 1 to 60 sessions, with a `basis`: `model` while the learner has fewer than 20 learning answers (the model predicts the answers), `habits` from 20 answers on (the learner's own shares), `corrected` once three forecasts have settled;
- `beyond`: the median is over 60 sessions; the row has no forecast;
- `complete`: every kana of the track is introduced.

It is computed outside the first render and outside any key handler, with a fixed seed, so the same log gives the same numbers; it is not computed during a session.

**The history.** The first forecast shown for a row on a local day is kept on the device with the number of sessions started before it. It settles once every kana of its row is introduced: it took the number of the session that introduced the row's last kana minus the sessions before it. A result below 1 (a pull brought sessions older than the forecast) drops the record. From the third settled forecast, the forecast is multiplied by the median ratio of actual to forecast of the last ten. The history is never synced and is cleared with the log ([Storage](storage-sync.md)).

## What got stronger

The kana whose state rose, or that stayed learned or mastered with their stability at least doubled, since the last session started: the current view is compared with the state just before the last `start` of the log, of any device. Before the first session there is nothing to compare (`first`); after it, every kana the session introduced is listed.

## Session summary

Shown at the end of a learning session; a chunk of its own, with the dictionary part `home`. It starts with the forecast change, then lists kana of both tracks.

**The forecast change.** The forecast of the session's track as the home shows it (see [Forecast](#forecast)) is kept when the session starts, only when it is `ready` for that track and up to date; the summary asks for the insights when it is shown and again whenever the learn view changes, and reads the result only when it is of the current version and track (otherwise the place keeps its height). It shows medians, `the whole m row opens in about` and under it `3 → 2 sessions` (the home keeps the range: the one comparison where two numbers fit; ADR 108, point 8). A forecast that grew has no colour and no words. When the session opened the row, it first says `the m row is fully open` and gives the next row's forecast alone; with no forecast before the session only the number now is shown; `beyond` and `complete` read as on the home. The vowels have their own wording (`all the vowels open in about`, `the vowels are fully open`). The session itself never asks for the insights.

**What changed.** Every kana listed is a button that opens its details dialog; the new and learned kana are cells with the state they have at the end, under the captions `new` and `learned`:

- kana introduced during the session (`new`);
- kana learned during the session: locked or learning at the start, learned or mastered at the end;
- faster and slower kana: for each kana that had 10 recall answers at the start, the change in the median answer time of its last 10 recall answers from the start of the session to its end; changes of at least 100 ms are listed, at most 5 each way, largest first;
- confused kana: kana chosen instead of the right one in recognition, and kana with the verdict `wrong` in recall; a slip is not listed (decision 176).

**Actions.** "Continue" (Enter) starts another learning session; "Home", the second action, returns to `/`. The navigation is shown again on the summary. When the planner has nothing to offer ([`/` screen](#-screen)), "Continue" is not there: the summary says `nothing to review now · next review: {when}` and "Home" is the primary action, with Enter. Neither a click nor Enter starts a session that would end empty.

## Audio

From P10 the session plays the sound of the task's kana after every task, introductions included, through the injected `AudioProvider` ([Architecture](architecture.md)) while `settings.learn.sound` is on. A sound that fails to load or play is skipped and never delays the next task. Until P10 the provider plays nothing.

## Constants

`SESSION_TASKS` = 30, `WORD_EVERY` = 5, `WORDS_START` = 25, `WORDS_RECENT` = 30, `ROUND_MAX` = 5, `RULE_ERRORS` = 2, `RULE_WORDS` = 2, `RECOGNITION_SHARE` = 0.25, `LEARN_MAX` = 5, `GRADUATE` = 5, `RETENTION` = 0.90, `TRACK_LAG` = 10, `MASTERED_STABILITY_DAYS` = 21, `PACE_QUANTILE` = 0.9, `PACE_STEP` = 0.05, `PACE_MIN` = 20 and the others of `packages/model/src/constants.ts` are code constants ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md); `LEARN_MAX` by [ADR 109](../adr/109-five-kana-learning-at-once.md); the `PACE_` constants by [ADR 115](../adr/115-answer-time-graded-against-the-learners-pace.md); the session plan's by [ADR 118](../adr/118-the-p9-planner.md) and [ADR 126](../adr/126-the-session-plan-in-the-model.md), with `FLUENCY_AT`, `FLUENCY_MIN`, `FLUENCY_MAX`, `CONTRAST_OPTIONS` and `MISMATCH_MAX_KANA` above); `ANSWER_PAUSE_MS` = 400 is the session's. No setting moves the line between a good and a hard grade: it is the learner's pace ([Metrics](metrics.md#learning-metrics)).
