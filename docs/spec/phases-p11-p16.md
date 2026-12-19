# Phases P11, P12 and P16

Closed phases: the scope each was given and its acceptance items. The order of all phases and the open ones are in [Phases](phases.md); what holds now is in the other files of the [specification](README.md).

## P11 — Start

- Scope: the first visit of each track asks whether the learner knows its kana. A learner who does takes a placement test by rows, in track order: the new kana of a row are typed as one line, each an answer of the task type `place`, its time logged, and the test stops after 2 rows in a row the learner does not know. A right answer is evidence that introduces its kana as learned; the test shows what it placed and where learning starts, and the progress screen offers it again. A beginner meets each kana with a mnemonic for its shape on its introduction and in the kana's details: one for each of the 46 basic kana of each script, a shared hint for the kana with ゛ or ゜ and another for the kana of two characters. The mnemonics are written for the project in English and Russian with key parity, checked by the maintainer (O9), and shipped as a lazy dictionary part per language, not in the initial JS.
- **Design first.** A design session in a workbench artifact ([Design workflow](../design/workflow.md)) draws the first visit of both tracks, the test, its result, the entry on "Progress" and the mnemonic in the introduction and the details before any code of these screens.
- Specified in full with its [phase plan](../archive/p11-plan.md) on 2026-12-05. The log and sync move to format 5, with IndexedDB schema 9, in the plan's first pull request, which writes their ADR.
- **Acceptance:**
  - the design export comes before any code of the screens of P11 and matches the code when the phase closes; `en` and `ru` keep key parity; the question, the test and its result work from the keyboard and are named for screen readers;
  - events of format 5 hold the `place` answers and the `test` event; a page of format 4 still reads, a batch of format 4 is refused with `400`, and a database of schema 8 is reset;
  - each rule of the fold for `place` and `test` has a test on synthetic answers: a right answer introduces a new kana as learned and a wrong one leaves it new, an answer on an introduced kana is graded `good` or `again` and moves no outcome, and a `test` counts no session; property tests show that two devices converge with `place` and `test` events;
  - the placement plan has a test for each rule: the rows in track order with their new kana only, a row known when more than half of them are right, the end after 2 rows in a row not known or after the last row;
  - `packages/sim` runs the test on the same plan: a learner who knows every kana is placed in at most 3 minutes in each track at the simulator's reference typing speed, has at least 95 of the 104 hiragana placed and meets at most 5 kana they know as new, a kana known being one whose recall probability just before the test is at least 0.9; every profile of the simulator keeps a review retention of at least 90% over 30 days (medians of 30 seeds); the tables of P9's acceptance script do not change;
  - the first visit of a track asks the question while the track has no introduced kana and no test; "Progress" starts the test of the track it shows; an e2e takes the test from a first visit and finds the placed rows on "Progress";
  - every learnable kana of both scripts has a mnemonic in English and Russian (unit test), checked by the maintainer; the `mnemonics` part is not in the first load, and an introduction never waits for it;
  - a keystroke of a test row renders nothing, and the latency test holds;
  - every budget holds;
  - learning.md, metrics.md, content.md, storage-sync.md, backend.md and frontend.md describe P11.
- **Closed** on 2026-12-08: [p11.md](../history/p11.md).

## P12 — Words you can read

