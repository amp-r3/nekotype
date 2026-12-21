# Implementation phases

The MVP is delivered in seventeen sequential phases. At the end of every phase `verify` passes and production on `nekotype.pages.dev` is deployable. Only the next phase is specified in full; a later phase is a scope line until the phase before it closes. A phase's number names it: P10, P15 and P16 say in their entries when they come. The plan changed:

- on Nov 6, 2026, P3–P7 were reordered, when learning became the core of the product ([ADR 058](../adr/058-learning-first.md));
- on Nov 19, 2026, after P5, the typing trainer was removed from the plan and P6–P12 replaced the former P6 (audio) and P7 (release) ([ADR 093](../adr/093-learning-only-words-in-learning.md));
- on Nov 21, 2026, after P6, a learning home (P8) and more learning methods (P9) were added, and the later phases moved by two ([ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md));
- on Nov 27, 2026, after P8, the word tasks moved from P12 into P9, with more varied task types and a design session for the session screen ([ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md));
- on Dec 11, 2026, before P12 was specified, its sentences went into a new phase, P15, which comes before the release;
- on Dec 14, 2026, after P12, a phase of fixes from a UX audit, P16, was added and put before P13 and P15;
- on Dec 19, 2026, when P16 closed, the vocabulary (P13) was put before the sentences (P15);
- on Dec 21, 2026, P13 was specified and renamed from "Vocabulary": it teaches the frequent words written in kana, with meanings in English and in Russian.

## All phases

In the order they are built. The entries of the open phases are below; the scope and the acceptance items of a closed one are in its history.

