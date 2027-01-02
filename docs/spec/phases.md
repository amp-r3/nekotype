# Implementation phases

The MVP is delivered in sequential phases that end with the release, P14. At the end of every phase `verify` passes and production on `nekotype.pages.dev` is deployable. Only the next phase is specified in full; a later phase is a scope line until the phase before it closes. A phase's number names it: P10, P15 and P16 say in their entries when they come. The plan changed:

- on Nov 6, 2026, P3–P7 were reordered, when learning became the core of the product ([ADR 058](../adr/058-learning-first.md));
- on Nov 19, 2026, after P5, the typing trainer was removed from the plan and P6–P12 replaced the former P6 (audio) and P7 (release) ([ADR 093](../adr/093-learning-only-words-in-learning.md));
- on Nov 21, 2026, after P6, a learning home (P8) and more learning methods (P9) were added, and the later phases moved by two ([ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md));
- on Nov 27, 2026, after P8, the word tasks moved from P12 into P9, with more varied task types and a design session for the session screen ([ADR 116](../adr/116-words-written-in-kana-and-varied-tasks-in-p9.md));
- on Dec 11, 2026, before P12 was specified, its sentences went into a new phase, P15, which comes before the release;
- on Dec 14, 2026, after P12, a phase of fixes from a UX audit, P16, was added and put before P13 and P15;
- on Dec 19, 2026, when P16 closed, the vocabulary (P13) was put before the sentences (P15);
- on Dec 21, 2026, P13 was specified and renamed from "Vocabulary": it teaches the frequent words written in kana, with meanings in English and in Russian;
- on Dec 22, 2026, the words of P13 got a session of their own, in place of the word places of the kana session;
- on Dec 26, 2026, P15 was specified; the release (P14) was put before it and, the same day, after it again;
- on Dec 28, 2026, P10 was specified, with the sounds of words and sentences in it, and put before the release;
- on Dec 30, 2026, a list of [open questions](open-items.md#after-p10) was put after P10; which of them come before the release is decided when P10 closes.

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
| P13                             | Words in kana              | Closed on 2026-12-25: [p13.md](../history/p13.md) |
| P15                             | Sentences                  | Closed on 2026-12-28: [p15.md](../history/p15.md) |
| [P10](#p10--sound)              | Sound                      | Next                                              |
| [P14](#p14--polish-and-release) | Polish and release         | After P10: the release                            |

## P10 — Sound

Specified on Dec 28, 2026. Every kana is heard from its introduction and asked by ear, in one of two voices the learner chooses; then the words of the set and the sentences are heard too. The rules are in [Learning: sound](learning-sound.md).

- **The [phase plan](../../p10-plan.md)** says how the phase is built and in which pull requests.
- **Before the release** (chosen on 2026-12-28), because it changes the log and the settings ([ADR 141](../adr/141-sound-tasks-listening-words-by-ear-and-no-dictation.md)).
- **The sounds of the kana are ready** ([ADR 140](../adr/140-kana-sounds-from-designed-voices-under-cc0.md)), in [packages/content/kana-sounds](../../packages/content/kana-sounds/README.md). The search for them put P11 and P12 before this phase.

### Scope

**Part A, the kana.** It is complete and can ship without part B.

1. Every learnable kana is [heard in the tasks of a session](learning-sound.md#what-is-heard-in-a-session).
2. [Listening](learning-sound.md#listening): a kana is played, the learner picks it from four.
3. [Two voices](learning-sound.md#the-voice-and-the-switch), chosen in the profile, and a switch of the sound on each device.
4. [`listen` in the kana details](learning-sound.md#the-kana-details), and how well the kana is known by ear.
5. The mnemonics of the 46 basic kana of both scripts, English and Russian, are read beside their sounds (O15), し, ち, つ, ふ and the ら row first, and a text that suggests another sound is written again. Claude lists the doubtful texts, the maintainer decides on each by ear.
6. `/about` says that the voices are synthetic.

**Part B, the words and the sentences.** The [trial](#the-trial-of-the-voices) before it has passed.

7. The words of the set and the sentences are [heard where they are read](learning-sound.md#where-words-are-heard).
8. [`Which one did you hear?`](learning-sound.md#which-one-did-you-hear): a word is played, the learner picks its spelling.
9. The new words of a word session are [asked by ear in its round](learning-sound.md#the-round-of-a-word-session).

### The trial of the voices

**It passed on 2026-12-31** ([the result](../research/2026-12-30-p10-word-voices.md)): of 30 words the maintainer accepted 29 in calm and 30 in male, and all 5 sentences in both. キッチン of calm needs another reading in part B.

These voices read kana well, but nobody had heard them read words. So part B began with a trial, before any of its code:

- **30 words of the set and 5 sentences** in both voices: at least 8 words with っ, 8 with ー or a long vowel, 6 with ん and 4 with a small ゃ, ゅ or ょ.
- **The accent is checked against a dictionary** of Japanese pitch accent, besides the ear. The dictionary only checks, and nothing of it is shipped.
- **It passes** when in each voice the maintainer accepts at least 27 of the words and 4 of the sentences, after at most one new reading of each.
- **If it fails,** P10 closes with part A, and part B goes to the [backlog](backlog.md).

The tools of kana-sounds stay in the repository until the phase closes.

### The design session

It comes before the code of the screens and draws, at 360px and on a desktop:

- the two rows of the profile; `listen` and the row `by ear` in the kana details;
- the listening task before the answer, right, wrong and with no sound; the switch and the two controls in a session;
- `Which one did you hear?`; the question by ear; `listen` on the word card; the button in the steps of a sentence, whose rows on a phone are full already.

Its first round decides two places where the [book of the design](../design/README.md) and the [rules of sound](learning-sound.md) disagree, and the book changes with the answer:

- the switch in the session line is an icon alone, and the book allows an icon only next to a label. Recommended: an exception for it, because the line has no room for a word on a phone;
- the largest thing of a listening task is the button that plays the sound, and the book gives that place to the kana.

### Not in P10

- Dictation of a single kana, and か or が as a task of its own (ADR 141).
- Sounds for the words outside the set ([backlog](backlog.md)).
- A check of the learner's speech, speech synthesis on the device, a choice of speed, a volume control.
- A session of listening alone, a schedule of its own for listening, two voices in one session.
- Sound in the placement test and in a fluency run.

### Acceptance

Part A:

1. Every learnable kana of both scripts has a sound in both voices, and じ/ぢ, ず/づ and お/を share a file; the build fails on a missing one, `check-budget.mjs` on one over its limit or in the first load.
2. With a fake provider, each task plays what [the table](learning-sound.md#what-is-heard-in-a-session) says and when; nothing plays by itself while the switch is off.
3. On the simulator, with the lines of P9 met: a beginner has a mean of at least 2 listening tasks a session over the first 30 days, days 14–30 included.
4. Tests of the plan and the options: the share, a kana with parts, the order of the options, no two that sound the same in either strictness, and today's plan when nothing can be heard.
5. `can't listen now` writes no event, and no task by ear follows in the session.
6. The profile chooses the voice, plays it, and syncs it; the switch stays on its device.
7. `listen` in the kana details plays the chosen voice from every place that opens the dialog, also with the switch off; it is disabled while the sound is missing, and works with the keyboard alone.
8. A sound that fails or is late delays no task; the latency budgets hold with the sound on.
9. By hand, recorded in the pull request: the first introduction is heard in iOS Safari and Android Chrome; silent mode and music in the background behave as [specified](learning-sound.md#loading-and-playing).
10. `/about` says that the voices are synthetic and names both models; every mnemonic was checked against its sound.

Part B:

11. The trial is recorded with its result; every file of the words and sentences was accepted by the maintainer.
12. `Which one did you hear?` is given for every word that allows it with three spellings that sound different, and changes no kana, rule or word in the state.
13. The question by ear records what the question of the round records today, and the lines of `run p13` hold.
14. Every step fits 280px above the on-screen keyboard at 360px, in both languages.

Before the phase closes:

15. The sounds of the kana in doubt were heard again by the maintainer, and each was kept or read anew ([M8 of the plan](../../p10-plan.md#m8-the-sounds-of-the-kana-in-doubt)).

Both: every text exists in English and in Russian, and a screen reader can do every task by ear without being told the answer.

## P14 — Polish and release

- **Before it** comes what the maintainer chooses, when P10 closes, from the [open questions put after P10](open-items.md#after-p10).
- Accessibility pass, device-matrix pass (including the input checks deferred from P2 and the kana sound), updated README and ARCHITECTURE, ADR entries, a stored-data description on `/about` (the [list of the sentences read](learning-sentences.md#storage) and the [facts of a session](metrics.md#data-model) included), the release switch of the schema rule (below), the cost tests of the model and the home made gates again (`COSTS_BLOCK`, [ADR 135](../adr/135-the-budgets-are-the-only-lines-and-cost-tests-report-until-p14.md)), release tag.
- **Search and link previews** ([ADR 130](../adr/130-search-and-link-previews-in-p14.md)), a pull request of its own, after the design session that draws the preview image: the description, Open Graph and Twitter tags in English in `index.html`, the preview image (a brand file), `robots.txt` and `sitemap.xml`, and the SEO category in Lighthouse CI. No prerendering and no landing page ([backlog](backlog.md)).
- **Release switch** ([ADR 061](../adr/061-schema-reset-before-release.md), [Storage and sync](storage-sync.md#schema-changes)): `SCHEMA_VERSION` is set to 1; after the maintainer has opened the released build once, so that the development database is reset for the last time, a second commit sets `PRE_RELEASE` to `false`; the rule in `AGENTS.md` and the "Schema changes" section change to "migrations are mandatory"; a new ADR supersedes ADR 061.
- **Acceptance:** Lighthouse Performance and SEO ≥ 95 (median of 3 runs); a production link shows the title, the description and the image in a link preview (manual check recorded in the PR), and a preview deployment answers with `X-Robots-Tag: noindex`; manual pass on the device matrix recorded in the PR; keyboard-only pass through every screen, a learning session included; documentation matches the code; the release tag points at the deployed commit; a test fails when the number of IndexedDB migration steps differs from `SCHEMA_VERSION − 1`, and `PRE_RELEASE` is `false`; `COSTS_BLOCK` is `true` and the cost tests pass.