- Scope, agreed with the maintainer on 2026-12-11: the words the learner can read with the kana they know, shown as progress on `/`, in the session summary, in the kana details and on "Progress"; a card for each word; reading words when nothing is due. The sentences planned with it went into P15. The word tasks and the report dialog moved into P9 earlier ([ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md)).
- **A word the learner can read** is a word of the track's chunk whose kana and rules (っ, ー) are all introduced: a readable word of [the session plan](learning-session.md#the-session-plan) without the wait of a learning step. The set never shrinks as the log grows, because an introduced kana is never locked again. A row _opens_ the words whose last kana in track order is in it.
- **On `/`,** in a band between the top and the path, last on a phone (design decision 196): `words you can read now` with their number for the selected track, the 12 most recently made readable, then `and N more`, which leads to the list on "Progress". Each word opens its card; when the learner can read every word of the track, the block says so.
- **The session summary** lists the words that became readable during the session (`new words you can read`) after `new · learned`, each opening its card. The result of a placement test names how many words the learner can read now.
- **What a row opens.** The forecast line and the katakana suggestion name the number of words the next row, or katakana, opens (the path itself shows no number, design decision 197); so does the summary for a row the session opened. The number shows from 20 words on and never below, so that a small row after a large one does not read as a loss: the r row opens 220 hiragana words, each row of yōon 0 to 18. P16 narrows what a row's number counts ([Learning](learning-home.md)).
- **The word card** is a dialog, as the kana details are, that logs and grades nothing and is not part of the first load. It opens from `/`, the summary, the kana details and "Progress", never from a running session, and shows:
  - the word, with its reading (the romaji a word task shows) and its English meaning hidden until the learner shows them with Space or a click, so that the learner reads it first;
  - the word's kana, each opening its details, and the rules it needs;
  - `report a problem`.
- **The kana details** list up to 5 words with the kana that the learner can read, the shortest first, each opening its card. A locked kana opens nothing, as before.
- **"Progress"** lists the words of the selected track under the kana chart, by the row that opens them. Each row folds and unfolds, and only the last two rows with a kana introduced start unfolded. A word the learner can read is a button to its card, the others are dim, and a folded row shows its number of words. P13 builds the vocabulary on this list.
- **Reading when nothing is due.** When the reason is `none` and the learner can read at least `WORDS_START` = 25 words, `/` keeps `nothing to review now` with the next review and offers `read words` as a secondary action, not on Enter. It runs on the session runtime: 20 words of both tracks drawn from those the learner can read, none twice, then a round of the kana read wrong (at most `ROUND_MAX`), and an end that lists the words read.
  - It is a sandbox: nothing of it is logged or synced. It moves no memory, interval or confusion, its round adds no stability, and the streak, the counters and the recent words stay as they were, so a day of reading alone is not active.
  - The reason: answers on a day with nothing due are overlearning. Logged as words, they would raise the stability of kana the learner has just reviewed and stretch their intervals on no new evidence.
- **Short meanings** (content). Each word gets a short meaning for the lists, the first gloss of its first sense, and keeps the full one for the card.
  - Brackets are not removed by rule, since they tell homonyms and senses apart (`bow (weapon)`, `bow (greeting)`).
  - A small override file beside the pipeline, as the word exclusion list is, sets the short meaning of a word after the maintainer has read them, each entry with its reason. The chunks stay output of the pipeline (D19).
- **Languages.** `en` and `ru` keep key parity of the interface strings only; the meanings of words stay English in both languages of the interface (O3).
- P12 changes neither the log, nor the sync format, nor the IndexedDB schema.
- **Not in P12:** the sentences (P15); words as items of the model, tasks on their meanings and the vocabulary (P13). The 500 phrases of the pipeline stay as they are until P15.
- **Design first.** A design session in a workbench artifact ([Design workflow](../design/workflow.md)) comes before any code of these screens. Starting from the places of decision 152, it draws the words on `/` and in the summary, the number of words a row opens, the word card with its hidden reading, the words in the kana details, the list on "Progress", and the reading session with its offer on `/` and its end.
- Specified in full with its [phase plan](../archive/p12-plan.md) on 2026-12-11. The first load holds only the word card's host and the wiring that opens the new screens, as it holds the kana details' host: the card must open over any route.
- **Acceptance:**
  - the design export comes before any code of the screens of P12 and matches the code when the phase closes; the card, the list and the reading session work from the keyboard and are named for screen readers;
  - `en` and `ru` keep key parity of the interface strings, and the meanings of words are English in both;
  - unit tests: a word can be read exactly when its kana and its rules are introduced, and the set never shrinks as the log grows; the summary's words are those that became readable between the session's start and its end; the number of words of a row shows from 20 on and never below;
  - the reading session is offered only with the reason `none` and at least 25 words to read; a test shows that it writes nothing to the log and leaves the state of the model, the streak and the counters as they were; its round takes the kana read wrong, at most `ROUND_MAX`;
  - every word has a short meaning; every override names a word of the chunks and gives its reason (a build check); the build lists the short meanings with brackets or over 40 characters, and the maintainer read them;
  - nothing of P12 is in the first load but the word card's host and the wiring that opens the new screens, and every budget holds; with a 4× CPU slowdown, on a log of 40,000 answers, the home's insights with the words appear within 300 ms of the store being ready ([ADR 113](../adr/113-lazy-home-panels-and-the-home-line.md));
  - a keystroke of the reading session renders nothing, and the latency test holds;
  - an e2e goes from `/` through a session to the summary with its new words, then to a word card, whose reading Space shows, and to the details of one of its kana; another reads words from `/` with nothing due and finds the log as it was;
  - learning.md, metrics.md, content.md and frontend.md describe P12.
