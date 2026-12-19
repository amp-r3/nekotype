# Phases P7–P9

Closed phases: the scope each was given and its acceptance items. The order of all phases and the open ones are in [Phases](phases.md); what holds now is in the other files of the [specification](README.md).

## P7 — Knowledge model

- Scope: a research note, then an ADR, then the model for kana in place of confidence and the Leitner boxes, with its sync. The research note:
  - takes its targets from [Learning goals](README.md#learning-goals);
  - simulates learners (a beginner, a learner who knows the kana, a learner who forgot them) against a reference memory model that none of the candidates uses (for example exponential forgetting with a different difficulty per item), so the comparison does not favour a candidate;
  - compares candidates for the memory state of an item (for example FSRS with default parameters), the weight of an answer by task type, answer time and hints, unlocking in groups by the recall probability of the items being learned, and the session planner (due reviews, weak items, new items; about 5 minutes a session);
  - defines one item model for kana and words, so later phases add items and task types without changing the stored state of a kana, and a word answer is evidence for each kana of the word;
  - decides how two devices merge the state (for example a replay of the merged answer log with older answers compacted into a snapshot, or the last state per item), proven by property tests that two devices converge.
- The model accepts from the start every task type of ADR 093 and [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md) (point 8):
  - recall, recognition, contrast, transfer, build, fluency run, listening, dictation and minimal pair;
  - answer features: correctness, answer time, a hint used, the lag in tasks since the kana was last seen, a re-check after an error, the wrong answer given;
  - a confusion count per ordered pair of kana, credit from a composite or a word to each kana in it, and links between the items of the two tracks (A7 as amended);
  - before a session starts: the forecast of the next unlock in sessions and an outline of the session; after it, what got stronger since the last session;
  - the threshold at which katakana is suggested next to hiragana.
- The note measures how accurate the forecast of the next unlock is on the simulated learners.
- The current screens get the smallest change the new state needs: confidence and the boxes go, and the chart states, the tooltip, the session summary and `/stats` follow the model. P7 adds no design.
- The model is decided by [ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md): FSRS-6 with the A4 planner, grades by task type, katakana suggested once the 46 basic hiragana are learned, a forecast of the next row in sessions as a range, and an answer log synced as sync format 3. The current learning data are reset (ADR 061).
- **Acceptance** ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), point 10):
  - the model and the planner are pure TypeScript with injected time and randomness, and the FSRS-6 code matches ts-fsrs 6.0.0;
  - `packages/sim` runs on the production model; the reference beginner reads the 46 basic hiragana by day 8 with at least 90% review retention and at most 10 minutes a day (days 1–14), and the slow learners of part 3 stay within 2 points;
  - the state is a pure fold of the log, and property tests show that two devices converge whatever the order of delivery, duplicates and failed syncs;
  - every grade of ADR 100, point 4, has a test on synthetic answers;
  - a sync writes at most 3 rows as D1 counts them; `POST /api/sync` with a 256 KB batch stays within the CPU line of ADR 086; the sync e2e covers two devices, one of them offline for a while;
  - with a 4× CPU slowdown in Chromium, a fold of 40,000 answers takes at most 100 ms and a forecast at most 200 ms, outside keystroke handlers; the budgets and the latency test hold;
  - the forecast of the next row is off by at most 1 session (median) for the reference learner in the sim;
  - learning.md, metrics.md, storage-sync.md, backend.md and frontend.md describe the model, the log and the screens of P7.
- **Closed** on 2026-11-23: [p7.md](../history/p7.md).

## P8 — Learning home and progress

- Scope ([ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md), points 1–4): the screens show what the model of P7 already computes (`forecastRow`, `outlineSession`, `strongerSince`, `suggestKatakana`). Agreed with the maintainer on 2026-11-23.
- **The home `/`** answers "what now" without the kana chart, which leaves it:
  - one primary "Continue" (Enter) with the reason for what the session will do: kana due for review, learning kana to finish, the next row to open, or weak kana to practise (by their accuracy and confusions). The reason is a label, not a mode: there is one kind of session ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md));
  - when the planner has nothing to offer, the home says when the next review is due instead of starting an empty session;
  - the forecast of the next row in sessions, as a range. While the learner's habits are unknown it comes from the model's prediction; a row beyond 60 sessions has no forecast;
  - the path through the track in blocks (basic; dakuten and handakuten; yōon; in katakana also extended), each block opening into its rows, marked done, current or locked, with the learner's place on it;
  - the outline of the next session ("≈5 reviews, 2 new"), not a promise: the session still adapts as it goes;
  - what got stronger since the start of the last session, each kana opening its details;
  - the current streak; the other statistics move to "Progress";
  - the track: hiragana is suggested first, and katakana once the model sets `suggestKatakana`. The learner switches the track at any time; the choice syncs as `learn.track` of the settings.
