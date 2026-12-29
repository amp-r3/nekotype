# Questions for after P10: a first look

Dec 30, 2026. The question: which open questions deserve a study of their own after P10, and what does a quick look say about each? What is to be decided is in [Open items](../spec/open-items.md#open); this note holds the figures.

## Answer

- **The difficulty hardly tells kana apart** (O10): after 90 days it is 9 or more of 10 for 80% of all kana, not only for the parts of many composites. The fix O10 named, a credit that leaves it alone, changes almost nothing.
- **A rarer routine costs days far more than minutes** (O23): with one sitting a day the basic hiragana take 24 days in place of 12, with one every second day 54.
- **A pause does the kana no harm:** after 90 days away the reviews are done by the second morning.
- **Safari deletes the progress of a guest** after 7 days of browsing without a visit to the site (O24).
- **21 words of the set are not said as their romaji reads,** and 32 of the 120 sentences have です, ます or their past (O22).
- **Short sentences with easy kanji are almost eight times as many** as those in kana alone, before any choice by words and grammar.
- **The log cannot say** whether the sound or the mnemonics help (O21).

## How sure the figures are

- **The simulator:** a quick look on a changed copy of `packages/model` and `packages/sim` at commit `0ff773a`; the copy is not kept. 30 learners a case, a beginner, the production plan, 3% slips; the figures are medians. The memory of the learner is the assumption of the [P7 note](2026-11-21-p7-knowledge-model.md). So they say where to look: before a rule changes each is measured again, with every profile.
- **"Read"** is what the simulator means by it: 90% of the kana are recalled in the morning, before practice.
- **The counts** come from patterns over the tables of `packages/content` and over the Tatoeba export of Nov 11, 2026. A pattern can be wrong about a word or two.

## Difficulty

FSRS-6 raises the difficulty of a kana with every "again" and "hard", leaves it almost as it is with "good" and lowers it with "easy", which the model never gives. "Hard" is every right choice, slow recall and slip, and the credit to a learned part. A new kana starts at 6.4, and three "hard" answers take it to 8.9.

Both tracks, katakana once the basic hiragana are learned, day 90:

| Kana                                | Median difficulty | 9 or more | Reviews a kana, mean |
| ----------------------------------- | ----------------- | --------- | -------------------- |
| all that were introduced            | 9.67              | 80%       | 3.1                  |
| parts of 5 or more composites       | 9.96              | 100%      | 1.6                  |
| basic kana that are part of nothing | 9.86              | 96%       | 3.9                  |
| composites                          | 9.33              | 67%       | 3.5                  |

The parts do not come back more often than the others, as O10 feared: a credit is a review too and moves the next one away.

What a change would bring. In the copy the difficulty from before the answer was put back in `grade()` of `fold.ts`, after a credit or after every "hard":

| What raises the difficulty     | Median difficulty | 9 or more | Reviews in 90 days | Right | All 229 kana read, day | Known 30 days after the end |
| ------------------------------ | ----------------- | --------- | ------------------ | ----- | ---------------------- | --------------------------- |
| "again" and every "hard" (now) | 9.67              | 80%       | 698                | 99.4% | 55                     | 228                         |
| all of these but a credit      | 9.50              | 78%       | 692                | 99.4% | 54.5                   | 227                         |
| "again" alone                  | 6.03              | 1%        | 365                | 98.3% | 55                     | 225                         |

- **The goal is 90% right,** so this learner reviews more than is needed in every row.
- **The meanings of words** use the same formula, with a "hard" that the [P13 note](2026-12-22-p13-word-meanings.md) chose. A change leaves them alone or is measured there too.
- **Listening** (P10) is graded "hard" when right, as the recognition it replaces. Where it takes the place of a build, which can be "good", it adds one more.

## The routine

Every figure of the model so far was measured on two sittings of 5 minutes a day, at 8:00 and 20:00, 15% of them skipped. Hiragana alone, 90 days; the sittings left out are the only change:

| Routine                             | Basic hiragana read, day | Days with practice until then | Minutes until then | First answer on a later day right | All 104 read, day |
| ----------------------------------- | ------------------------ | ----------------------------- | ------------------ | --------------------------------- | ----------------- |
| two sittings a day                  | 12                       | 11                            | 110                | 92%                               | 25                |
| one sitting a day                   | 24                       | 21                            | 116                | 77%                               | 51                |
| one sitting every second day        | 54                       | 24                            | 134                | 57%                               | not in 90 days    |
| two sittings on Saturday and Sunday | 50                       | 13                            | 124                | 75%                               | not in 90 days    |

The days grow two to four and a half times, the minutes by 6–22%. "First answer on a later day" is the first one a new kana gets after the day of its introduction. Words, sentences and a plan made for a rarer routine were not looked at.

## A pause

Both tracks, no practice at all during the pause:

| Practice, then a pause | Kana known, before and after | Reviews waiting | Right on days 1–3 | 15 or fewer waiting | New kana in a week, before and after |
| ---------------------- | ---------------------------- | --------------- | ----------------- | ------------------- | ------------------------------------ |
| 20 days, 30 days       | 76 and 70                    | 73              | 94%               | on day 2            | 28 and 23                            |
| 40 days, 30 days       | 151 and 144                  | 146             | 97%               | on day 2            | 28 and 25                            |
| 40 days, 90 days       | 151 and 139                  | 147             | 92%               | on day 2            | 28 and 24                            |

There is nothing to change for the kana. The meanings of words were not in these runs.

## Long and silent vowels

- **おう and えい** are said as one long vowel, while the learner types `ou` and `ei`: 20 words of the set have おう (ありがとう, どうぞ, さようなら), one has えい (たいてい). おう is in 31 of the 120 sentences too.
- **です, ます, でした and ました** are in 32 sentences, and their `u` or `i` is nearly silent. The same happens in up to 60 words of the set, loanwords such as バス among them, by a rough rule.
- **What the app says today:** っ and ー have an introduction of their rule. One of long vowels was planned ([ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md)) and dropped, because おう and えい "are ordinary kana and need no rule" ([P9 note](2026-11-27-p9-task-types.md)). The app had no sound then.
- **What P10 changes:** the learner types `arigatou` and hears a long "o", and [`Which one did you hear?`](../spec/learning-sound.md#which-one-did-you-hear) asks さようなら against さよなら.

## Sentences with kanji

Japanese sentences of Tatoeba with an author and an English translation, by the length of their reading:

| Kanji allowed                     | 2–12 kana | 2–15 kana | 2–15 kana, the reading reviewed by a person |
| --------------------------------- | --------- | --------- | ------------------------------------------- |
| none, kana alone                  | —         | 3,213     | —                                           |
| those of the N5 words, 440        | 14,820    | 24,884    | 20,507                                      |
| those of the N5 and N4 words, 766 | 22,070    | 39,421    | 31,248                                      |

- **Reviewed** means that the reading has a username, which on Tatoeba is ["the user who last reviewed and possibly modified it"](https://tatoeba.org/en/downloads).
- **Why more are wanted:** on the simulator a beginner can read all 120 sentences by day 110 ([P15 note](2026-12-26-p15-sentences.md)), and then nothing new opens.
- **How many are of use is not known.** Of the sentences in kana alone, 3,173 by the count of the P15 note, 699 passed the choice by words and grammar, and 120 are in the app.
- **Not looked at:** whether a learner reads the kanji or only the kana above them, and what 440 kanji weigh in the font.

## What Safari deletes

- WebKit [deletes](https://webkit.org/tracking-prevention/) what a page has stored, IndexedDB and `localStorage` included, "after 7 days of no user interaction with the website". They are [days of Safari use](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/), and an interaction is a click, a tap or a key.
- A website is a registrable domain with all its subdomains, so production and its previews count as one.
- Web apps on the home screen are exempt.
- `navigator.storage.persist()` protects a site from eviction [in general](https://webkit.org/blog/14403/updates-to-storage-policy/). None of these pages says whether it holds against this rule.

In Nekotype:

- **A guest** has the progress in IndexedDB alone, so it is gone. The profile says `progress lives in this browser only`, not that it can vanish.
- **A signed-in learner** has it on the server. But the app asks the server only when its own storage names a user (`sync-bootstrap.ts`), so it opens empty until the next sign-in.

Other browsers were not looked at.

## What the log does not hold

| Question                                                                                                                   | Does the log answer it?             | What is missing                      |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------ |
| Do the mnemonics help? (O13)                                                                                               | no: an `intro` holds the kana alone | whether one was shown                |
| Does the sound help?                                                                                                       | no: its switch stays on the device  | the switch at the start of a session |
| Do the mnemonics help in one language more than in the other?                                                              | no: the language stays there too    | the language of the interface        |
| Do slips and slow answers come from the phone?                                                                             | no: `dev` is an id and says nothing | a touch screen or a keyboard         |
| Do real learners forget as the model says? ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md))          | yes                                 | —                                    |
| Does a slow right answer foretell a weaker review? ([ADR 115](../adr/115-answer-time-graded-against-the-learners-pace.md)) | yes                                 | —                                    |
| Does a kana read in a word hold as well as one recalled alone? ([ADR 118](../adr/118-the-p9-planner.md))                   | yes                                 | —                                    |
| How many first checks of a meaning are right? (O20)                                                                        | yes                                 | —                                    |

## Similar kana

The table in `packages/engine/src/data/similar.ts` is made by hand: 23 pairs of hiragana and 24 of katakana. A study of 2021, [Letter visual similarity of Japanese hiragana and katakana based on reaction times](https://doi.org/10.1007/s12144-021-02664-w), measured 4,278 pairs. Only its abstract was read: whether its data can be had, and under which licence, is not known.