- **Closed** on 2026-12-12: [p12.md](../history/p12.md).

## P16 — Fixes from the UX audit

- Scope, agreed with the maintainer on 2026-12-14: what the UX audit of 2026-12-13 found. The [report of causes](../reports/2026-12-14-ux-audit-causes.md) explains its 49 items and adds 7 observations; the plan gives each of them a fix, or a reason to leave it as it is.
  - **Learning.** Two places are kept for the selected track, so a katakana session teaches katakana while hiragana are still learning. One wrong letter erased at once is a typo and no error, unless it named a kana that looks like the one asked. A session without an answer or an introduction counts as none.
  - **The task screen.** After a wrong letter Enter shows the answer, as Esc does, and the mnemonic of the kana comes with it. A wrong choice shows the romaji of the card picked and of the right one.
  - **"Back"** closes what is on top: a dialog, a session, an end screen.
  - **The home.** The forecast is read from the log, so it no longer moves from minute to minute. The reason and the outline are of one moment, and the reason says when the session goes on to the next rows. A mixed-up kana is weak no more after 3 right typed answers in a row.
  - **"Progress".** The statistics stand above the words, the activity counts tasks, and every row of words shows how many of its words can be read.
  - **The placement test.** Its result gives the total of the track, the number of this test and the kana it did not count.
  - **Texts and small bugs** of all screens.
- It comes before P13 and P15. The number is new so that the later phases keep theirs.
- P16 changes neither the events of the log, nor the sync format, nor the IndexedDB schema.
- Specified in full with its [phase plan](../archive/p16-plan.md) on 2026-12-14. It adds no screen, so its design changes go straight into the design system ([a small change](../design/workflow.md#a-small-change)).
- **Acceptance:**
  - the places: with five hiragana learning, a katakana session introduces two katakana (unit test), and every line of P9 and P11 in `packages/sim` is met;
  - the typo: one wrong letter erased before the next key is a slip in a recall, a build, a word, a run and a row of the test, and an error when it named a kana that looks like the one asked;
  - an empty session: entering a session and leaving it without an answer or an introduction writes nothing to the log, and "since the last session" stays as it was;
  - Enter after a wrong letter shows the answer, and without one does nothing;
  - the choice: a wrong one shows the romaji of the card picked and of the right one, a right one shows none;
  - the hot path: a keystroke, a wrong letter, a Backspace and a reveal render nothing, and the latency test holds;
  - "Back", the link `learn` and the logo lead from a dialog, a session and an end screen to what is under them, never out of the site, and no answer is lost (e2e);
  - the forecast: one log gives one forecast at any moment of the hour after its last task, and without answers it changes at most once when that hour ends and then once a day;
  - one moment: the home plans its reason and plays its outline together, and the reason names the rows after the first when the session introduces kana of them;
  - "Progress": the number of a day is the number of tasks its sessions showed; every row of words has both its numbers; the page keeps its track and its folded rows while the tab lives;
  - the test result shows the total of the track, the number of a continued test and the kana not counted;
  - every item of the report has its outcome in the plan, and the closing pull request checks each on the production build;
  - the changes of the screens are approved in the design system before any of their code, and the export matches the code when the phase closes; every state of a task fits 280 px above a phone's keyboard at 360 px; `en` and `ru` keep key parity;
  - every budget holds;
  - learning.md, metrics.md, frontend.md, content.md and storage-sync.md describe P16.
- **Closed** on 2026-12-19: [p16.md](../history/p16.md).
