# Metrics and statistics

Learning measures how fast and how reliably the learner recalls each kana. Every answer is an event of the learning log ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md)); statistics and the model's state are folds of it. The keystroke-based WPM (keystrokes / 5) is removed (D12), and so are the speed tests on single kana (D25). The screen that shows the metrics is [Progress](progress.md).

## Learning metrics

| Metric                | Definition                                                                                                                                                                                                                                                                                                                                         | Shown in                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Answer                | A finished task of any type ([Learning tasks](learning-tasks.md)). An introduction is not an answer. Each answer is an event with the task type, the kana, its outcome, its time, whether the answer was revealed (a hint), the number of rejected keys, the wrong answer given and, in a word task, the word                                      | —                                    |
| Error                 | In recall, a rejected keystroke or Esc; in recognition, a wrong choice. An answer with an error is not `ok`. Its verdict is `wrong` unless it is a slip (see "Slip" below)                                                                                                                                                                         | Summary                              |
| Typing interval       | The time between two consecutive accepted keystrokes of one typed answer with no rejected key, no Esc and no Backspace between them. In a word and a run the interval from the last key of a kana to the first of the next one counts too                                                                                                          | —                                    |
| K                     | The median of the last `K_WINDOW` = 50 typing intervals of the device; `DEFAULT_K_MS` = 200 ms while fewer than `K_MIN_INTERVALS` = 20 are recorded                                                                                                                                                                                                | —                                    |
| Answer time, recall   | `max(t_first, t_last − (n − 1) × K)`, where `t_first` and `t_last` run from showing the task to its first and its last accepted keystroke, and `n` is the number of accepted keystrokes of the answer (A37). A build is timed the same way (#328), and so is each kana of a word, a run and a test row, from the key that ended the kana before it | Chart tooltip, summary, `/progress`  |
| Answer time, a choice | From showing the task to the answer. Recorded with the answer (A38 amended by A48). The daily median and the median answer time use recall answers only                                                                                                                                                                                            | —                                    |
| Median answer time    | The median of the answer times of a kana's last `RECENT_RECALLS` = 10 recall answers. The median of an even count is the mean of the two middle values                                                                                                                                                                                             | Chart tooltip, kana details, summary |
| Accuracy              | Answers not judged `wrong` / answers, over a kana's last `RECENT_RECALLS` = 10 recall answers: a slip counts as right (A53)                                                                                                                                                                                                                        | Chart tooltip, kana details          |
| Grade                 | What an answer is worth to the model: "again", "hard" or "good" (see "Grade" below). Worked out when the log is folded, never stored                                                                                                                                                                                                               | Model                                |
| Recognition accuracy  | Correct choices / choices, over all recognition answers of a kana in the log                                                                                                                                                                                                                                                                       | Kana details                         |
| Streak                | Consecutive local calendar days with at least one answer                                                                                                                                                                                                                                                                                           | `/`, `/progress`                     |
| Weak kana             | A learning kana with at least `WEAK_MIN_RECALLS` = 5 recall answers among its last 10 and accuracy below `WEAK_ACCURACY` = 0.8, or with unsettled confusions (see "Weak kana" below)                                                                                                                                                               | —                                    |
| Daily median          | The median answer time of all recall answers of a track on one local day                                                                                                                                                                                                                                                                           | `/progress`                          |

**Slip.** One rejected key that named no kana and no reveal, however long the answer took (A53, A55), in a recall, a build, a word's kana and a run's kana. One rejected key taken back with Backspace before any other key names no kana unless that kana looks like the one asked (a typo, #328). A slip is shown as a flash of the caret only and counts as right in the accuracy and the summary.

**Grade.** Wrong is "again"; a correct recall within its line is "good", a slower one or one with a hint "hard"; a correct recognition is "hard" (A48).

- **The line** is the pace of the answer's device: a streaming 90th percentile (`PACE_QUANTILE` = 0.9) of the device's correct recall times without a hint, once it has `PACE_MIN` = 20; before that the pace of every device, once that has 20; before either, every correct recall is good ([ADR 115](../adr/115-answer-time-graded-against-the-learners-pace.md)). An answer of 0 ms (the builds logged before P16) is not timed and does not move a pace (#328).
- **Build, fluency and the kana of a word** keep a pace of their own (`word`: the first kana of a word carries the time to start reading). A kana of a word is graded as a recall; a correct fluency answer slower than its line has no effect rather than "hard".
- **A slip** grades a recall, a build or a word's kana as a correct recall with a hint, "hard", with the credit (#328), and a fluency answer not at all, whatever its time (A55).
- **An error** in a build is "again" and names no confusion; a wrong contrast raises the confusion with the option chosen; a wrong hiragana-or-katakana answer grades nothing (A53, [ADR 124](../adr/124-the-fold-of-p9.md)).
- **A rule token** grades no kana. A kana of a placement test row has [rules of its own](learning.md#memory-and-phases).

**Weak kana.** The confusions of a learning kana make it weak when they sum to `WEAK_CONFUSIONS` = 2 or more, until it has `WEAK_CLEAR` = 3 typed answers in a row (recall, build, word, run, test row) not judged `wrong`: any answer judged `wrong` starts that count again, a right choice leaves it (#330). The count does not lift the weakness by accuracy. "Weak" labels the reason of Continue and never chooses a task (`isWeak` of `@nekotype/model`).

**Answer time (A37).** The first key shows only that the consonant was recognised (き and け both start with `k`), while the time to the last key includes typing speed, so し (`shi`) would always be slower than あ (`a`). Subtracting `(n − 1) × K` takes out the typing of the letters after the first, and the floor `t_first` keeps the answer time of a fast typist from dropping below the time of the first key. With K = 200 ms: あ typed at 800 ms gives 800; し typed at 800, 1000 and 1200 ms gives 800; き typed at 300 and 1100 ms gives 900.

- K is computed before the answer's own intervals are added. An answer time is stored as computed and is not recomputed when K changes.
- **Backspace** (design decision 205) takes the accepted keystroke it erases out of the answer and stays as a keystroke that is not accepted: it is no error (`misses` does not count it) and it breaks the intervals as a rejected key does. `t_first` is then the first accepted keystroke that stayed, so erasing the first letter never shortens the answer: its time still runs from the display. A rejected key it takes off the screen stays in the answer and still counts in `misses`; when it was the only one of its kana, with no reveal, the answer names no kana other than one that looks like the kana asked ([Learning](learning-tasks.md), #328).
- The keystrokes of a placement test row do not go into K: they are a first contact with the line, not the learner's typing ([ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md)).
- K is kept per device and is not synced, because typing speed depends on the keyboard. The intervals live in `meta` ([Storage and sync](storage-sync.md)).
- Answer times are capped at `ANSWER_TIME_CAP_MS` = 10,000 when they are recorded.
- If the tab is hidden while a task is shown, the task starts over when the tab is visible again: its input is cleared and its times restart. An error made before stays.
- Keys pressed before a task is shown are ignored.

**Local day.** A local calendar day is the number of days from 1970-01-01 to the date in the device's time zone at the moment of the answer. The day of an answer uses the time zone the device had when its session or test started (the `start`, `words` or `test` event carries it), so the days do not move when a device travels.

**Streak (A41).** A day is active when it has at least one answer; an introduction alone does not make a day active. The current streak counts the consecutive active days ending today, or ending yesterday while today has no answer yet; otherwise it is 0, so one missed day resets it. The best streak is the longest run of active days. Both are derived from the days of the log (the keys of `LogStats.days` with an answer).

**Daily median (A42, superseded in P7).** The fold keeps the recall answer times of each track and local day exactly, in fold order; nothing is bucketed and no day is dropped, however old. The day's median is the exact median of those times (the mean of the two middle times when there are an even number).

**What learning writes.** An introduction, an answer, the start and the end of a session, and the start of a placement test are appended to the log in IndexedDB after the key handler, never inside it ([Learning](learning-session.md)). A session's `start` is written with its first introduction or answer, at its time, and its `end` only after its `start`, so a session left without an event writes nothing (#329). Nothing derived from the log is written: the state is the fold of what is stored.

## Data model

The learning data is an append-only log of events ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), point 7); the types are in `packages/shared/src/types.ts`:

```ts
type Track = 'hiragana' | 'katakana';

// Identity and order: `at` is the device clock (never below the device's previous event),
// `dev` the log device id, `n` 1, 2, 3, … per `dev`.
type EventId = { at: number; dev: string; n: number };

type RuleKey = 'rule:sokuon' | 'rule:choon'; // っ and ー: no memory
type WordKey = `word:${string}`; // a word of the set by its main spelling, at most 64 characters
type SpareKey = `spare:${string}`; // a spare meaning by its `id`, at most 40 characters

// What a session was learned with; absent before format 7.
type Facts = { sound: boolean; lang: string; touch: boolean };

type LogEvent =
  | (EventId & {
      t: 'intro';
      k: KanaKey | RuleKey | WordKey; // a word: its meaning was shown
      mnemonic?: boolean; // of a kana: its introduction had one; absent before format 7
    })
  | (EventId & {
      t: 'answer';
      task: TaskKind; // 'recall', 'recognition', …, 'place' (a kana of a placement test row)
      k: KanaKey | RuleKey; // a rule only for a rule token of a word and for `pair`
      ok: boolean; // typed: no rejected key and no reveal; a choice: the right one
      ms: number; // answer time, integer, 0–10,000
      hint: boolean; // the answer was revealed (Esc, "I don't know"); never with `ok`
      wrong: KanaKey | null; // the option chosen, or the kana the typed romaji matched
      alt: KanaKey | null; // the other option of a contrast, or the romaji `mismatch` showed
      misses: number; // rejected keys, 0–9; 0 for a choice; a rule's: its rule errors
      w: string | null; // the reading of the word, of `pair` its text, at most 32 characters; else null
    })
  | (EventId & { t: 'start'; tz: number; facts?: Facts }) // `tz`: the device's UTC offset in minutes
  | (EventId & { t: 'end' })
  | (EventId & { t: 'test'; tz: number; track: Track; facts?: Facts }) // a placement test: no session
  | (EventId & { t: 'words'; tz: number; facts?: Facts }) // a word session: no `start`, and no end event
  | (EventId & {
      t: 'meaning';
      k: WordKey;
      q: 'known' | 'check' | 'round'; // `known`: after "I already know it"; `round`: moves nothing
      a: 'right' | 'wrong' | 'unknown';
      ms: number; // from the question shown to the answer, integer, 0–10,000; no rule reads it
      wrong: WordKey | SpareKey | null; // the meaning chosen; null unless `a` is `wrong`
    });
```

- **The state is a fold.** `foldLog` of `@nekotype/model` applies the events in order (time, then device id, then `n`) to an empty state and gives the memory of each kana, the learner's values and the statistics; it is never stored or synced. The screens read `describe(state, stats)`: each kana's state, due and next review time, last 10 recall answers, median, accuracy, recognition counts and confusions; the statistics hold the per-day answers, the counts of sessions started and finished, and for each kana the number of the session that introduced it (`introducedIn`: the count of `start` events folded when the kana entered the state, so 0 before any start).
- **The facts of a session** ([ADR 143](../adr/143-log-and-sync-format-7-and-the-facts-of-a-session.md)): whether the switch of the sound was on, the language of the interface (two letters) and whether the main pointer was a finger, as they were when the session started; of a test, when its first row was recorded. An introduction of a kana says whether it had a mnemonic. No rule reads them: they are kept to tell later whether the sound and the mnemonics help. Before the sounds of a session played (P10) `sound` was always false.
- **An answer of `pair`,** the task `Which one did you hear?`, planned (P10): `k` is the kana or the rule in which the spellings differ. It is a task and an answer of the day, and its word is a recent one; it moves no kana, rule or confusion.
- **The answers by ear.** For each kana the statistics keep the number of its `listening` answers and of the wrong ones (`byEar`), beside `KanaLog` and not in it.
- **The events of a word session** ([ADR 139](../adr/139-log-and-sync-format-6-and-the-meaning-event.md)). `words` is written with the first event of the session, at its `at`. The reading of a word is logged as in a kana session, one `answer` per kana, and the `meaning` event follows with an `at` of its own. `words` sets its device's zone as `start` does and is no session in the counts.
- **The state of a word** ([Words](learning-words.md)). The fold keeps, for each word that is not new, its phase (`known`, `learning`, `learned`), its right checks, the memory of its meaning, the time and local day of its introduction or last check that counted, the day it took a place and the meanings chosen instead of its own; and `wordsBest`, the most words learned at the start of a word session. A meaning is no answer in the per-day answers: the reading before it makes the day active. A question of the round is a task of its own; an introduction and any other question belong to the task of their reading.
- **The placement test in the statistics** ([ADR 137](../adr/137-log-and-sync-format-5-and-the-placement-answer.md)). They hold the `test` events of each track (`tested`) and the row of the last `place` answer of each track in the fold's order (`testedTo`, null before any); the view gives from it the row a new test continues from (`continueFrom`): the first later row of the track with a kana not introduced, null when there is none and while the track has no kana introduced. A `test` event sets its device's zone as `start` does and is no session. For each kana a `place` answer introduced, the statistics keep the number of its test, `tested` of its track at that answer (`placedIn`): the forecast history drops a forecast shown with fewer tests ([Learning](learning.md#forecast)).
- **The order of introduction** (P12). For each kana and rule in the state, the statistics keep the number of the fold's task at which it first entered the state (`introOrder`): a kana by its `intro`, by an answer that finds it new or by a right `place` answer; a rule by its `intro` or its first answer, whichever the fold meets first. The kana of one task share its number, as the kana of a placement test row do. The largest number among a word's kana and rules is when the learner could first read it ([Learning](learning-session.md#the-session-plan)); the newest words on `/` and the words a session made readable come from it.
- **The counts of P16** (#330). For each introduced kana the statistics keep its typed answers in a row not judged `wrong` (`rightInARow`): any answer on the kana judged `wrong` sets it to 0, a right choice leaves it; the right `place` answer that introduces a kana is its first. For each local day they keep its tasks by the fold's count (`dayTasks`): an introduction, a word, a run and a row of the placement test are one task each, the events of one task count once, on the day of its first event. Both stand beside `KanaLog` and `DayLog`, not in them.
- **Confusions** count, for each ordered pair (kana asked, kana given), the wrong answers; they replace the old `mixups`.
- The raw keystroke log MUST NOT be persisted: an event holds the outcome and the time, never the keys.

## Screens

- **Session summary:** see [Learning](learning-home.md#session-summary).
- **`/progress`,** the details of a kana and the card of a word: see [Progress screen](progress.md).