- **"Progress"** replaces `/stats` at `/progress`: the kana chart of the selected track on top, the current statistics under it. `/stats` redirects to `/progress`.
- **Kana details** become a dialog, opened from the chart, from "what got stronger" and from the session summary, never from a running session: the state, the next review, the accuracy and median time of recall, the confusions and the recognition accuracy. The dialog is not part of the first load.
- **The session summary** returns to `/` and shows how the forecast of the next row changed with the session ("about 3 sessions → about 2"). "Leave session" returns to `/` too.
- **The session screen and the navigation** are redesigned; the render rule of the hot path stays.
- **Forecast history.** Each forecast shown is kept on the device and settled once its row is introduced; from three settled forecasts on, the forecast is corrected by them ([part 4](../research/2026-11-21-p7-knowledge-model-part-4.md), [acceptance note](../research/2026-11-23-p7-acceptance.md)). The history is never synced; its store raises `SCHEMA_VERSION` (ADR 061).
- **Design first.** The design session in the design-system artifact and its export come before any code pull request. The export catches up with the P7 code (`learned`, no `review (N)`, `due: N`; [Design](../design/README.md)) and draws, switched off, the states of the later phases, so that they do not redraw these screens:
  - P9: the contrast, transfer, build and fluency-run tasks, the feedback that teaches, and the stroke order in the kana details;
  - P10: the sound in tasks, in the kana details and in the settings;
  - P11: the first visit, the placement test with its entry on "Progress", and the mnemonic;
  - P12: the words the learner can read, on `/` and in the summary.
- **Acceptance:**
  - `/` shows the action with its reason, the forecast or its absence, the path, the outline, what got stronger and the streak, and no chart; the state with nothing to offer has a test;
  - "Continue" works before the forecast and what got stronger are ready; both are computed outside the first render and outside keystroke handlers, and with a 4× CPU slowdown in Chromium they appear within 300 ms of the store being ready (the log read and folded) for a log of 40,000 answers ([ADR 113](../adr/113-lazy-home-panels-and-the-home-line.md));
  - `/stats` redirects to `/progress`; neither "Progress" nor the kana details dialog is in the initial chunk, and every budget holds;
  - the forecast history is settled when its row is introduced and corrects the forecast from the third settled forecast on (unit tests); a database of schema 6 is reset;
  - a keystroke of a recall task renders nothing (`session-screen.test.tsx`), and the latency test holds;
  - an e2e goes home → session → summary → home and finds a kana under what got stronger;
  - the export matches the code, with the states of P9–P12 drawn and switched off; `en` and `ru` keep key parity; every new screen and the dialog work from the keyboard and are named for screen readers;
  - learning.md, metrics.md, frontend.md and storage-sync.md describe the screens and the forecast history of P8.
- **Closed** on 2026-11-25: [p8.md](../history/p8.md).

## P9 — Learning methods and words

- Scope ([ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md), [research note](../research/2026-11-21-kana-learning-methods.md)) as task types of the model:
  - contrast tasks for confusable kana, from the confusion state per pair;
  - feedback that teaches, with a re-check later in the session;
  - hiragana → katakana transfer;
  - building dakuten, handakuten and yōon from their parts;
  - fluency runs placed by the planner;
  - a stroke-order view in the details of every learnable kana. Its data comes from KanjiVG (CC BY-SA 3.0) or AnimCJK (LGPL), shipped as separate files under their licence and credited on `/about` and in `NOTICE.md`.
- Words and more varied tasks ([ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md), [part 1 of the P9 research](../research/2026-11-27-p9-words-content.md)):
  - word tasks: a word made only of known kana, each answer evidence for every kana of the word, the English meaning shown after the answer, never before; they start once the track has enough readable words;
  - only words written in kana in real text, common and fit to show, selected from JMdict by one rule for both scripts that replaces "N5–N4 by reading" for words ([content.md](content.md), "Words", changes with the pipeline);
  - the report action and its dialog on word tasks; the JMdict credit on `/about`;
  - "find the error" (a word and its romaji with one kana that does not match) and "hiragana or katakana?" once both tracks have known kana;
  - the rules of っ, ー and long vowels, taught and practised as build tasks are;
  - task types interleaved by the planner, and a session that may close with a word made of its kana.
