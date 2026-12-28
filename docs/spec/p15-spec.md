# P15: Sentences

The specification of P15, fixed on 2026-12-26. The release ([P14](phases.md#p14--polish-and-release)) comes after P15. Everything here is built, but for the description of the stored data on `/about`, planned (P14), and what design decisions 258, 259 and 261–265 changed on the screens after the maintainer's check of 2026-12-28, planned (P15). The [research note](../research/2026-12-26-p15-sentences.md) holds the draft of the sentences, the days they open, the widths on a phone and the check of the licence.

A learner of [P13](learning-words.md) knows words but never meets two of them together. P15 puts short real sentences into the reading session, each made only of words the learner has learned. The learner types the line, recalls what it means, sees the translation and says whether it was clear. It is practice: it teaches no grammar and moves no schedule.

## Scope

1. **100 to 120 sentences** of Tatoeba that their authors wrote in kana, chosen by hand, each with an English and a Russian translation.
2. **The reading session** begins with up to five sentences the learner has not read yet; words follow as today.
3. **は, へ and を** as particles are read as they are said, in both input modes, and one line explains it.
4. **Notes under the translation** name each changed form of a word and what the words alone do not tell.
5. **The sentences already read** are remembered on the device.
6. **The authors** of the sentences are credited on `/about`.

## Out of scope

- The difference between similar words (それ and あれ, くれる and もらう): it needs a lesson of its own ([backlog](backlog.md)).
- A schedule, statistics or a score for sentences, events in the log, the sync of the sentences read.
- Grammar lessons: a line names the form and its dictionary word, with no rule and no exercise.
- Sentences with names of people or with words outside the set, sentences as examples on the word card, kanji and furigana, sound.
- Sentences written or shortened by us: only the spaces are ours. Selection or word division by a program.
- A second button on the home.
- A promise of a JLPT level.

## The sentences

### The table

The sentences stand in [`kana-sentences.tsv`](../../packages/content/kana-sentences.tsv), a source table like [`kana-words.tsv`](../../packages/content/kana-words.tsv): Claude drafted it, the maintainer reviewed it whole on 2026-12-26. The [draft](../research/2026-12-26-p15-sentences.tsv) also has the days each row opens.

| Column                             | Holds                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| `id`, `author`                     | the number of the sentence in Tatoeba and the username of its author                        |
| `text`                             | the sentence, unchanged but for the spaces                                                  |
| `words`                            | the words of the set in it, by main spelling                                                |
| `forms`                            | the words that stand in a changed form: `わかりました=わかる:polite-past`                   |
| `translation_en`, `translation_ru` | what it says, as a person would say it                                                      |
| `author_en`, `author_ru`           | the author of a translation that is word for word one of Tatoeba's; empty where we wrote it |
| `note_en`, `note_ru`               | what the words alone do not tell, a term and its text (`もう いい: "enough"`); often empty  |

- **Which sentences.** 2 to 12 kana, an author, no names of people. Those of the earliest words of the set come first, because they decide how soon a beginner meets a sentence: the whole corpus has about 16 that open in the first two weeks.
- **The order** of the rows is the order in which they open for a beginner, and they are shown in it.
- **The spaces are written by hand** (O17): one between words, each with its particles and endings, and one after `、`; する stays with the word it makes a verb of (`スキーする`). The line breaks only at a space, and each part has its reading under it.
- **No ん before を or へ:** typed as `o` or `e` after an `n`, the particle would make の or ね of it.

### Service words

Beside the words of the set a sentence may use only these 23. The learner has not learned them as words; the translation shows what they do.

- **Particles:** は, が, を, に, へ, の, と, も, から, まで, でも, なら, って.
- **Endings of a sentence:** か, ね, よ, な, and the explaining ん (`するんだ`).
- **The copula:** だ, です, だった, でした, じゃない.

Combinations are made of them: には, への, なのかな, のですが. A new one is a change of this list. ください after a verb belongs to the form of that verb; alone it is a form of くださる, a word of the set.

### Forms

A word in a changed form has a note that the build makes: `わかりました`, `from わかる: polite past` / `от わかる: вежливое прошедшее`. There are twelve kinds:

| Kind          | English         | Russian            | Example        |
| ------------- | --------------- | ------------------ | -------------- |
| `not`         | negative        | отрицание          | つかない       |
| `past`        | past            | прошедшее время    | おいしかった   |
| `polite`      | polite          | вежливая форма     | います         |
| `polite-past` | polite past     | вежливое прошедшее | わかりました   |
| `polite-not`  | polite negative | вежливое отрицание | できません     |
| `polite-now`  | polite “-ing”   | вежливое «сейчас»  | しています     |
| `want`        | “want to”       | «хочу»             | したい         |
| `lets`        | “let’s”         | «давай»            | しよう         |
| `ask`         | request         | просьба            | やめて         |
| `polite-ask`  | polite request  | вежливая просьба   | つけてください |
| `ask-not`     | “don’t”         | «не надо»          | しないで       |
| `order`       | firm request    | строгая просьба    | しなさい       |

### Build checks

`generate` and `generate --set` build the chunk. The build stops and names the row on:

- an `id` given twice, a row without an author, words or a translation, a note in one language only or without its term, fewer than 100 rows;
- a character other than kana, `ー`, a space and `、。！？`; fewer than 2 or more than 12 kana; ん before を or へ;
- a part between spaces that is anything but words and forms of the row followed by service words; a word of the row that the line does not have; a word outside the set;
- more than three notes under the translation, those of the particles included;
- a line that does not compile in both strictness modes, with its hints and without them.

The full `generate` also compares each text without its spaces, and each author, with the Japanese export of Tatoeba, which [`sources.json`](../../packages/content/sources.json) pins.

## A reading

### When a sentence is open

- Its kana are readable as those of a word, and its rules (っ, ー) introduced ([The session plan](learning-session.md#the-session-plan)).
- Every word of the set in it is **learned** or mastered. A word that is being learned, or learned again after an error, closes the sentence.
- **A word marked with `I already know it`** counts at once, from the right answer that follows the mark. The words of the reading still leave it out until its second check ([The word session](learning-words.md#the-word-session)); a sentence does not wait, at the price that a translation can show the meaning before that check.

### What it holds

- **Up to five open sentences** not read yet, in the order of the table, of both alphabets; then words as today, `READ_WORDS` = 20 tasks in all.
- **It is offered as today:** nothing to review, no word waiting, at least `WORDS_START` = 25 words to read. The one button is `read` / `читать` in place of `read words` / `читать слова`, with or without sentences.
- With no sentence left to read, or when their chunk does not load, a reading holds words alone and says nothing about it.

### The steps of a sentence

Before the first sentence of every reading that has them stands a screen of its own (design decision 258): `now for sentences` / `теперь предложения`, what they are made of, what to do and what comes back, with `start` / `начать` (Enter). It takes no task, and leaving it goes back to `/`.

1. **Type.** The line is typed as a word is, kana by kana. A space typed between words is ignored, as everywhere ([Input engine rules](engine.md)).
2. **Recall.** The reading appears under each word, and the cat asks `what does it mean?` / `что это значит?`, so that one tries before looking (259). Enter or the card `show the translation` / `показать перевод`, in the place of the answers to come, goes on.
3. **Answer.** The translation in the language of the interface, its notes, the question `is it clear now?` / `теперь понятно?` and two answers, each with what follows (262): `1` `once more` / `ещё раз`, `at the end` / `в конце чтения`; `2` `got it` / `понятно`, `go on` / `идём дальше`. Enter, Space, Esc and a tap elsewhere do nothing, so a run of Enter cannot pass it. The next task follows at once, and no card is marked: neither is right or wrong.

Steps 2 and 3 take no key and no tap in their first 0.4 seconds (`MEANING_GUARD_MS` = 400): the last key of a line does not open its translation. But an Enter or a tap on `show the translation` in that time is not lost, or the site would seem to hang: it acts when the time ends (260). A held key, a Space and a tap elsewhere do nothing then.

### Errors in the line

- A rejected key stands at the caret at once, as in a word; Backspace, Esc and Enter do what they do there (O18).
- No comparison follows the line. A wrong kana is marked in it in steps 2 and 3 and comes back in the round as a recall, at most `ROUND_MAX` = 5 with those of the words.
- A line with errors goes through steps 2 and 3 too: nothing is measured here.

### The round and what counts as read

- After the kana, each sentence answered `once more` comes back once, with all its steps. There `1` is `not yet` / `пока нет`, `will be marked` / `отметим в итоге`, as it does not come back again (263).
- **A sentence is read** after `got it`, or after its second time whatever the answer: otherwise five hard ones would stand before all the others for good. One left before its round comes again in the next reading.
- **Starting over.** When every open sentence is read and at least 25 are open, the list is cleared and the next reading begins from the first again. While fewer are open, a reading holds words alone until a new sentence opens, so that the same few do not return every other day.

### The end

- The sentences come before the words, each with its translation; one left before its translation was shown is not listed.
- Those whose last answer was `1` stand first, in a box of their own (265): `not clear yet` / `пока непонятно`, `worth reading once more with the translation` / `стоит перечитать с переводом`. The rest, one left without an answer too, follow under `clear` / `понятно`, each group in the order read. With none in the box there is one plain list with no headings; with all in it, the box alone. A sentence has no `miss` bar: not clear is no error.
- The figure names both: `5 sentences, 15 words` / `5 предложений, 15 слов`.

## Particles

| Kana | Its reading, in both modes | Relaxed mode takes | Strict mode takes | Esc shows: relaxed, strict |
| ---- | -------------------------- | ------------------ | ----------------- | -------------------------- |
| は   | `wa`                       | `wa`, `ha`         | `ha`              | `wa`, `ha`                 |
| へ   | `e`                        | `e`, `he`          | `he`              | `e`, `he`                  |
| を   | `o`                        | `o`, `wo`          | `wo`              | `o`, `wo`                  |

- **Strict mode** takes what a Japanese input method takes, so there the reading and the keys differ: は is typed `ha` and its reading says `wa`. The [table of accepted input](engine.md) stays as it is.
- **A note explains it** under the translation, beside the kana (261); the same for へ (`e`, `he`) and を (`o`, `wo`):
  - relaxed: `a particle: read wa` / `частица: читается wa`;
  - strict: `a particle: read wa, typed ha` / `частица wa, вводится ha`.
- Every は, へ and を among the service words is a particle, so the build sets the hints and nobody marks them.
- **The words with such a particle inside** (こんにちは, #392) follow the same rule: in strict mode their reading becomes `konnnichiwa` (ん before に is typed `nn`), and a line under the meaning says so, in the word session too ([Displayed romaji](learning-tasks.md#displayed-romaji)).

## Screens

- **The line** is the word of today (`KanaWord`) with its kana grouped by word, every line in the size of a long word. The reading is divided among the groups, none of them wider in romaji than in kana, so nothing moves when it appears.
- **The notes** stand under the translation in two columns, the kana and what it is (261), in this order: the forms, the note, the particles.
- **The answers** are two cards, as the meanings of a word, under their question. From 640px the card of the task keeps one height from the recall on, so that they, and the one card of the recall, stand in one place for every sentence.
- **A phone.** At 360px of width every step fits the 280px above the on-screen keyboard, with three notes, in both languages. For this (264) a screen reader alone hears the caption `sentence` / `предложение` and what follows each answer; the cards share the last row with `report a problem`, which takes two lines; and with three notes the reading is hidden at the answer, as the recall has just shown it.
- **Before the round,** when sentences come back, the title is `once more` / `ещё раз`, as the kana are not all of it, and the session line counts tasks: `round · 5 tasks` / `повтор · 5 заданий`. The number of sentences stands under the kana: `sentences that come back: 2` / `вернутся предложения: 2`. The last line is `each comes back once, then the end` / `всё вернётся по одному разу, затем конец`.
- **`report a problem`** stands with the translation and sends `s:<id>`; the dialog shows the line and its translation, titled `Report a problem with this sentence` / `Ошибка в предложении`.

## Storage

- The numbers of the sentences read are a list in `localStorage`, key `nekotype:read-sentences`, about 1 KB. The log, the model, the settings and the sync are not touched and no schema changes, so P15 needs no migration.
- It is written when a sentence counts as read, never on a keystroke, and read when a reading opens. The numbers of a second tab are joined; unknown numbers and an unreadable value are dropped; without `localStorage` the list lasts until the page is closed.
- It is deleted whenever the local log is: "Reset progress", sign-out, another account, account deletion. Another device starts from the first sentence. One exception: a reset of the local data for a new schema version, which happens only before [P14](phases.md#p14--polish-and-release) ([ADR 061](../adr/061-schema-reset-before-release.md)), leaves the list.
- The description of the stored data on `/about`, planned (P14), names it.

## Credits

The sentences are under [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) (A19). It asks for the authors, the licence with a link and what we changed. `/about` gets:

- a row of the sources: Tatoeba, the licence with its link, and `we added the spaces between words; a translation without a name is ours` / `пробелы между словами добавили мы; перевод без имени — наш`;
- the list of the sentences shipped, each with its author, those of its translations where they are Tatoeba's, and a link to `https://tatoeba.org/sentences/show/{id}` (without `show` the site asks the reader to sign in); in pages of 25, loaded when it is opened ([ADR 066](../adr/066-about-page-design.md)).

[NOTICE.md](../../NOTICE.md) names the chunk and the table under "Third-party data". The screens of a reading carry no credit: the licence asks for one reasonable to the medium.

## Architecture notes

How it is built: [the reading session](../architecture/learn-reading.md). What must hold:

- **No event, fold or constant** of the model changes, and nothing of the engine. A sentence has a type of its own, because `wordEntry` refuses spaces, punctuation and mixed alphabets.
- **Two chunks.** Every session loads the session chunk, so it holds only what the core needs of the sentences. Their code and strings are `session-sentences`, loaded with every reading; the data is `kana-sentences`, fetched when `/` offers a reading, so that the button opens at once, and by the list on `/about`.
- **The first load** gets only what acceptance item 9 names, and the session chunk stays under its [line](quality.md).
- **The hot path** stays: a keystroke in a line renders no component.

## Scenarios

| Situation                                                    | What happens                                                                           |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| いい is learned, no other word is, nothing is due            | `read` shows いい？, いいね。 and いいよ。, each once its kana are learned, then words |
| かっこいい is at 3 right checks of 4                         | No sentence with it opens                                                              |
| かっこいい was marked `I already know it` and answered right | かっこいい！ comes in the next reading, before the second check of the word            |
| A learned word is answered wrong in a word session           | Its sentences close until it is learned again; those read stay read                    |
| Relaxed mode, これは typed `koreha` or `korewa`              | Both are taken; the reading says `korewa`, the line `read wa`                          |
| Strict mode, これは typed `korewa`                           | `w` is rejected, `ha` is taken; the reading says `korewa`, the line `typed ha`         |
| Enter again and again                                        | It stops at the translation until `1` or `2`                                           |
| Enter 0.1 seconds after the last letter of a line            | The translation opens when the 0.4 seconds end; a held key opens nothing               |
| `once more`, then `not yet` in the round                     | The sentence counts as read and stands in the box at the end                           |
| `got it` for every sentence                                  | One plain list at the end, with no box and no headings                                 |
| A wrong kana in a line                                       | It is marked there, no comparison follows, and it comes back in the round              |
| All 10 open sentences are read                               | Readings hold words alone until a new sentence opens                                   |
| All 30 open sentences are read                               | The next reading begins with the first five again                                      |
| A reading is left after its third sentence                   | The end shows the three; those answered `got it` are read                              |
| No network, and the chunks are not loaded                    | A reading of words alone; the next one tries again                                     |
| "Reset progress"                                             | No sentence counts as read, and none opens until words are learned again               |

## Acceptance

1. The table has 100 to 120 sentences reviewed by the maintainer, and each build check fails on a row made to break it.
2. On the simulator, medians of 8 runs of a learner who starts from zero: the first sentence opens by day 8, 10 by day 14, 15 by day 18, 50 by day 35, all by day 120.
3. Tests of the model and the plan: when a sentence is open, `I already know it` and a word learned again included; the order; the round; what counts as read; starting over at 25 and not below.
4. A reading with sentences writes no event, changes no item, word, setting or outbox, and asks for no sync.
5. は, へ and を: the readings, the accepted keys and what Esc shows are those of the table in both modes; こんにちは too.
6. In the browser, at 360×280 and in both languages, every sentence stands in one line, and the row with the most notes fits with its three actions; Enter alone does not pass a sentence, and one pressed in the first 0.4 seconds of the recall opens the translation when they end.
7. The list of sentences read survives a reload, goes with "Reset progress" and sign-out, and a broken value breaks nothing.
8. `/about` shows the licence with its link, what was changed, and every sentence with its authors and a link that opens without signing in; the author of a sentence is that of the pinned export.
9. The first load has grown only by the glyphs `？` and `！`, the loader of the dictionary part `sentences`, the storage key and its deletion, and the names of the new chunks in its preload lists, the session chunk is under its line, and neither new chunk is requested before `/` offers a reading or the list on `/about` is opened.
10. Every text exists in English and in Russian, and a screen reader hears the step, the reading, the translation, the question and the two answers with what follows each.
