# Learning

Learning is the core of the product ([ADR 058](../adr/058-learning-first.md)): it teaches hiragana and katakana from zero on `/`. A knowledge model ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md)) decides what each task of a session is: it introduces new kana, brings learning kana back after a few minutes and reviews learned kana before they are forgotten. A session mixes recall and recognition tasks. Learning uses the input engine and a romaji buffer of its own, with a session and no timer. Answer time, errors, grades and the streak are defined in [Metrics](metrics.md#learning-metrics); the data model is in [Metrics](metrics.md#data-model).

This file holds what the model decides: tracks, unlocking, memory and the forecast. The rest is beside it:

| File                                           | Covers                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| [learning-session.md](learning-session.md)     | The course of a session, its screen, the session plan, the reading session |
| [learning-tasks.md](learning-tasks.md)         | Each kind of task: what it shows, how it is answered, its feedback         |
| [learning-placement.md](learning-placement.md) | The placement test                                                         |
| [learning-home.md](learning-home.md)           | The `/` screen and the session summary                                     |
| [learning-words.md](learning-words.md)         | The words learned with their meanings, and their session                   |
| [learning-sound.md](learning-sound.md)         | What is heard, the tasks by ear and the voices                             |

## Tracks

- Hiragana and katakana are separate tracks, each with items of its own (A7, amended by [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md)): an answer in one does not change the memory of the other. Either can be started at any time. `settings.learn.track` selects the track shown on `/` and the one new kana come from; a session reviews the due kana of both tracks ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), point 5). The selected track keeps places of its own (see "Unlocking"), so a switch to it brings its new kana while the other track's kana still learn.
- The model suggests katakana once the 46 basic hiragana are learned (`suggestKatakana`); the home shows it as [the katakana suggestion](learning-home.md#-screen).
- A track's kana are the entries of the selectable rows of the kana table (`allKanaRows` in `packages/engine`), in table order, which is also the order of introduction: the basic rows (vowels, k, s, t, n, h, m, y, r, w_n), the dakuten and handakuten rows (g, z, d, b, p), the yōon rows (ky, sh, ch, ny, hy, my, ry, gy, j, by, py) and, in katakana only, the extended rows (ext_fa, ext_va, ext_wi, ext_ti, ext_che). Hiragana has 104 kana, katakana 125.
- っ, ー, small kana, ゐ and ゑ are not learned: they belong to no selectable row (see "Tokens" in [Input engine rules](engine.md)).

## Unlocking

- The planner introduces a new kana when fewer than `LEARN_MAX` = 5 kana are learning (fewer under pressure, see [Memory and phases](#memory-and-phases); [ADR 109](../adr/109-five-kana-learning-at-once.md)) and every kana it is built from is learned, so a first session introduces the five vowels. It takes the first such kana of the selected track in track order; once both tracks have an introduced kana, it takes the first of the other track when that track is more than `TRACK_LAG` = 10 introduced kana behind. Nothing is unlocked in advance: a kana the planner has not introduced is locked.
- **Places of the selected track** (#329). When no place is free, the planner still introduces a kana of the selected track while fewer than `min(limit, TRACK_PLACES)` kana of that track are learning, `TRACK_PLACES` = 2 (`limit`: 5, or fewer under pressure). Such a kept place takes a kana of the selected track only, never the lagging one of `TRACK_LAG`. A learner of one track sees no change; with both, at most 7 kana learn at once, and at full pressure 1 place is kept. Reason: a place frees up 15.5 minutes after its kana came at the earliest, so five learning hiragana kept every new katakana out of several sessions in a row.
- **Dependencies** are derived from the kana table, not listed by hand:
  - a kana with a dakuten or handakuten depends on its base kana, found by Unicode canonical decomposition: が → か, ぱ → は, ヴ → ウ;
  - a kana of two characters (yōon, extended katakana) depends on the full-size form of each character: きゃ → き, や; ファ → フ, ア; ヴァ → ヴ, ア.

  In the current table this changes the order in one row: ヴァ and ヴィ come before ヴ in `ext_va`, so ヴ is introduced first and they follow once it is learned.

- An introduced kana never goes back to locked: a kana that is forgotten returns to learning and is trained again.

## Memory and phases

Every introduced kana has a phase and a memory ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), points 1–2); the state is a fold of the log, never stored.

- **Learning.** A kana's step is `STEP_MS` = 30 s, doubled after each counted recall (30 s, 1, 2, 4, 8 min), and counts from its introduction, its last error or its last counted recall (`stepAt`), whichever is latest; other answers do not move it. A correct recall counts only once the step has passed: one given earlier (the planner's last choice, a word, the round) grades the memory and adds nothing. A kana is learned after `GRADUATE` = 5 counted recalls in a row; an error sets the count to 0, a correct recognition keeps it ([ADR 131](../adr/131-a-recall-counts-once-its-step-has-passed.md)). A kana therefore takes at least 15.5 min (30 s + 1 + 2 + 4 + 8 min) from its introduction to learned: a first session of a few minutes learns none. A kana read in a word counts as a recall, and a slip (one rejected key that named no kana, however long the answer took) as a correct one (A53, A55). A build is graded as a recall: its slip is "hard", with the credit (#328).
- **Learned.** A learned kana is due when its predicted recall would fall below the requested retention (`RETENTION` = 0.90) by the expected start of the next session: now plus the median of the learner's last `GAPS_KEPT` = 10 gaps of over an hour (`GAP_MIN_MS` = 1 h) between two answers, or `HORIZON_DEFAULT_MS` = 12 h until there is one. A learned kana is never due sooner than `REVIEW_WAIT_MS` = 1 min after its last answer: a freshly learned kana has a stability under the horizon, and without the wait it would be due again right after each review, two such kana taking turns. A failed review puts the kana back in learning.
- **Mastered** is a learned kana whose stability is at least `MASTERED_STABILITY_DAYS` = 21 days (A52).
- **One task per moment.** The events of one device at one `at` are one task: a word of three kana moves the learner's clock once ([ADR 124](../adr/124-the-fold-of-p9.md)). The model also keeps the words of the last `WORDS_RECENT` = 30 word tasks of the kana sessions, from the log of every device; those of a word session are not among them.
- **A placement answer** (`place`, a kana of a test row, [ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md)) is not timed: its time is logged and grades nothing, and it gives its parts no credit. It is right when `ok`, or with 1 to `PLACE_SLIP_MISSES` = 2 rejected keys, no kana named and no reveal: a typo in the test is no evidence of not knowing a kana, and an answer that is not `ok` with no rejected key and no reveal is no typo.
  - A right answer on a new kana introduces it as learned, with the first memory of a good answer and a full streak, whether or not its parts are learned; any other answer leaves it new, and a kana its keys named adds a confusion. On a kana already introduced (by another device meanwhile) it is good or "again", and a right one counts as a recall by the step rule above.
  - It moves no review outcome and is not in a kana's recall statistics, but its day is active. The time of a test answer measures the first contact with the screen and the reading of the line more than memory, and a credit would repeat a part answered minutes before.
- **A placement test** is no session: its `test` event sets its device's zone as a session start does. The learner's clock stands from the first row of a test to its last: the time a test takes is in no gap, sitting or interval between tasks, so the forecast reads the learner's sessions only; the time before a test and between two tests is the learner's, and the pauses before a test and after it make one. The keystrokes of a test do not go into K ([Metrics](metrics.md)).
- **The rules of っ and ー** have no memory and no place on the chart. The model keeps, for each rule introduced, its errors in a row: an introduction of the rule and a right rule token set the count to 0, a rule error adds 1. A rule error is no error of a kana (A53).
- **Pressure.** A moving average of the outcomes of reviews (rate `ADAPT_RATE` = 0.05, starting at 0.90) below `GOAL` = 0.90 raises the requested retention towards `RETENTION_MAX` = 0.98, lowers the number of kana learning at once from 5 towards 1 (`max(1, round(5 − 4p))`) and adds up to `EXTRA_RECALLS_MAX` = 2 recalls before a kana is learned. The pressure `p` is full (1) at `PRESSURE_SPAN` = 0.1 below the goal.
- A review is a recall on a learned kana; a late review has no penalty. Only reviews move the review retention the model observes: a kana of a word changes its own memory, phase and streak, but words meet a learned kana long before it is due, so their answers say nothing of the retention (A55, [ADR 127](../adr/127-the-model-on-the-production-plan.md)). A learned kana is never reviewed on a calendar schedule: the model's predicted recall decides.

## Recognition options

Three distractors are picked in this order, skipping duplicates and any kana that fails the rule below:

1. at most one from the kana that were given instead of this one (its confusions, from the log), highest count first;
2. at most one from the visually-similar kana table in `packages/engine` (curated pairs such as さ/ち, ぬ/め, わ/ね/れ, シ/ツ, ソ/ン);
3. from the same row;
4. from the other kana of the track, drawn at random with `Rng`.

A distractor MUST be an introduced kana of the same script and MUST NOT share any accepted spelling with the correct answer in the current strictness (for example じ/ぢ, ず/づ, お/を in relaxed mode). Spellings come from `spellingsFor`. Option positions are shuffled with `Rng`. A kana the learner has not met is never an option: a beginner could only rule it out, so the choice would test elimination, not recognition. The session plan gives a recognition or a transfer only when three such kana exist (see "The mix" in [The session plan](learning-session.md#the-session-plan)), so every choice has `CHOICE_OPTIONS` = 4 options; a contrast has its own (2–4).

A task by ear picks its options in another order, by what sounds alike: [Learning: sound](learning-sound.md#listening).

## Forecast

The home and the session summary show how many sessions the next row of the selected track needs: `low`, `median` and `high` (the 10th, 50th and 90th percentile of the model's plays), for the first row of the track with a kana not introduced. Its states:

- `ready`: a range of 1 to `FORECAST_MAX_SESSIONS` = 60 sessions, with a `basis`: `model` while the learner has fewer than `OUTCOMES_MIN` = 20 learning answers (the model predicts the answers), `habits` from 20 answers on (the learner's own shares), `corrected` once `FORECAST_HISTORY_MIN` = 3 forecasts have settled;
- `beyond`: the median is over 60 sessions; the row has no forecast;
- `complete`: every kana of the track is introduced.

It is computed outside the first render and outside any key handler, with a fixed seed; it is not computed during a session. Its plays begin at a moment read from the log, not from the clock (#330): within `GAP_MIN_MS` = 1 h of the last task, one usual task time after it, in the sitting that task belongs to; later, one usual gap (the horizon) after the last task or the latest answer on a kana, whichever is later (a placement test moves no clock), moved on by the whole days that have passed since, as the start of a sitting; with neither, the current time. The plays never begin before the latest answer on a kana. So while the learner does nothing the forecast changes once, an hour after the last task, when the next session is no longer part of that sitting, and then once a day at most. The outline keeps the current time: it answers what a session started now would hold.

**The habits** are those of the kana sessions, so the plays have sessions of the usual length. A task of a word session ([Words](learning-words.md)) counts among the tasks and in its day, and of the learner's clock it moves the gaps only, because the horizon is the time to the next practice of any kind. The intervals between tasks are those between two kana tasks, and a sitting is the time of its kana: an interval with a word task at either end is cut out of it. A sitting of words alone is no sitting, and the plays then begin one usual gap after it.

**The history.** The first forecast shown for a row on a local day is kept on the device with the number of sessions started before it. It settles once every kana of its row is introduced: it took the number of the session that introduced the row's last kana minus the sessions before it. A result below 1 (a pull brought sessions older than the forecast) drops the record.

A record shown before a placement test that placed a kana of its row is dropped too, whatever the sessions between: they did not learn that row. The record keeps the number of tests of its track when it was shown, and each placed kana the number of its test, so the devices' clocks do not decide; like the sessions, the tests are numbered in the fold's order, so a test pulled late with an earlier time renumbers the later ones, and a record may then be kept or dropped wrongly: the history is a correction only ([ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md)).

From the third settled forecast, the forecast is multiplied by the median ratio of actual to forecast of the last `FORECAST_HISTORY` = 10. The history is never synced and is cleared with the log ([Storage](storage-sync.md)).

## What got stronger

The kana whose state rose, or that stayed learned or mastered with their stability at least doubled, since the last session started: the current view is compared with the state just before the last `start` of the log, of any device. Before the first session there is nothing to compare (`first`); after it, every kana the session introduced is listed.

## Audio

The session plays the sound of a task's kana through the injected `AudioProvider` ([Architecture](architecture.md)), unless the learner has turned the sound off. What is heard, and when, is in [Learning: sound](learning-sound.md#what-is-heard-in-a-session). A sound never delays the next task.

## Constants

`SESSION_TASKS` = 30, `WORD_EVERY` = 5, `WORDS_START` = 25, `WORDS_RECENT` = 30, `ROUND_MAX` = 5, `RULE_ERRORS` = 2, `RULE_WORDS` = 2, `RECOGNITION_SHARE` = 0.25, `LISTENING_SHARE` = 0.5, `LEARN_MAX` = 5, `GRADUATE` = 5, `RETENTION` = 0.90, `TRACK_LAG` = 10, `TRACK_PLACES` = 2, `WEAK_CLEAR` = 3, `MASTERED_STABILITY_DAYS` = 21, `PACE_QUANTILE` = 0.9, `PACE_STEP` = 0.05, `PACE_MIN` = 20 and the others of `packages/model/src/constants.ts` are code constants.

- **Where they come from:** [ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md); `LEARN_MAX` by [ADR 109](../adr/109-five-kana-learning-at-once.md); the `PACE_` constants by [ADR 115](../adr/115-answer-time-graded-against-the-learners-pace.md); the session plan's by [ADR 118](../adr/118-the-p9-planner.md) and [ADR 126](../adr/126-the-session-plan-in-the-model.md), with `FLUENCY_AT`, `FLUENCY_MIN`, `FLUENCY_MAX`, `CONTRAST_OPTIONS`, `MISMATCH_MAX_KANA` and `CHOICE_OPTIONS`, given with [the session plan](learning-session.md#the-session-plan); `PLACE_SLIP_MISSES` and `PLACE_STOP_ROWS` by [ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md) and #294; `TRACK_PLACES` and `WEAK_CLEAR` by #329 and #330; `LISTENING_SHARE` by [Learning: sound](learning-sound.md#listening).
- `ANSWER_PAUSE_MS` = 400 is [the session's](learning-session.md#the-course-of-a-session) and `READ_WORDS` = 20 [the reading session's](learning-session.md#the-reading-session).
- No setting moves the line between a good and a hard grade: it is the learner's pace ([Metrics](metrics.md#learning-metrics)).