| Phase                           | Name                       | Status                                            |
| ------------------------------- | -------------------------- | ------------------------------------------------- |
| P0                              | Monorepo and hygiene       | Closed on 2026-11-02: [p0.md](../history/p0.md)   |
| P1                              | Engine                     | Closed on 2026-11-02: [p1.md](../history/p1.md)   |
| P2                              | Input and training screen  | Closed on 2026-11-06: [p2.md](../history/p2.md)   |
| P3                              | Learning                   | Closed on 2026-11-09: [p3.md](../history/p3.md)   |
| P4                              | Words and phrases          | Closed on 2026-11-12: [p4.md](../history/p4.md)   |
| P5                              | Backend and sync           | Closed on 2026-11-19: [p5.md](../history/p5.md)   |
| P6                              | Learning only              | Closed on 2026-11-20: [p6.md](../history/p6.md)   |
| P7                              | Knowledge model            | Closed on 2026-11-23: [p7.md](../history/p7.md)   |
| P8                              | Learning home and progress | Closed on 2026-11-25: [p8.md](../history/p8.md)   |
| P9                              | Learning methods and words | Closed on 2026-12-04: [p9.md](../history/p9.md)   |
| P11                             | Start                      | Closed on 2026-12-08: [p11.md](../history/p11.md) |
| P12                             | Words you can read         | Closed on 2026-12-12: [p12.md](../history/p12.md) |
| P16                             | Fixes from the UX audit    | Closed on 2026-12-19: [p16.md](../history/p16.md) |
| [P13](#p13--words-in-kana)      | Words in kana              | Next                                              |
| [P15](#p15--sentences)          | Sentences                  | After P13                                         |
| [P14](#p14--polish-and-release) | Polish and release         | After P15: the release                            |
| [P10](#p10--audio)              | Audio                      | Waits for recordings (O6)                         |

## P10 — Audio

- The sound of every learnable kana is part of learning from its introduction ([ADR 093](../adr/093-learning-only-words-in-learning.md)): the source of the recordings (O6), the `sound` field of every learnable kana, the recordings, the file-based `AudioProvider`, the `learn.sound` setting, licence and credit on `/about`, and the task types of the model that use sound: listening (the sound is played, the learner picks the kana from 4), dictation (the learner types the romaji) and minimal pairs (か/が, は/ば/ぱ), all with one voice ([ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md)).
- The source is open (O6) and its search runs alongside P7–P9. If O6 is not resolved when P9 closes, P11 goes first and P10 follows it. Synthesis rendered once into files was tried on 2026-12-09 and rejected by the maintainer by ear ([research note](../research/2026-12-09-p10-sound-source.md)); P10 waits for recordings, and P12 comes next.
- **Acceptance:** every learnable kana of both scripts has a sound, and entries with the same pronunciation share a file; a learning session calls the provider after every task and on every task that uses sound, and never while `learn.sound` is off (fake provider); a sound that fails to load never delays the next task; no sound is part of the first load, and each file is at most 10 KB (`check-budget.mjs`); the sound plays after a key press in iOS Safari and Android Chrome (manual check recorded in the PR).

## P13 — Words in kana

Specified on Dec 21, 2026. The learner sees a word written in kana and knows what it means. The phase gives daily work after the last kana and brings the learner to P15 with the words its sentences are made of. The section of the app has the name of the phase, `words in kana` / `слова каной`, and a line under it: frequent words that are usually written in kana, no words with kanji here.

The numbers below (days, words, places, returns) are checked on the simulator before the code, once it models the memory of a meaning.

### The set

- **About 370 words:** those of the N5 and N4 lists, and those seen at least 3 times in the sentences of P15. A word is in only when kana is its usual spelling. A word the sentences use only as a name or inside another word (マイク, ルーム) is out, and so are forms and patterns of grammar (したい, みたい).
- **The table** [`kana-words.tsv`](../../packages/content/kana-words.tsv) holds the words in the order they are learned, the most frequent in those sentences first. Claude drafts it and the maintainer reviews it whole.
- **A meaning** is one or two words, in English and in Russian: what the word mostly means when it is written in kana.
- **A word written in both scripts** is one record. Its main spelling is the more frequent one in the sentences of P15; with a difference under 3, the more frequent one in the whole of Tatoeba; in a tie, the hiragana. The other spelling stays a word to read: it has the same meaning and no questions, and its card says that it is the same word as バカ and shows its state.
- **The words outside the set** work as before P13: they are read in a session, listed and have a card. In the Russian interface their meaning stays English and is marked `англ.` in the task and on the card; a list has one line above it instead of the marks. The English interface has no marks.

### Learning a word

- **The introduction.** The learner types the reading, and `Enter` shows the meaning, with its hint when there is one. There is no question yet: the first one comes on the next day or later.
- **The check.** The learner types the reading, then chooses the meaning from four with `1`–`4`, or says `I don't know` / `не знаю` with `Esc` (a button on a phone), which counts as an error. After the right meaning the session goes on by itself. After an error the chosen and the right meaning stand side by side, with the hint, until `Enter`. The session never shows a meaning it is still going to ask.
- **`I already know it` / `уже знаю`.** At an introduction the learner can say so before the meaning shows, and the question comes at once. If the answer is right, the word takes no place among the words being learned and is asked again 3 or more days later; right again, it is learned. An error or `I don't know` at either question shows the meaning, and the word goes the usual way from 0 of 3, taking a place even when all are taken.
- **No word skips its introduction by itself** because it sounds clear: what sounds clear depends on the languages the learner knows, not on the language of the interface.
- **An error in the reading** (a wrong or a revealed kana, as in P12) skips the question. The last screen shows the word with its reading and says that the meaning comes later. Nothing is recorded about the meaning. The word is tried again at the next place for a word, once a session at most, or in the next session; the round gets the kana, not the word. A slip, or an error in っ or ー alone, does not skip the question, and an introduction shows the meaning in any case.
- **Learned** is 3 right answers with no error between them, each on its own calendar day; days may be missed. Only the first answer of a day counts, and neither the day of the introduction nor a return at the end of a session does. **Mastered** is a learned word whose next check is at least 21 days away, as for a kana.
- **After an error** a word being learned starts again from 0 of 3. A learned or mastered word is learned again from 1 of 3, and its interval is shortened, not reset. It takes a place even when all are taken; no new word comes until one is free.
- **Returns at the end of a session:** the round of kana first, as before P13, then up to 3 words with a wrong meaning, once each.

### The options of a question

The three wrong meanings are taken from the whole set, so any word can be asked from the first day. The rules, in the order of their priority:

1. **One alphabet, no close words.** All four words are of one alphabet, since another one would give the answer away, and no two of them share an exclusion group. This rule is never broken.
2. **Not learned yet.** Two of the three are words the learner has not learned: first those being learned, then those not met. When the alphabet has fewer than two left, learned words fill in, those with the nearest check first.
3. **The same part of speech** for at least one of the three; a learned word will do. When it conflicts with rule 2, this rule gives way.

Within the rules, a meaning the learner has confused with this word comes first. The options and their places are new each time.

### Exclusion groups

- **A group** names words close in meaning (`this-that`, `very`), and a word can be in several. Two words of one group never stand in one question, however their meanings are worded: そこ "there" and あそこ "over there". They are not learned at the same time either: the second is introduced once the first is learned.
- **The groups are the same in both languages:** an overlap in one of them is enough, and a pair in doubt is close. They hold synonyms, forms of one word, and pairs in which the meaning shown for one word is also a common meaning of the other. A rare word with the same spelling makes no group: おごる "to treat" may stand beside "to be conceited", the meaning of 驕る.
- **The check.** The content build fails when two words without a common group show the same meaning in English or in Russian (planned (P13)).
- **P13 does not ask for the difference inside a group** (それ and あれ, くれる and もらう): it needs sentences, so it is left to P15.

### Hints

- A word that misleads, because it sounds like a word of the learner's language or is written like another Japanese word, has a hint: one line that says what it means and what it does not, `matches to light a fire, not a sports match` / `спички, а не матч` for マッチ. The hint does not tell where the word comes from.
- English and Russian have hints of their own, because their traps differ. A word with no trap in a language has no hint in it.

### Pace

- **Kana come first.** While the selected alphabet has new kana, the words keep the places they have in a session, about 5 of its 30 tasks. Repetitions of the set take at most 4 of them. A new word comes only when repetitions and new words together take at most 3. One place always goes to a word outside the set: an unknown word trains the kana.
- **Up to 10 words are learned at a time;** when the selected alphabet has no new kana left, up to 20, and the words fill the session: the repetitions of kana and words first, then new words.
- **A word is available** once its kana are learned and its rules (っ, ー) introduced. The words of the selected alphabet come first, then those of the other one.
- **An alphabet the learner has not started** is never opened or selected for them. The home offers to start it and says how many words of the set it opens.
- **The closing word and the reading session** never take a word that is being learned or due; the reading session takes the words outside the set first.

### Screens

- **The home** counts the words in its reason and its outline: 5 kana and 8 words are due, 3 new words. `nothing to review now` / `сейчас повторять нечего` stands there only when no kana and no word is due.
- **The session summary** has the words learned and the wrong meanings: the word, the chosen meaning and the right one.
- **"Progress"** has the section `words in kana` with the number learned out of the set and the words by state. `words by row` / `слова по рядам` stays the list of everything the learner can read.
- **The word card** has the state, the date of the next check, the other spelling and the hint.
- **The statistics:** answers about words count for the activity and the streak; the figures of the kana do not change.

### Not in P13

- Put off: families of similar words, such as それ and あれ, to [P15](#p15--sentences); the question from the meaning to the word, until this one has been in use ([backlog](backlog.md)).
- Left out: words with kanji, own sets of words, audio, sentences and examples, a session of words alone, a separate test of the words, daily goals.

### Before the code

- **The design** of the question, `I already know it`, the hint, the section and the home after the last kana is drawn and approved. The session on the home also decides whether every 25 learned words are marked: if so, as a calm milestone, not as a level with a badge.
- **The review** of the table by the maintainer.

### Acceptance

- No question has two right options in either language.
- The simulator models the memory of a meaning and shows, against the runs before P13:
  - the basic hiragana learned no later;
  - at least 90% of the reviews right, for kana and for words apart;
  - a chance to guess by elimination of at most 40% until the last word of the set is introduced; after that the options are learned words, and it is higher;
  - at most 5% of the words counted as learned not really known;
  - repetitions of words late by at most half a day on average;
  - at most 1.5 minutes a day more while there is new kana, and at most 7 minutes a day on average after it.
- There is something to do every day after the last kana until the set is learned.
- Everything works from the keyboard alone and with a screen reader.
- `/about` credits the source of the N5 and N4 lists.

## P14 — Polish and release

- Accessibility pass, device-matrix pass (including the input checks deferred from P2 and the kana sound), updated README and ARCHITECTURE, ADR entries, a stored-data description on `/about`, the release switch of the schema rule (below), the cost tests of the model and the home made gates again (`COSTS_BLOCK`, [ADR 135](../adr/135-the-budgets-are-the-only-lines-and-cost-tests-report-until-p14.md)), release tag.
- **Search and link previews** ([ADR 130](../adr/130-search-and-link-previews-in-p14.md)), a pull request of its own, after the design session that draws the preview image: the description, Open Graph and Twitter tags in English in `index.html`, the preview image (a brand file), `robots.txt` and `sitemap.xml`, and the SEO category in Lighthouse CI. No prerendering and no landing page ([backlog](backlog.md)).
- **Release switch** ([ADR 061](../adr/061-schema-reset-before-release.md), [Storage and sync](storage-sync.md#schema-changes)): `SCHEMA_VERSION` is set to 1; after the maintainer has opened the released build once, so that the development database is reset for the last time, a second commit sets `PRE_RELEASE` to `false`; the rule in `AGENTS.md` and the "Schema changes" section change to "migrations are mandatory"; a new ADR supersedes ADR 061.
- **Acceptance:** Lighthouse Performance and SEO ≥ 95 (median of 3 runs); a production link shows the title, the description and the image in a link preview (manual check recorded in the PR), and a preview deployment answers with `X-Robots-Tag: noindex`; manual pass on the device matrix recorded in the PR; keyboard-only pass through every screen, a learning session included; documentation matches the code; the release tag points at the deployed commit; a test fails when the number of IndexedDB migration steps differs from `SCHEMA_VERSION − 1`, and `PRE_RELEASE` is `false`; `COSTS_BLOCK` is `true` and the cost tests pass.

## P15 — Sentences

- Scope: short sentences written in kana by their authors in Tatoeba, read as a word is, with their translation after the answer, the rules of the particles and the credit of each sentence ([Content](content-selection.md#phrases), A19).
- They come in place of the 500 phrases the pipeline selects today ([ADR 070](../adr/070-phrase-selection.md)), which this phase replaces or removes: 95% of them are kana readings of sentences written with kanji, which [ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md) rules out for words (point 2). Tatoeba has about 3,200 sentences of 2 to 15 kana written in kana alone, with an English translation and an author, before the filters of the pipeline.
- The difference between similar words (それ and あれ, くれる and もらう), put off from [P13](#p13--words-in-kana) on 2026-12-21: P13 does not ask for it, because it shows only in a sentence.
- Taken out of P12 on 2026-12-11. It comes after P13 and before P14 (chosen on 2026-12-19); the number is new so that P13 and P14 keep theirs.
- Open before the phase is specified: the spaces between the words of a sentence in hiragana alone (O17); how を is read and typed, and how the learner goes on after a typo in a line of up to 15 kana (O18); the language of the translations in the Russian interface (O19).
