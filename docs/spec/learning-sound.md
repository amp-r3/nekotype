# Learning: sound

How kana, words and sentences are heard, and how they are asked by ear. **The kana are built;** [the words and the sentences](#words-and-sentences) are planned (P10). What the phase must deliver, in which order, and its acceptance items are in [Phases](phases.md#p10--sound). Why the tasks are these is in [ADR 141](../adr/141-sound-tasks-listening-words-by-ear-and-no-dictation.md), where the sounds come from in [ADR 140](../adr/140-kana-sounds-from-designed-voices-under-cc0.md).

Until P10 a learner meets every kana and word through romaji and never hears one. The kana come first (part A of the phase); [the words and the sentences](#words-and-sentences) are its part B, which waits for [a trial of the voices](phases.md#the-trial-of-the-voices).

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
- **Where it stands:** before `draw`, both under the mnemonic; below 640px, and at any width for a kana of two characters, in a row of their own under the boxes and the mnemonic.
- **The row `by ear` / `на слух`,** after the recognition: the share of right answers of the listening tasks, as `78% · 14 of 18, all time`. Without an answer it says so, as every row does.

ぢ, づ and を sound as じ, ず and お, and their details play those files.

## What is heard in a session

| Task                                                                             | The sound                                                             |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| An introduction of a kana                                                        | its kana, at once when the task is shown                              |
| A recall, a build                                                                | the right kana, when the answer ends, a wrong and a revealed one too  |
| A recognition, a contrast, a transfer, "hiragana or katakana?", "find the error" | the kana asked, after the choice                                      |
| Listening                                                                        | the kana asked, when the task is shown and again after a wrong choice |
| A word, a rule introduction, a sentence                                          | [below](#where-words-are-heard); nothing until part B                 |
| A fluency run, a row of the placement test                                       | nothing: the kana follow each other faster than their sounds          |

- **The sound never gives the answer:** before it, only an introduction and a task by ear play anything.
- **One sound at a time.** A new sound stops the one before. Only the sound of an introduction or of a task by ear waits for the end of the last one, which is about 0.1 s at most: the task itself is on the screen at once.
- **Nothing waits for a sound.** One that has not loaded or fails is skipped. That of an introduction still plays when it arrives before the answer.
- **An answer drops the sound of its introduction** when it has not started yet, and leaving the session stops the one that plays. The sound of the last answer goes on over the summary.

## Listening

- **The task.** The caption `which kana do you hear?` / `какую кану вы слышите?`, a large button in the place of the prompt that plays the sound again, and four kana, chosen with `1`–`4`, a click or a tap. No romaji stands anywhere before the answer, for a screen reader neither.
- **After a right choice** the session goes on as after a recognition. **After a wrong one** the answer is held: the kana chosen and the right one have their romaji, the right one is played, and pressing either card or its number plays that kana, also with the switch off, so the two can be compared. The romaji of the kana asked takes the place of the button, and a pair that looks alike has its difference named, as after a recognition. `Enter`, `Space`, `next` and a click elsewhere go on.
- **When.** Where the plan gives a learning kana a choice in place of a recall, and neither a contrast nor "hiragana or katakana?" takes that place, half of these tasks (`LISTENING_SHARE`) are listening, drawn with the session's `Rng`. So a kana with parts (が, きゃ) is asked by ear too, in place of a part of its builds. A review stays a recall.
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
- **`can't listen now` / `не могу слушать`:** `Esc`, and a button, in every task by ear. The task the plan would give without sound takes its place, for the same kana. Nothing is recorded, no error is counted, and no other task by ear comes until the session ends. For 400 ms the task in its place shows no answer, so a double press is not `I don't know`. It does not turn the switch.
- **The switch** stands in the session line, before `leave`, of every session but the placement test, which has no sound. It is a speaker without a word, crossed when off; `sound is on` / `звук включён` or `sound is off` / `звук выключен` shows under the pointer and with the focus of the keyboard. Turned off, it stops what plays at once. It is the same switch as in the profile, and turned off during a task by ear, it does what `can't listen now` does.

A phone needs these controls most: on an iPhone the silent mode mutes the sound of a page, and the page cannot find out; on Android it does not mute it, so the switch and the volume of the media are what silences a session.

## Loading and playing

- **The files** are served from `/assets/` under names with a hash, so a sound is fetched once and a new version of it always arrives. The first load asks for none.
- **What is fetched.** While the switch is on, on idle after the session runtime, in the chosen voice: first the kana the next session can ask for (due, learning, the next five new ones), then the other introduced ones. With the browser's data saver only the first group. The start of a session asks again for what is not in, since it can come before the idle time, and so does turning the switch on. With the switch off nothing is asked for.
- **The first sound.** A browser lets a page play only after an action. So the code of the sound loads on idle while the home is open, and the press that starts a session also opens the sound; otherwise the first introduction on an iPhone could be silent.
- **Silent mode and music.** The page asks for the `ambient` kind of sound where the browser knows it: the silent mode is respected and the music of another app goes on. Chrome on Android does not know it: there a kana is heard in the silent mode too, and the music goes on. Checked by hand on Android; on an iPhone not yet.
- **Offline** a session has the sounds already loaded, and ordinary tasks in place of those by ear for the rest.
- **The hot path stays:** a key that ends an answer only starts a sound that is ready. Decoding, fetching and choosing happen outside the key handler ([Frontend](frontend.md#hot-path-d16)).

## Words and sentences

All the words of [the set](learning-words.md#the-set) and all the [sentences](learning-sentences.md) have a sound in both voices, under CC0 as the kana. A file enters the set only once the maintainer has heard it. The words outside the set are silent, in the kana session too.

### Where words are heard

- **A word of the set,** in the kana session, the reading and the word session: when its last kana is typed. In a word session this comes before the question; it says nothing of the meaning.
- **A rule introduction** prefers an example that has a sound, because っ and ー are length, which is best learned by ear. It is played when the task is shown.
- **The word card** has `listen` once its reading is shown, not before: the learner reads first.
- **A sentence** in the reading session: when its line is typed, before its translation, with `listen again` as a button in both steps that follow.
- Both spellings of a word (ばか and バカ) share a sound. A word without one is silent and has no button.

### Long and silent vowels

The learner types `arigatou` and `desu` and hears a long "o" and "des". One line says so after the first word that differs (O22), planned (P10):

| Written                                             | What the line says        |
| --------------------------------------------------- | ------------------------- |
| おう: う after a kana that ends in "o" (ありがとう) | the vowel is one long "o" |
| えい: い after a kana that ends in "e" (たいてい)   | the vowel is one long "e" |
| です and ます in a sentence                         | the `u` is hardly heard   |

- **Once for each of the three on a device,** unlike the line on a particle, which stands there every time: the keys do not change, so nothing has to be looked up again. What was told is kept in `localStorage`, as the list of the sentences read is, and "Reset progress" clears it.
- **Only after a sound:** a word that was not played shows no line, and the next one that is played does.
- **Its place** is that of the line on a particle: with the meaning of a word, among the notes of a sentence, after the others. In a word session it comes after the question.
- **One at a time.** An answer shows one such line at most, and a sentence that has three notes already shows none, because a phone has no room for a fourth. The next word or sentence shows it then.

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

- **Settings:** `learn.voice` is `'calm'` for the female voice or `'male'`. The client reads an older document without its `learn.sound` and gives one without a voice the default; the server passes on what it holds ([Storage and sync](storage-sync.md#local-storage-d18)). The profile changes the voice.
- **The switch** is a key of `localStorage`, `nekotype:sound`, `on` or `off`, beside the language; any other value, and none, is on. "Reset progress" and sign-out keep it. Another open tab follows from its next load.
- **The log** is of format 7 ([ADR 143](../adr/143-log-and-sync-format-7-and-the-facts-of-a-session.md)). `listening` was there before; `pair` is the event of `Which one did you hear?`: `k` is the kana or the rule in which the spellings differ, `w` the word. A session says whether the switch was on ([Metrics](metrics.md#data-model)).
- **Statistics** keep for each kana the number of its listening answers and of the wrong ones (`byEar`).

## Architecture notes

- **`packages/engine`:** a kana entry has a `sound`, the name of its file. It is its first spelling, except ぢ, づ and を. The matcher never reads it. `soundOf` gives the name of a kana, `soundName` that of a word, and `heardAs` one name for the kana that sound alike.
- **`packages/model`:** the listening task in the session plan, its count in the statistics, `pair` without effects. The plan is told which sounds can be heard and asks nothing of the browser.
- **`packages/sim`:** `run p10` prints the lines of [acceptance 3](phases.md#acceptance) with listening answered as a recognition.
- **`packages/content`:** the build copies the files of `kana-sounds` and `word-sounds` into the app and stops on a missing one, on one that nothing names and on a word or a sentence that the maintainer has not accepted ([content.md](content.md#build-checks)).
- **`apps/web`:** `play` has no result and never fails.
  - **`shared/lib/audio`:** `openAudio()`, which a press calls, belongs to the first load; the player, one sound at a time, loads later.
  - **`entities/prompt`** knows the files of each voice, a chunk for the kana, one for the words and one for the sentences, the last two loaded with the first key of their kind. It plays both voices on one player. A word has a sound by its key in the set, never by the name of a file: まま has the name of ママ and is silent.
  - **The provider of a session** plays in the voice chosen when it opens; the placement test has a silent one. The core gives an introduction `late`, true until its answer, so its sound may arrive after the task; the sound of an answer has none and plays only when it is ready.
  - **Tests by ear.** The e2e tests (`e2e/lib/learn.ts`) and the scenarios of the design build (`design/app.ts`) find the right option by the romaji on the screen, and [listening](#listening) shows none. So they replace the audio of the page with one that plays nothing and keeps the names of the files asked for (`fakeSound` of `e2e/lib/sound.ts`), outside the page; without it a task by ear is refused. The sound is on by default, so all four configurations of Playwright turn the switch off (`soundOff` of `e2e/lib/sound.ts`), or listening would take the place of the tasks the tests expect; a test of the sound turns it on.
  - **The voice** plays when it is pressed again: `Segmented` reports each press (`onPress`), the chosen option too.
- **Budgets** ([Budgets and quality](quality.md)): a kana file at most 10 KB, a word 20 KB, a sentence 40 KB, the last two confirmed by the trial. No sound is in the first load.

## Scenarios

| Situation                                             | What happens                                                                                   |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| The very first session                                | あ is heard as it appears; listening comes once four kana with different sounds are introduced |
| が is being learned, か is known                      | "ga" is played and か is among the options                                                     |
| `can't listen now` on が                              | The build か + ゛ takes its place, and no task by ear comes until the end of the session       |
| The iPhone is in silent mode                          | Nothing is heard; `can't listen now` saves the task without an error                           |
| An Android phone is in silent mode                    | The kana is heard: the silent mode there does not mute a page                                  |
| The switch is off, `listen` is pressed in the details | The kana is heard                                                                              |
| The voice is changed on the phone                     | The computer has it after a sync, from the next session on                                     |
| The sound is turned off on the phone                  | The computer goes on sounding                                                                  |
| The network is lost before the sounds are in          | The session is that of today, without sound                                                    |
| Fast typing                                           | The sound of the last kana is cut by the next one, and no task waits                           |
| A word outside the set in the kana session            | It is silent                                                                                   |
| ちょっと in a word session, new today                 | Read and heard at its introduction, asked by ear in the round                                  |