- **Design first.** A design session in a workbench artifact ([Design workflow](../design/workflow.md)) comes before any code pull request. The session screen as a whole is to become better and more interesting: `KanaTask` and the session line, how one task type gives way to the next, the feedback after an error, the moment of reading a word and seeing its meaning. Every task type of P9, the closing word and the stroke order in the kana details are drawn in full, replacing the places of decision 152. The keyboard first, the render rule of the hot path, the budgets and "no score, record or kana per minute" (ADR 093) stay.
- The grades of these task types ([ADR 117](../adr/117-grades-of-the-p9-task-types.md), [part 2 of the P9 research](../research/2026-11-27-p9-task-types.md)): a word is one recall per kana, and its kana may still be learning, once their learning step has passed ([ADR 127](../adr/127-the-model-on-the-production-plan.md)); the rules of っ and ー are introductions with a count of their errors, not items, and a rule error grades no kana; a single slip in a fluency run is forgiven; "find the error" and "hiragana or katakana?" are the task types `mismatch` and `script`.
- The planner of these tasks ([ADR 118](../adr/118-the-p9-planner.md), [part 3 of the P9 research](../research/2026-11-27-p9-planner.md)): a word after every 5 kana tasks once 25 words are readable, not one of the last 30, and never in place of a recall; a closing word of the session's kana; a fixed session followed by a round in which each kana answered wrong comes back once as a recall, at most 5; a single slip in a recall is "hard", however long the answer took (ADR 127); a rule is shown again after 2 rule errors in a row; the other task types take the task of a chosen kana under a condition of the model.
- Specified in full with its [phase plan](../archive/p9-plan.md) on 2026-11-27. The maintainer's answers to the plan's questions: words come from the selected track only; after an error the learner's answer stands next to the right kana with a line on how the two differ; a transfer draws the kanji both kana come from; a fluency run takes the slowest of the accurate learned kana. A review of the plan on 2026-11-28 added: after a word or a run with several wrong kana, each is marked and the promise names every one the round takes; once the track has had a word, the home's outline names the session's words.
- **Acceptance:**
  - the design export comes before any code pull request; it draws every task type of P9, the closing word, the round after a session, the feedback after an error and the stroke order in full, and it matches the code when the phase closes; `en` and `ru` keep key parity; every task works from the keyboard and is named for screen readers;
  - the word chunks hold the common words written in kana that the rule of [content.md](content.md) ("Words") selects; each is at most 40 KB gzip, loaded by dynamic import and never part of the first load; the maintainer read a sample of them;
  - events of format 4 hold the keys rejected on a kana, the word an event belongs to, the task types `mismatch` and `script` and the rules of っ and ー; a page of format 3 still reads, a batch of format 3 is refused with `400`, and a database of schema 7 is reset;
  - every grade of [ADR 117](../adr/117-grades-of-the-p9-task-types.md) and of [ADR 118](../adr/118-the-p9-planner.md), point 5, has a test on synthetic answers; the rule errors of [engine.md](engine.md) are golden tests; property tests show that two devices converge with words, rules and fluency runs in the log;
  - the session plan has a test for each rule of ADR 118: the word after every 5 kana tasks once 25 words of the selected track are readable, no repeat within the last 30 words, the closing word, the round of at most 5 kana with the session's end after it, a rule shown again after 2 errors in a row, and each condition of the mix with its limit;
  - `packages/sim` runs the production session plan; with words, the round and 3% slips the reference beginner reads the 46 basic hiragana by day 8 with at least 90% review retention and at most 10 minutes a day (days 1–14), the slow learners of P7 lose at most 2 points of their P7 review retention (more than in P7 is no failure), and the forecast of the next row is off by at most 1 session (median);
  - a keystroke of a typed task (a recall, a word, a build, an introduction, a fluency run) renders nothing, and its answer at most once; the latency test holds with word keystrokes among its samples; with a 4× CPU slowdown, on a log of 40,000 answers that includes words, a fold takes at most 100 ms, a forecast at most 200 ms, and the home's insights appear within 300 ms of the store being ready;
  - an e2e plays a session with a word, its meaning after the answer and the round, and another with a fluency run;
  - the report dialog on a word task sends a report with Turnstile, whose script loads only when the dialog opens, and is disabled offline;
  - every learnable kana's details show its stroke order; the stroke data and the origin kanji come from KanjiVG as separate files credited on `/about` and in `NOTICE.md`, and JMdict and EDRDG are credited on `/about`;
  - every budget holds;
  - learning.md, metrics.md, content.md, engine.md, storage-sync.md, backend.md, frontend.md and quality.md describe P9.
- **Closed** on 2026-12-04: [p9.md](../history/p9.md).
