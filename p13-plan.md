# P13 plan: words in kana

Working file of phase P13 ([phases.md](docs/spec/phases.md#p13--words-in-kana)), written by the [phase plans guide](docs/guides/phase-plans.md). Where it and the spec disagree, the spec wins until a pull request of the phase changes the spec.

**So far it holds the design brief only**, with the sections the design session needs. The decisions, the rules, the pull requests and the risks (sections 3, 5, 7 and 8 of the guide) are written once the design is approved, because they name what it chose.

## 1. Goal and scope

The learner sees a word written in kana and knows what it means. The rules are in [Learning: words](docs/spec/learning-words.md); the scope, what is left out and the acceptance items are in [phases.md](docs/spec/phases.md#p13--words-in-kana). The brief does not repeat them: read both first.

## 2. What was checked

Written on 2026-12-22 against `main` at b265dac and the design system at version 1797674637-0bd2. Its decisions, tokens and components are those of the export in `docs/design/source/`; two README files of the export differ by one sentence each, which waits for the next export. The last design decision is 225.

- **The tables.** 373 words: 214 hiragana, 159 katakana; 12 have a second spelling. 102 spare meanings.
  - A word has 2 to 8 kana, 84% of them 2 to 4. The longest is ガソリンスタンド.
  - A meaning has a median of 9 characters in both languages. The longest are 35 in English (つく) and 34 in Russian (どの); 44 English and 42 Russian ones are over 20.
  - 46 words have a hint in English and 47 in Russian, 13 of them in one language only. The longest are 63 characters (いくら) and 60 (the hint of これ).
  - Every character of the meanings and hints is in the font subsets.
- **The phone.** A task has 280 px above the keyboard (design decision 161); the highest state takes 277 today. A rough question was put into the frame of `ScreenLessonKeyboard` and measured at 360 px, with the longest Russian meanings at 14 px:

  | Layout                                                               | Height, px |
  | -------------------------------------------------------------------- | ---------- |
  | four options in rows, the word at 32 px, no reading                  | 360        |
  | two by two, the word at 48 px, with its reading                      | 312        |
  | two by two, the word at 32 px, with its reading                      | 288        |
  | the same without the reading (calculated)                            | 272        |
  | an error, all four kept, the word at 32 px, reading, a 2-line hint   | 328        |
  | an error, only the two meanings, the word at 48 px, reading, 2 lines | 298        |
  | the same with the word at 32 px and no reading (calculated)          | 258        |

- **The width of an option.** At 15 px on a desktop, four options in one row break 24 of the English and Russian meanings into 3 or 4 lines; two by two at 480 px no meaning takes more than 2 lines, and in rows each takes one.
- **The sizes of a session**, from a run of `packages/sim` (a beginner who starts katakana at 46 hiragana, 4 learners, 200 days; median / 90% / most). `New` counts the words said to be known too.

  | Days    | Tasks        | Round      | New        | Learned   | Wrong meanings | Learned in all |
  | ------- | ------------ | ---------- | ---------- | --------- | -------------- | -------------- |
  | 1–20    | 10 / 14 / 20 | 2 / 5 / 8  | 1 / 3 / 4  | 0 / 3 / 6 | 1 / 3 / 6      | 0–25           |
  | 21–54   | 14 / 23 / 30 | 2 / 5 / 7  | 0 / 5 / 9  | 0 / 5 / 9 | 0 / 3 / 7      | 22–126         |
  | 55–130  | 17 / 30 / 30 | 2 / 5 / 10 | 0 / 5 / 11 | 1 / 5 / 9 | 1 / 4 / 9      | 112–373        |
  | 131–200 | 9 / 19 / 30  | 0 / 1 / 3  | 0          | 0 / 1 / 3 | 0 / 1 / 3      | 368–373        |
  - The first word session comes on day 2, and in the first 20 days at least one in ten has a single task.
  - After 59% of the kana sessions no word is waiting.
  - 41% of the word sessions end with no new word, no word learned and no wrong meaning.

## 4. Design brief

For M1, in a workbench `Nekotype · P13 design` by the [design workflow](docs/design/workflow.md); decisions from 226. Every screen comes on a desktop and on a phone (below 640 px), in English and in Russian; a task also above a phone's keyboard. The proposals are not decisions: the session may draw something else, and the export decides.

### 4.1. What holds for every round

- **The frame of a session stays:** `KanaTask`, `KanaWord`, `OptionCard` with a text, the held error, the round's screen, the word tiles, the word card. A new component only where none of them can do it.
- **The principles stay:** no green, no praise, no badges, `eye` marks the right option, `miss` is for errors only. `I don't know` is not coloured as an error.
- **Three things are called words** on the home, and their names must tell them apart: the words to learn (P13), `read words` (the reading session) and `words you can read now` (the list). The outline of the kana session adds a fourth: `about 30 tasks: 5 reviews, 2 new kana, 5 words`.
- **The keyboard alone** does everything, and a screen reader hears the word, then the four options with their numbers, then what was right. The focus stays in the hidden field, so the question has to be announced.
- **`Enter` does not change its meaning** once the learner has seen it. The numbers of the words come after the first paint, because the tables stay out of the first load ([the rules for P13](docs/research/2026-12-21-initial-js.md#7-rules-for-p13-and-p15)); the design shows what stands in their place until then.

### 4.2. Round 1: a word in the session

The states:

1. **The introduction, typing:** the word with the caret and the buffer, no ghost hint, since its kana are learned.
2. **The introduction, typed:** the reading; `Enter` shows the meaning, a second key says `I already know it`.
3. **The introduction, the meaning shown:** with a hint and without one, then `next`.
4. **The introduction read wrong:** the wrong kana as today (design decision 164), then the word with its meaning.
5. **The question**, after a check is typed right, after `I already know it` and in the round: the four meanings and `I don't know`.
6. **The right meaning,** held for 400 ms.
7. **A wrong meaning:** the chosen one and the right one side by side, with the hint and without one; with the promise that the word comes back, and without it (the round takes 5).
8. **`I don't know`:** the right meaning alone, with the hint and without one.
9. **A check read wrong:** its last screen has the reading and says that the meaning comes later.
10. **The round:** the question alone, without typing, as the simulator plays it.
11. **A word outside the set** in the kana session, in Russian: its English meaning with the mark `англ.`.

To choose:

- **1a. The options.** Two by two is the only layout found that fits the phone. On a desktop: the same, or a column of rows, which reads faster and never breaks a meaning. Recommended: two by two on both, so that the numbers have one place.
- **1b. After an error.** All four options with their marks, as in a choice of kana, or only the two that matter. The four do not fit the phone with a hint. Recommended: only the two, on both.
- **1c. The reading during the question.** The learner has just typed it, and on a phone there is no room for it. Recommended: not shown during the question, shown again with the answer where it fits.
- **1d. The key of `I already know it`.** Not a letter (the reading has just been typed), not `Esc` (it says the opposite in a check), not `Space` (it goes on everywhere else), not `Tab`. A digit is left. Recommended: `1`, and a press held or repeated from there does not answer the question that comes at once.

The data, each question checked against the rules of the options (the first is right):

| Word             | For                      | Options                                                                                                                                                                                                                                   |
| ---------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| くださる         | an ordinary question     | to give me (polite) · to stop, to quit · to understand · to wait / давать мне (вежливо) · прекращать, бросать · понимать · ждать                                                                                                          |
| つく             | the longest in English   | to light up, to switch on by itself · to relax, to get comfortable · to receive; to eat (humble) · to play (an instrument) / включаться, загораться · расслабляться, отдыхать · получать; есть (вежливо о себе) · играть (на инструменте) |
| まいる           | long ones in Russian     | to go, to come (humble) · to say (respectful) · to treat (to a meal) · to apologize / идти, приходить (вежливо о себе) · говорить (почтительно о другом) · угощать, платить за другого · извиняться, просить прощения                     |
| マッチ           | a hint, a rule (ッ)      | matches (for fire) · building · button · lemon / спички · здание · пуговица, кнопка · лимон                                                                                                                                               |
| これ             | the shared hint, 2 lines | this one · how much · you · what color / это (рядом со мной) · сколько стоит · вы · какого цвета                                                                                                                                          |
| ガソリンスタンド | the longest word         | gas station · elevator · restaurant · balcony / заправка · лифт · ресторан · балкон                                                                                                                                                       |

### 4.3. Round 2: the round and the end

The states of **the round's screen**, before its first task:

- one new word alone: a session of one task has a round of one;
- three new words, the usual case;
- a kana read wrong, three new words and two wrong meanings together;
- the most the rules allow: 5 kana, 6 new words and 5 wrong meanings.

Today it says `once more: the kana you missed`, which is wrong for a new word: it is not an error. The words stand there without their meanings.

The states of **the end of a word session**, a screen of its own that leads home on `Enter`:

- nothing to list, 41% of the sessions. It must not look like a failure: how many words were checked;
- 3 new words;
- 4 new, 2 learned and 3 wrong meanings, one of them after `I don't know`, which has no chosen meaning;
- the most seen of each: 11 new, 9 learned and 9 wrong.

A word opens its card. A session left early has no such screen: it goes home, as a kana session does, and the answers stay.

To choose:

- **2a. The round's screen:** one list of kana and words, or the parts under names of their own. Recommended: one list, kana first.
- **2b. A wrong meaning at the end:** a row (the word, the chosen meaning struck or dim, the right one) or a tile with two lines. Recommended: a row, since the two meanings are there to be compared.
- **2c. Every 25 learned words:** nothing; a line at the end of the session that passed the number (`75 words learned` / `выучено 75 слов`); or marks at every 25 on the count of "Progress". The spec asks for a calm milestone if there is one. Recommended: the line at the end, with no cat and no other place, because a mark on "Progress" shows what its number already says. phases.md leaves the choice to the round of the home; it is asked here because the line belongs to the end of a session.

### 4.4. Round 3: the home and the way between the sessions

| State of the home                                  | The kana                | The words            | `Enter`           |
| -------------------------------------------------- | ----------------------- | -------------------- | ----------------- |
| 1. Before the first word is available              | as today                | nothing              | `continue`        |
| 2. Both have a task                                | as today                | `8 to review, 3 new` | `continue`        |
| 3. Only the kana: the words are done for today     | as today                | to choose, 3b        | `continue`        |
| 4. Only the words                                  | the next review time    | main action          | the words         |
| 5. Neither: the cat sleeps, `read words`           | `nothing to review now` | the next of the two  | nothing, as today |
| 6. The katakana suggestion, with 2, 4 and 5        | as today                | as in that state     | to choose, 3c     |
| 7. The first visit of katakana, with words waiting | the question            | second action        | `start from zero` |
| 8. The numbers of the words load, or failed        | as today                | a held place         | `continue`        |

- **The numbers:** `3 new` alone, `8 to review` alone, both, and `30 to review`, the most.
- **The words load** (state 8). With nothing left for the kana, `nothing to review now` and the cat wait until the numbers of the words are known, or the screen would change under the learner.
- **The suggestion** also says how many words of the set katakana opens: today `Katakana opens 821 words.`, of which 159 are to learn.
- **The next review** of state 5 can be a word, which is due from the start of a day: `tomorrow`, without an hour.

**The summary of a kana session:** with words waiting, the word session is the main action, `continue` the second and `home` the third; the same with nothing left for the kana; with no words, as today.

To choose:

- **3a. The place of the words:** a second row in the band of the action, under `continue` and its outline, or a column of its own beside it. Recommended: the second row, since the right half holds "since the last session", and on a phone both actions then stand in the first screen.
- **3b. The words done for today:** nothing, or a dim line with the next check. Recommended: the line, `words: next check tomorrow` / `слова: проверка завтра`. This is the most common state after a session, and an action that comes and goes without a word looks broken.
- **3c. The suggestion with words waiting.** With nothing left for the kana [the home spec](docs/spec/learning-home.md) makes `start katakana` the main action, and [Learning: words](docs/spec/learning-words.md#screens) makes the words that. Recommended: the words; `start katakana` stays a second action.
- **3d. The name of the action.** Recommended: a button `learn words` / `учить слова`, with the numbers beside it as the outline stands beside `continue`; the outline of the kana session then says `5 words to read` / `5 слов на чтение`.

### 4.5. Round 4: "Progress", the card, the lists

**The section `words in kana` / `слова каной`** on "Progress", with its line, the number learned out of the set and the words by state. Its states, the numbers in them samples:

- no word started: the set is there, nothing is learned;
- day 10: 8 being learned, 9 learned;
- day 60: 18 being learned, 130 learned, a few mastered, the rest to come;
- the whole set learned: 373.

A word can be: not started, being learned (0 to 3 of 4), said to be known and waiting for its second check, learned, mastered. A learned or mastered one can be due.

**The word card** gains the state with the next check, the hint and the other spelling. Its states: each of those above; the second spelling ばか (`the same word as バカ`, with its state); a word outside the set, as today, with `англ.` in Russian.

**The lists in Russian:** words of the set have Russian meanings, the others English ones, with one line above the list. It concerns the home, the summary, the kana details, the end of a reading and `words by row`.

**`/about`:** a row for the N5 and N4 lists, whose licence has no version and so no link ([Content](docs/spec/content.md)), and the mapping the words came through.

To choose:

- **4a. The place and the track.** The page has one track switch, but a word session takes both alphabets. Recommended: the section before `words by row`, for the shown track (`96 of 214`), with the total of both under it.
- **4b. The words by state:** rows that unfold, as `words by row`, or all tiles under captions. Recommended: rows, the words being learned unfolded, since the set has 373 words.
- **4c. The four checks:** `2 of 4` as text, or as four ticks. Recommended: text, on the card and in the section; the question itself does not show it.

### 4.6. Texts

Those the spec fixes are not here. The rest are proposals to review with their round:

| Where                       | English                                                                           | Russian                                                              |
| --------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| introduction, caption       | `new word`                                                                        | `новое слово`                                                        |
| introduction, keys          | `enter show the meaning`, `1 I already know it`                                   | `enter показать значение`, `1 уже знаю`                              |
| question, caption           | `what does it mean?`                                                              | `что это значит?`                                                    |
| question, key               | `esc I don't know`                                                                | `esc не знаю`                                                        |
| wrong meaning, over it      | `you chose`                                                                       | `вы выбрали`                                                         |
| check read wrong            | `the meaning comes later`                                                         | `значение будет позже`                                               |
| the round's screen          | `once more`; `each comes once, then the end`                                      | `ещё раз`; `каждое по одному разу, потом конец`                      |
| the end, title and sections | `words`; `new`, `learned`, `wrong meanings`                                       | `слова`; `новые`, `выучены`, `ошибки в значении`                     |
| the end, nothing to list    | `12 words checked. your answers are saved.`                                       | `проверено 12 слов. ответы сохранены.`                               |
| "Progress", the line        | `Frequent words that are usually written in kana. Words with kanji are not here.` | `Частые слова, которые обычно пишут каной. Слов с кандзи здесь нет.` |
| card, being learned         | `learning · 2 of 4 · next check: tomorrow`                                        | `учится · 2 из 4 · проверка: завтра`                                 |
| card, due                   | `check due`                                                                       | `пора проверить`                                                     |
| card, said to be known      | `you know it · one more check: 26 Dec`                                            | `вы его знаете · ещё одна проверка: 26 дек.`                         |
| card, not started           | `not started`                                                                     | `ещё не начато`                                                      |
| card, second spelling       | `the same word as バカ · learned`                                                 | `то же слово, что バカ · выучено`                                    |
| lists in Russian            | —                                                                                 | `Часть значений на английском.`                                      |

### 4.7. What the spec leaves open

Rules, not looks. The maintainer answers each before its round is drawn; the pull request that exports the design writes the answers into the spec.

| #   | Round | Question                                                                                                                                                                                                                     | Recommended                                                                                                                                                |
| --- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | 3     | `words you can read now` on the home shows words with their meanings right beside the action that starts their check. The kana session and the reading session leave out the words being learned or due for that very reason | The 12 tiles leave out the same words; the count stays. "Progress", the kana details and the card still show every meaning: the learner goes there to look |
| R2  | 1     | Is `I already know it` offered after the reading of an introduction was wrong?                                                                                                                                               | No: the meaning shows. In a check an error in the reading skips the question too                                                                           |
| R3  | 1     | The number of tasks can grow during a session: a check read wrong comes again, and a word already known gives its place to another new one                                                                                   | The session line and the ticks grow by one when it happens, up to 30                                                                                       |
| R4  | 2     | Is `I don't know` a wrong meaning for the round and the end?                                                                                                                                                                 | Yes, as the simulator plays it; at the end it shows the right meaning alone                                                                                |
| R5  | 4     | Where is a word that waits for its second check after `I already know it` counted?                                                                                                                                           | With the words being learned, its state named on the card                                                                                                  |
| R6  | 4     | `sessions started` and `sessions finished` on "Progress" count the kana sessions only                                                                                                                                        | The labels say so: `kana sessions started` / `сессий каны начато`                                                                                          |

### 4.8. What the session changes in the design system

- **Previews:** new states in `ScreenLesson`, `ScreenLessonMobile`, `ScreenLessonKeyboard`, `ScreenLearn`, `ScreenSummary`, `ScreenProgress`, `ScreenAbout` and their `Mobile` ones; new `ScreenWords` and `ScreenWordsMobile` for the end of a word session. The `later` switch gets `P13 · this phase` as its default, in place of P16.
- **Components:** the guidelines and previews of `KanaTask`, `OptionCard` and `KanaWord`, and `index.d.ts`.
- **`README.md`:** the word session, the home with two actions, the summary, "Progress", the keyboard; "Words you can read" where a list changes.
- **Not drawn:** the kana session, but for state 11 of round 1; the activity map and the streak, which count the words without a new look; the settings, as P13 adds none.

## 6. Maintainer's manual steps

### M1. The design session

An agent runs it by the [design workflow](docs/design/workflow.md) and [section 4](#4-design-brief), in the four rounds of 4.2–4.5. The maintainer answers the questions of 4.7 and approves each round in the chat. It blocks the rest of this plan.

### M2. The tables of words

The maintainer reviews the hints added on Dec 22, 2026 to `packages/content/kana-words.tsv` ([Before the code](docs/spec/phases.md#before-the-code)). The spare meanings were reviewed with #369. It does not block M1: the design takes any wording of the same length.
