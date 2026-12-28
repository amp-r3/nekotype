# P10: Sound

The specification of P10, fixed on 2026-12-28. P10 comes before the release ([P14](phases.md#p14--polish-and-release)). **Everything here is planned (P10); none of it is built.** Why the tasks are these is in [ADR 141](../adr/141-sound-tasks-listening-words-by-ear-and-no-dictation.md), where the sounds come from in [ADR 140](../adr/140-kana-sounds-from-designed-voices-under-cc0.md).

Until P10 a learner meets every kana and word through romaji and never hears one. P10 lets the learner hear each kana from its introduction, asks for kana by ear, and then does the same for the words and sentences the learner already meets.

## Scope

**Part A, the kana.** It is complete and can ship without part B.

1. Every learnable kana is heard in the tasks of a session.
2. **Listening:** a kana is played, the learner picks it from four.
3. Two voices, chosen in the profile, and a switch of the sound on each device.
4. `listen` in the kana details, and how well the kana is known by ear.
5. The mnemonics are checked against the sounds (O15).
6. `/about` says that the voices are synthetic.

**Part B, the words and the sentences.** It begins only after [a trial](#the-trial).

7. The words of [the set](learning-words.md#the-set) and the [sentences](learning-sentences.md) are heard where they are read.
8. **`Which one did you hear?`:** a word is played, the learner picks its spelling.
9. The new words of a word session are asked by ear in its round.

## Out of scope

- **Dictation of a single kana, and か or が as a task of its own** ([ADR 141](../adr/141-sound-tasks-listening-words-by-ear-and-no-dictation.md)).
- Sounds for the words outside the set: they stay silent, in the kana session too ([backlog](backlog.md)).
- A check of the learner's speech, speech synthesis on the device, a choice of speed, a volume control.
- A session of listening alone, a schedule of its own for listening, two voices in one session.
- Sound in the placement test and in a fluency run.

## The voice and the switch

Two rows of the Learning section of [the profile](navigation.md), after the strictness:

| Row               | Control                                    | Default  | Kept                         |
| ----------------- | ------------------------------------------ | -------- | ---------------------------- |
| `sound` / `звук`  | a switch                                   | on       | on the device, never synced  |
| `voice` / `голос` | `female` / `женский` or `male` / `мужской` | `female` | in the settings, with a sync |

- **Pressing a voice plays か in it,** the one already chosen too, so the learner chooses by ear.
- **A session keeps the voice it began with.** Another choice holds from the next session.
- **The switch belongs to the device,** because a phone silenced on a bus must not silence the computer at home. Its hint says so.
- **Off** silences what plays by itself and takes the tasks by ear out of the session. What the learner asks for by a button (`listen`, a voice) plays all the same.

## The kana details

The dialog of a kana ([Progress](progress.md#kana-details)) opens from the table of `/progress`, the home, the summary and the word card, and has everywhere:

- **`listen` / `послушать`,** a button beside `draw` (design decision 186). It plays the kana in the chosen voice, each press from the start, also while the switch is off.
  - Opening the dialog plays nothing.
  - The sound loads when the dialog opens. Until it is in, and after a failure, the button is disabled, and the next opening asks again, as for `draw`.
  - It is reached with `Tab` and pressed with `Enter` or `Space`; the focus stays on it, so another press repeats the sound.
- **The row `by ear` / `на слух`,** after the recognition: the share of right answers of the listening tasks, as `78% · 14 of 18, all time`. Without an answer it says so, as every row does.

ぢ, づ and を sound as じ, ず and お, and their details play those files.

## What is heard in a session

| Task                                                                             | The sound                                                             |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| An introduction of a kana                                                        | its kana, at once when the task is shown                              |
| A recall, a build                                                                | the right kana, when the answer ends, a wrong and a revealed one too  |
| A recognition, a contrast, a transfer, "hiragana or katakana?", "find the error" | the kana asked, after the choice                                      |
| Listening                                                                        | the kana asked, when the task is shown and again after a wrong choice |
| A word, a rule introduction, a sentence                                          | nothing in part A; [part B](#where-words-are-heard)                   |
| A fluency run, a row of the placement test                                       | nothing: the kana follow each other faster than their sounds          |

- **The sound never gives the answer:** before it, only an introduction and a task by ear play anything.
- **One sound at a time.** A new sound stops the one before. Only the sound of an introduction or of a task by ear waits for the end of the last one, which is about 0.1 s at most: the task itself is on the screen at once.
- **Nothing waits for a sound.** One that has not loaded or fails is skipped.

## Listening

- **The task.** The caption `which kana do you hear?` / `какую кану вы слышите?`, a large button in the place of the prompt that plays the sound again, and four kana, chosen with `1`–`4`, a click or a tap. No romaji stands anywhere before the answer, for a screen reader neither.
- **After a right choice** the session goes on as after a recognition. **After a wrong one** the answer is held: the kana chosen and the right one have their romaji, the right one is played, and pressing either card or its number plays that kana, so the two can be compared. `Enter`, `Space`, `next` and a click elsewhere go on.
- **When.** Where the plan gives a learning kana a choice in place of a recall, and neither a contrast nor "hiragana or katakana?" takes that place, half of these tasks are listening, drawn with the session's `Rng`. So a kana with parts (が, きゃ) is asked by ear too, in place of a part of its builds. A review stays a recall.
- **Only when it can be heard:** the switch is on, the browser lets the page play, and the sound has loaded. Otherwise the plan gives the task it gives today.
- **The options** are introduced kana of the same track, taken in this order:
  1. at most one it was confused with, the most frequent first;
  2. at most one that differs only by ゛ or ゜: か and が, は, ば and ぱ, きゃ and ぎゃ;
  3. at most one that looks like it;
  4. from its row, then any other.
- **Never two kana that sound the same:** じ and ぢ, ず and づ, お and を, and also ヴァ and バ, ヴィ and ビ, ヴ and ブ, ヴェ and ベ, ヴォ and ボ, which many speakers say alike. With fewer than three others to choose from the task is not given.
- **The grade** is the one the model has for it: "hard" when right, "again" with the confusion when wrong ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), point 4). The answer time runs from the start of the first sound. Hearing it again is free and is not recorded.

## The controls in a session

- **`listen again` / `ещё раз`:** `Space`, and a button. In an introduction, where `Space` does nothing today, and in every task by ear before its answer. On a held answer `Space` goes on, as everywhere.
- **`can't listen now` / `не могу слушать`:** `Esc`, and a button, in every task by ear. The task the plan would give without sound takes its place, for the same kana. Nothing is recorded, no error is counted, and no other task by ear comes until the session ends. It does not turn the switch.
- **The switch** stands in the session line as an icon, the same switch as in the profile. Turned off during a task by ear, it does what `can't listen now` does.

This changes the rule of the design system that a session has no sound controls. A phone needs them most: on an iPhone the silent mode mutes the sound of a page, and the page cannot find out.

## Loading and playing

- **The files** are served from `/assets/` under names with a hash, so a sound is fetched once and a new version of it always arrives. The first load asks for none.
- **What is fetched.** While the switch is on, on idle after the session runtime, in the chosen voice: first the kana the next session can ask for (due, learning, the next five new ones), then the other introduced ones. With the browser's data saver only the first group.
- **The first sound.** A browser lets a page play only after an action. So the code of the sound loads on idle while the home is open, and the press that starts a session also opens the sound; otherwise the first introduction on an iPhone could be silent.
- **Silent mode and music.** The page asks for the `ambient` kind of sound where the browser knows it: the silent mode is respected and the music of another app goes on. Checked by hand on a phone.
- **Offline** a session has the sounds already loaded, and ordinary tasks in place of those by ear for the rest.
- **The hot path stays:** a key that ends an answer only starts a sound that is ready. Decoding, fetching and choosing happen outside the key handler ([Frontend](frontend.md#hot-path-d16)).

## Mnemonics

The mnemonics of the 46 basic kana of both scripts, English and Russian, are read beside their sounds (O15), し, ち, つ, ふ and the ら row first. A text that suggests another sound is written again. Claude makes the list of doubtful texts, the maintainer decides on each by ear.

## Words and sentences

### The trial

Kana are read well by these voices; nobody has heard them read words. So part B begins with a trial, before any of its code:

- **30 words of the set and 5 sentences** in both voices: at least 8 words with っ, 8 with ー or a long vowel, 6 with ん and 4 with a small ゃ, ゅ or ょ.
- **The accent is checked against a dictionary** of Japanese pitch accent, besides the ear. The dictionary only checks, and nothing of it is shipped.
- **It passes** when in each voice the maintainer accepts at least 27 of the words and 4 of the sentences, after at most one new reading of each.
- **If it fails,** P10 closes with part A, and part B goes to the [backlog](backlog.md).

After the trial all the words of the set and all the sentences are made in both voices. As with the kana, a file enters the set only once the maintainer has heard it. They are under CC0 too. The tools of [kana-sounds](../../packages/content/kana-sounds/README.md) stay in the repository until the phase closes.

### Where words are heard

- **A word of the set,** in the kana session, the reading and the word session: when its last kana is typed. In a word session this comes before the question; it says nothing of the meaning.
- **A rule introduction** prefers an example that has a sound, because っ and ー are length, which is best learned by ear. It is played when the task is shown.
- **The word card** has `listen` once its reading is shown, not before: the learner reads first.
- **A sentence** in the reading session: when its line is typed, before its translation, with `listen again` as a button in both steps that follow.
- Both spellings of a word (ばか and バカ) share a sound. A word without one is silent and has no button.

### `Which one did you hear?`

- **The task.** A word of the set is played; the learner picks its spelling from three, with `1`–`3`: ビール, ビル, ピール. The caption is `which one did you hear?` / `что вы услышали?`.
- **The wrong spellings are made by rule,** because the word lists hold only three pairs that differ by っ or ー. Each differs from the word in one place:
  1. っ or ー is taken out or put in, or a long vowel is made short;
  2. か becomes が, or the other way round, and so on for every such pair.

  At least one is of the first kind when the word allows it. A spelling that sounds like the word (おう and おお, ず and づ), or that Japanese cannot have (っ at the start, before a vowel or, in hiragana, before が, だ or ば), is never made. A real word may be, as ビル is.

- **When.** At most two in a kana session, in the places for words, once the kana and the rules of all three spellings are introduced. Its meaning is shown nowhere, so words left to the word session may be asked.
- **After a wrong choice** the two spellings stand with their readings and one line names the difference; the word can be played again.
- **It moves no schedule:** no memory, no rule error, no confusion. It counts as a task and as an answer of the day.

### The round of a word session

Each word introduced in the session comes back once in its round ([The word session](learning-words.md#the-word-session)). With sound the word is played and its text is hidden until the answer; the learner chooses the meaning as today, and `Esc` stays `I don't know`. `can't listen now` is a button here and shows the text. The answer is recorded as today and moves neither the count nor the memory, so the rules of learning a word do not change. Words answered wrong come back with their text.

## Data and storage

- **Settings:** `learn.voice` (`'calm'` for the female voice, `'male'`) comes in and `learn.sound` goes out. A document with the old key is read without it and one without a voice gets the default, on the client and the server.
- **The switch** is a key of `localStorage`, `nekotype:sound`, beside the language, and "Reset progress" keeps it.
- **The log:** `listening` is used as it is. `pair` becomes the event of `Which one did you hear?`: `k` is the kana or the rule in which the spellings differ, `w` the word. `dictation` leaves the list of tasks. The formats of the log and the sync get new numbers; the local data are reset, as before the release ([ADR 061](../adr/061-schema-reset-before-release.md)).
- **Statistics** keep for each kana the number of its listening answers and of the wrong ones.

## Architecture notes

- **`packages/engine`:** a kana entry has a `sound`, the name of its file. It is its first spelling, except ぢ, づ and を. The matcher never reads it.
- **`packages/model`:** the listening task in the session plan, its count in the statistics, `pair` without effects. The plan is told which sounds can be heard and asks nothing of the browser.
- **`packages/sim`:** `run p10`, planned (P10), prints the lines of acceptance 3 with listening answered as a recognition.
- **`packages/content`:** the build takes the files of `kana-sounds/mp3` and stops when a kana of the table has no file in a voice.
- **`apps/web`:** the provider in `shared/lib/audio`, planned (P10), is a chunk of its own in place of the silent one. `play` stays without a result and without an error.
- **Budgets** ([Budgets and quality](quality.md)): a kana file at most 10 KB, a word 20 KB, a sentence 40 KB, the last two confirmed by the trial. No sound is in the first load.

## The design session

It comes before the code of the screens and draws, at 360px and on a desktop: the two rows of the profile; `listen` and the row `by ear` in the kana details; the listening task before the answer, right, wrong and with no sound; the switch and the two controls in a session; `Which one did you hear?`; the question by ear; `listen` on the word card; the button in the steps of a sentence, whose rows on a phone are full already.

## Scenarios

| Situation                                             | What happens                                                                                   |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| The very first session                                | あ is heard as it appears; listening comes once four kana with different sounds are introduced |
| が is being learned, か is known                      | "ga" is played and か is among the options                                                     |
| `can't listen now` on が                              | The build か + ゛ takes its place, and no task by ear comes until the end of the session       |
| The iPhone is in silent mode                          | Nothing is heard; `can't listen now` saves the task without an error                           |
| The switch is off, `listen` is pressed in the details | The kana is heard                                                                              |
| The voice is changed on the phone                     | The computer has it after a sync, from the next session on                                     |
| The sound is turned off on the phone                  | The computer goes on sounding                                                                  |
| The network is lost before the sounds are in          | The session is that of today, without sound                                                    |
| Fast typing                                           | The sound of the last kana is cut by the next one, and no task waits                           |
| A word outside the set in the kana session            | It is silent                                                                                   |
| ちょっと in a word session, new today                 | Read and heard at its introduction, asked by ear in the round                                  |

## Acceptance

Part A:

1. Every learnable kana of both scripts has a sound in both voices, and じ/ぢ, ず/づ and お/を share a file; the build fails on a missing one, `check-budget.mjs` on one over its limit or in the first load.
2. With a fake provider, each task plays what [the table](#what-is-heard-in-a-session) says and when; nothing plays by itself while the switch is off.
3. On the simulator, with the lines of P9 met: a beginner has a mean of at least 2 listening tasks a session over the first 30 days, days 14–30 included.
4. Tests of the plan and the options: the share, a kana with parts, the order of the options, no two that sound the same in either strictness, and today's plan when nothing can be heard.
5. `can't listen now` writes no event, and no task by ear follows in the session.
6. The profile chooses the voice, plays it, and syncs it; the switch stays on its device.
7. `listen` in the kana details plays the chosen voice from every place that opens the dialog, also with the switch off; it is disabled while the sound is missing, and works with the keyboard alone.
8. A sound that fails or is late delays no task; the latency budgets hold with the sound on.
9. By hand, recorded in the pull request: the first introduction is heard in iOS Safari and Android Chrome; silent mode and music in the background behave as [above](#loading-and-playing).
10. `/about` says that the voices are synthetic and names both models; every mnemonic was checked against its sound.

Part B:

11. The trial is recorded with its result; every file of the words and sentences was accepted by the maintainer.
12. `Which one did you hear?` is given for every word that allows it with three spellings that sound different, and changes no kana, rule or word in the state.
13. The question by ear records what the question of the round records today, and the lines of `run p13` hold.
14. Every step fits 280px above the on-screen keyboard at 360px, in both languages.

Both: every text exists in English and in Russian, and a screen reader can do every task by ear without being told the answer.
