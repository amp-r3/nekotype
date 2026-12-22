# Implementation phases

The MVP is delivered in seventeen sequential phases. At the end of every phase `verify` passes and production on `nekotype.pages.dev` is deployable. Only the next phase is specified in full; a later phase is a scope line until the phase before it closes. A phase's number names it: P10, P15 and P16 say in their entries when they come. The plan changed:

- on Nov 6, 2026, P3–P7 were reordered, when learning became the core of the product ([ADR 058](../adr/058-learning-first.md));
- on Nov 19, 2026, after P5, the typing trainer was removed from the plan and P6–P12 replaced the former P6 (audio) and P7 (release) ([ADR 093](../adr/093-learning-only-words-in-learning.md));
- on Nov 21, 2026, after P6, a learning home (P8) and more learning methods (P9) were added, and the later phases moved by two ([ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md));
- on Nov 27, 2026, after P8, the word tasks moved from P12 into P9, with more varied task types and a design session for the session screen ([ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md));
- on Dec 11, 2026, before P12 was specified, its sentences went into a new phase, P15, which comes before the release;
- on Dec 14, 2026, after P12, a phase of fixes from a UX audit, P16, was added and put before P13 and P15;
- on Dec 19, 2026, when P16 closed, the vocabulary (P13) was put before the sentences (P15);
- on Dec 21, 2026, P13 was specified and renamed from "Vocabulary": it teaches the frequent words written in kana, with meanings in English and in Russian;
- on Dec 22, 2026, the words of P13 got a session of their own, in place of the word places of the kana session.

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

Specified on Dec 21, 2026, and revised the next day. The learner sees a word written in kana and knows what it means. The phase gives daily work after the last kana and brings the learner to P15 with the words its sentences are made of. Its rules are in [Learning: words](learning-words.md): the set, the session of the words, how a word is learned, the options of a question and the screens.

### Not in P13

- Put off: families of similar words, such as それ and あれ, to [P15](#p15--sentences); the question from the meaning to the word, until this one has been in use ([backlog](backlog.md)).
- Left out: words with kanji, own sets of words, audio, sentences and examples, a separate test of the words, daily goals.

### Before the code

- **The simulator** (done on Dec 22, 2026) models the memory of a meaning and runs the word session: `pnpm --filter @nekotype/sim run p13`. With 4 right checks to learn a word and the grade "hard" it meets the lines below ([research note](../research/2026-12-22-p13-word-meanings.md)).
- **The design** of the question, `I already know it`, the hint, the section, the end of a word session and the home with two actions is drawn and approved. The session on the home also decides whether every 25 learned words are marked: if so, as a calm milestone, not as a level with a badge. The brief of the design session is section 4 of [`p13-plan.md`](../../p13-plan.md#4-design-brief).
- **The review** by the maintainer of the table of words, with the hints added on Dec 22, and of the table of spare meanings.

### Acceptance

- No question has two right options in either language.
- The kana session is the one before P13 but for the words it leaves to their own session, and `pnpm --filter @nekotype/sim run p9` meets its lines.
- The simulator shows, for a learner who starts katakana right after hiragana, for one who learns words alone for a month between the two, and for one placed by the test:
  - at least 90% of the reviews right, for kana and for words apart;
  - a chance of at most 40% to guess by ruling out the words learned and the other parts of speech, also once the whole set is learned;
  - at most 5% of the words counted as learned not really known: recalled with a chance under one half just before the check that learned them;
  - repetitions of words late by at most half a day on average;
  - never more than 6 new words a day, apart from those the learner already knew;
  - at most 3 minutes of words a day on average while there is new kana, and at most 7 after it.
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
