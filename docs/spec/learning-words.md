# Learning: words

How the frequent words written in kana are learned with their meanings. The model computes the state of a word ("Learning a word", "The memory of a meaning") and plans its session (the tasks of "The word session", "The options of a question"); the content build makes the chunk of the set ([Content](content.md#output)), and the screens show the meanings of the set in both languages; the learn store writes the events of a word session, whose words a kana session leaves alone; the session core runs a word session to its end, its screens show each step, and its end page closes it.

The home and the summary of a kana session open a word session (["`/` screen"](learning-home.md#-screen), ["Session summary"](learning-home.md#session-summary)), and the offer to start katakana counts the words of the set; "Progress" has [a section of the words](progress.md), and [the word card](progress.md#the-word-card) shows the state of a word. The scope and the acceptance items are in [the history of P13](../history/p13.md#scope-and-acceptance). A kana session only reads words, as practice of their kana ([Tasks](learning-tasks.md#words)).

The numbers of this file (days, words, tasks, hours) are checked on the simulator, which models the memory of a meaning: `pnpm --filter @nekotype/sim run p13`. It gave two of them, the 4 right checks and the grade "hard" ([research note](../research/2026-12-22-p13-word-meanings.md)). The memory it assumes is a guess, so the first check of real learners is the figure to compare it with ([O20](open-items.md#open)).

## The set

- **About 370 words:** those of the N5 and N4 lists, and those seen at least 3 times in the sentences of P15. A word is in only when kana is its usual spelling. A word the sentences use only as a name or inside another word (マイク, ルーム) is out, and so are forms and patterns of grammar (したい, みたい).
- **The table** [`kana-words.tsv`](../../packages/content/kana-words.tsv) holds the words in the order they are learned, the most frequent in those sentences first. Claude drafts it and the maintainer reviews it whole.
- **A meaning** is one or two words, in English and in Russian: what the word mostly means when it is written in kana. It is the one meaning of the word everywhere in the app, the lists and the card included, in place of the dictionary's.
- **A word written in both scripts** is one record. Its main spelling is the more frequent one in the sentences of P15; with a difference under 3, the more frequent one in the whole of Tatoeba; in a tie, the hiragana. The other spelling stays a word to read: it has the same meaning and no questions, and its card says that it is the same word as バカ and shows its state.
- **A change of the table** never loses progress. The log names a word by its main spelling, which stays once the word has shipped; meanings, hints and groups may change. The events of a word taken out stay in the log and count for nothing.
- **The words outside the set** work as before P13: they are read in a session, listed and have a card. They have a Russian meaning too, a translation of the dictionary's meaning written for the project in [`word-meanings-ru.tsv`](../../packages/content/word-meanings-ru.tsv): the Russian interface shows it everywhere, and a list shows its part before the first `;`. When these meanings have not loaded, the English one stands in their place, marked `англ.` in the task and on the card; a list has one line above it instead of the marks. The English interface has no marks and does not load them.

## The word session

The words of the set are learned in a session of their own, `words` / `слова`, apart from the session of kana. Inside the kana session they had to share its few word places: a learner who began katakana after a month of words alone would have had tens of words waiting for four places, and no new word for weeks.

- **The course.** It runs on the screen of a learning session, its line `words · 7 of 18` / `слова · 7 из 18`. It has at most 30 tasks: the words due, of both alphabets, the lowest predicted recall first; then new words in the room that is left. The new words stand between the checks, not in a row at the end. A word read wrong that comes back adds one task, within the same 30.
- **New words.** While the selected alphabet has new kana, at most 3 a calendar day, and at most 10 words are being learned at a time; after that 6 and 20. The limit of a day holds for all its sessions together, so new words never come in a wave after the last kana or a placement test.
- **A word is available** once its kana are learned and its rules (っ, ー) introduced. The words of the selected alphabet come first, then those of the other one.
- **The round** follows the tasks: the kana read wrong, as in any session; then each word introduced in the session, once, but not one said to be known and answered right; then up to 5 words with a wrong meaning, once each. A question of the round is recorded and moves neither the count nor the memory of the word. The new words are asked here because an answer on the day of the introduction makes the first check, a day later, less likely to fail.
- **The kana session stays as it was,** its places for words included. Only one thing changes: neither it, in any of its places (the word slot, the closing word, the example of a rule, "find the error"), nor the reading session takes a word of the set that is being learned, said to be known or due, because they would show its meaning before its check. Its other spelling is left out too, because it has the same meaning. Which words these are is settled when the session opens. They still count toward the `WORDS_START` words that open the places for words, so that the words do not leave the session because some are being learned. When the set does not load, nothing is left out.
- **What a word session counts for.** The kana read in it are recorded as in any word, and its day is active. The forecast in sessions, "since the last session" and the counters of sessions stay those of the kana sessions.
- **Leaving** goes home and keeps every answer. A session that finds nothing to ask, because another device has asked it meanwhile, goes home too.
- **An alphabet the learner has not started** is never opened or selected for them.

## Learning a word

- **The introduction.** The learner types the reading, and `Enter` shows the meaning, with its hint when there is one. The word is introduced when its meaning shows: left before that, it stays new.
- **The check.** The learner types the reading, then chooses the meaning from four with `1`–`4`, or says `I don't know` / `не знаю` with `Esc` (a button on a phone). The question takes no answer in its first 0.4 seconds, so that a double tap or a held key on the screen before does not answer it. After the right meaning the session goes on by itself. After an error the chosen and the right meaning stand side by side, with the hint, until `Enter`; after `I don't know`, the right one alone.
- **`I already know it` / `уже знаю`.** At an introduction, once the reading is typed without an error, the learner can say so before the meaning shows, and the question comes at once. If the answer is right, the word counts in neither limit of new words and is asked again 3 or more days later; right again, it is learned. A right answer given sooner, on a second device that had not synced, changes nothing; an error counts. An error or `I don't know` at either question shows the meaning, and the word goes the usual way from 0 of 4, taking a place even when all are taken.
- **No word skips its introduction by itself** because it sounds clear: what sounds clear depends on the languages the learner knows, not on the language of the interface.
- **An error in the reading** (a wrong or a revealed kana, as in P12) skips the question. The last screen shows the word with its reading and says that the meaning comes later. Nothing is recorded about the meaning. The word is tried again later in the session, once at most, or in the next one. A slip, or an error in っ or ー alone, does not skip the question, and an introduction shows the meaning in any case.
- **Learned** is 4 of 4, one more than for a kana, because one right answer in four can be a guess: with 3, more than 5% of the words counted as learned were not known. A right check adds 1, and a word has one check a calendar day, at least 6 hours after its introduction or its last check, so that the minutes before and after midnight are not two days. An answer given sooner, on a second device for example, changes nothing. Days may be missed.
- **After an error** a word being learned starts again from 0 of 4, and a learned or mastered one is learned again from 1 of 4. **`I don't know`** takes one step back instead, from 2 of 4 to 1 of 4, and a learned word to 3 of 4, so that saying so costs less than a wrong guess. A word learned again takes a place even when all are taken; no new word comes until one is free.

## The memory of a meaning

- A meaning has a memory of its own, apart from the kana of the word: FSRS-6 with the default weights, as a kana has. The first check sets it, not the introduction.
- A right answer is "hard", the grade of a right choice of a kana (A48); an error and `I don't know` are "again". With "good" the intervals grew past the memory of the simulated learner, and fewer than 90% of the reviews were right.
- A word being learned is due on the next calendar day, whatever its memory says. A learned word is due as a learned kana is: when its predicted recall would fall below 0.90 by the next session ([Memory and phases](learning.md#memory-and-phases)). An error shortens its interval as FSRS does and does not reset it.
- **Mastered** is a learned word whose stability is at least 21 days, as for a kana.

## The options of a question

The three wrong meanings are taken from the whole set, so any word can be asked from the first day. The rules, in the order of their priority:

1. **Never broken.** All four words are of one alphabet, since another one would give the answer away; no two of them share an exclusion group; and no wrong one is a word whose check is still to come in the session, since its meaning would be shown before it.
2. **One part of speech** for all four: the form of a word shows it (a verb ends in an う sound, its meaning starts with "to"), so another one could be ruled out without knowing the word. ハンサム and ドキドキ, the only adjective and the only adverb in katakana, are asked among the nouns.
3. **Not learned yet.** Two of the three are meanings the learner has not learned: first of the words being learned, then of those not met, then spare meanings. A word said to be known counts as learned here.

Within the rules, a meaning the learner has confused with this word comes first. The options and their places are new each time.

**Spare meanings** are about 100 meanings in English and in Russian that belong to no word of the set and stand only as wrong options: at least 12 for each part of speech in hiragana, the rest nouns for katakana. Each has its part of speech and its exclusion groups, as a word has. Without them every option would be a learned word once the set is learned, and the answer could be found by ruling out the others. Their table, [`spare-meanings.tsv`](../../packages/content/spare-meanings.tsv), is drafted and reviewed as the words are. A spare meaning is named by its `id`, which stays once it has shipped, as the main spelling of a word does. When a word of the set takes its meaning, the spare one leaves the table and its `id` is never given to another meaning; an answer that chose it keeps its grade, and the confusion with it counts for nothing.

## Exclusion groups

- **A group** names words close in meaning (`this-that`, `very`), and a word can be in several. Two words of one group never stand in one question, however their meanings are worded: そこ "there" and あそこ "over there". They are not learned at the same time either: the second is introduced once the first is learned. A word said to be known does not hold back its group, because nothing is being learned there.
- **The groups are the same in both languages:** an overlap in one of them is enough, and a pair in doubt is close. They hold synonyms, forms of one word, and pairs in which the meaning shown for one word is also a common meaning of the other: ついてる "to be lucky" is also said of a lamp that is on, so it is in the group of つく. A rare word with the same spelling makes no group: おごる "to treat" may stand beside "to be conceited", the meaning of 驕る.
- **The check.** The content build fails when two words, or a word and a spare meaning, that can stand in one question (one alphabet, one part of speech) and have no common group show the same meaning in English or in Russian.
- **P13 does not ask for the difference inside a group** (それ and あれ, くれる and もらう): it needs sentences, so it is left to P15.

## Hints

- A word that misleads, because it sounds like a word of the learner's language or is written like another Japanese word, has a hint: one line that says what it means and what it does not, `matches to light a fire, not a sports match` / `спички, а не матч` for マッチ. The hint does not tell where the word comes from.
- **これ, それ, あれ and the other words of the group `this-that`** share one hint, because they are learned weeks apart and their system shows only side by side: `こ is near me, そ near you, あ far from us both` / `こ — рядом со мной, そ — рядом с вами, あ — далеко от нас обоих`.
- English and Russian have hints of their own, because their traps differ. A word with no trap in a language has no hint in it.
- **A hint that names another word of the set** (`beer; ビル, with a short vowel, is a building`) is shown in a session only once that word has been introduced, and not while its check is still to come in the session. Before the introduction there is nothing to confuse yet; before the check the answer would come from the hint, and the memory of the word would look stronger than it is. The content build finds the words that a hint names. The hints that name a word outside the set (イクラ) and the shared one of `this-that` are always shown, and so is any hint on the word card.
- **A trap of the learner's own language** is told without a word that comes later in the table, so that the hint is there from the introduction: `gas for cooking and heating, not gasoline`, without ガソリン.

## Screens

Drawn in design decisions 226–244 ([`decisions.md`](../design/source/decisions.md)).

- **The home** has two actions: `continue` for the kana, with its reason and outline as before, and under it `learn words` / `учить слова` with what one word session holds, `8 to review, 3 new` / `8 повторить, 3 новых`: the numbers never promise more than the session does. A word read in the kana session is named in its outline as `words to read` / `слов на чтение`, so that the two are not confused.
  - While the kana have a task, `continue` is the main action, on `Enter`. With none, the words are: their numbers take the place of the reason, `start katakana` stands second when it can start, and a line gives the next review of the kana. `nothing to review now` / `сейчас повторять нечего` and the reading session stand there only when neither has a task; the next review is given without an hour when a check of a word comes first, because it is due by the day.
  - With the words done for today: `words: next check tomorrow` / `слова: проверка завтра`. While the words load their place is held; after a failure the status line says so, with `retry`, and the kana work as usual. Before the first word is available there is nothing. The first visit of katakana has the words under its question.
  - The tiles of `words you can read now` leave out the words being learned or due, because they would show a meaning before its check; the number counts them.
- **From one to the other.** After a kana session with words waiting, the main action of the summary is the word session, so that both are done in one sitting; `continue` and `home` follow. The end of a word session leads home.
- **The question** hides the reading just typed. After a wrong meaning only the chosen and the right one stay, each under its name. After `I don't know` the right one stands alone and nothing is red. `report a problem` / `сообщить об ошибке` stands on every screen that shows a meaning.
- **A phone.** Every state fits 280px above the on-screen keyboard at 360px of width. For this a check shows no caption (a screen reader hears it), and the promise gives way to `report a problem`.
- **The round** opens with one list of what comes back, the kana first, and a title that says what is in it.
- **The end of a word session** is shown always, also with nothing to list. It has the number of words whose meaning was asked in a check, the next check, or how many more words wait today, and three lists: the errors (the word, its meaning and the learner's answer; those of the round too, each word once), the words introduced and the words learned. A word may stand in two of them. Every 25 learned words are marked once with a line, `75 words learned` / `выучено 75 слов`, and so is the whole set.
- **The offer to start an alphabet** on the home says how many words it opens and how many of them are of the set.
- **"Progress"** has the section `words in kana` / `слова каной` right under the kana table, for the shown track, with a line under it: frequent words that are usually written in kana, no words with kanji here. It shows the number learned out of the set, that of both tracks beside it, and the words by state in rows that unfold: being learned (unfolded, the nearest to learned first), learned, not started. An empty row is left out, and so is the section when the set cannot be loaded. A word being learned shows its right checks as four ticks. `words by row` / `слова по рядам` stays the list of everything the learner can read.
- **The word card** has the state, the date of the next check, and the hint or the other spelling.
- **Meanings.** A word of the set shows its meaning whole in every list, in the language of the interface.
- **The statistics:** answers about words count for the activity and the streak; the figures of the kana do not change, and the totals of sessions are named `kana sessions` / `сессий каны`.
- **`/about`** names the lists the set was taken from: Jonathan Waller's JLPT lists and the repository that maps them to JMdict ([Content](content.md#sources)).
