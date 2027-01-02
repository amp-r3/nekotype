# @nekotype/content

The content pipeline: reads the pinned source files and generates the words, their meanings and the strokes of the kana, which the application loads. It is a build tool: its dependencies are devDependencies and never reach the web bundle; `apps/web` does not import it. The specification is [docs/spec/content.md](../../docs/spec/content.md).

## Requirements

- Node ≥ 24, pnpm ≥ 10.
- `unzip` on the `PATH` (the KanjiVG archive is a `.zip`, read by `unzip -p`; no dependency) and `bzip2` (the Tatoeba export, read by `bzip2 -dc`). The build runs by hand on Linux and never in CI.

## Sources

`sources.json` pins every input file: upstream URL, mirror URL, sha256, size, retrieval date and licence. JMdict is published as "latest only", so the files are mirrored unchanged as assets of a GitHub release (`release` in `sources.json`) and every build reads the mirror and checks the hash ([ADR 068](../../docs/adr/068-content-sources-mirrored-as-release-assets.md)).

```bash
pnpm --filter @nekotype/content run fetch            # download from the mirror into .cache/, verify sha256
pnpm --filter @nekotype/content run fetch --upstream # refresh the mirror (see below)
```

Refreshing the mirror: `fetch --upstream` downloads every file from its upstream URL into `.cache/upstream/` and prints the sha256 and size of each file and the `gh release create` command. If `ftp.edrdg.org` does not answer, download `JMdict.gz` by hand and put it at `.cache/upstream/JMdict.gz`; the script continues with it. Create a release with a new date, upload the files, then update `release`, `mirror`, `sha256`, `bytes` and `retrieved` in `sources.json`.

## Generate

```bash
pnpm --filter @nekotype/content run generate   # the full build on .cache/; prints counts and chunk sizes
pnpm --filter @nekotype/content run generate --strokes  # the stroke chunks alone (seconds); keeps the others
pnpm --filter @nekotype/content run generate --set      # the chunks of the tables alone, without .cache/; keeps the others
pnpm --filter @nekotype/content run generate --sounds   # the copies of the sounds alone, without .cache/; every mode makes them
pnpm --filter @nekotype/web run fonts          # then: rebuild glyphs.txt and the Noto subset (ADR 071)
```

`generate` reads the pinned files from `.cache/` (run `fetch` first), runs its steps (about 25 s) and writes:

- `audit-words.md` into this folder: the sample of words and the exclusion list, for the maintainer to read ([content-selection.md](../../docs/spec/content-selection.md) "Words"). A word the rule lets through is added to `word-exclusions.json` (`seq` is the JMdict entry number the sample shows; each reading of an entry has its own row), then the build runs again;
- `audit-meanings.md` into this folder: the short meanings with a bracket or over 40 characters, and the words with homophones ([content-selection.md](../../docs/spec/content-selection.md) "Words"). A decision is an entry in `word-meanings.json` (`id`, `reason`, and `short`, `meaning` or `homophones`; `homophones` closes the word in the list), then the build runs again;
- the chunks `words-hiragana`, `words-katakana` and `manifest.json` into `apps/web/src/entities/prompt/content/` (commit them; `apps/web` imports the chunks with dynamic `import()` and never imports this package). Keys are sorted, indentation is 2 spaces, the folder is excluded from Prettier. `contentVersion` is defined in [content.md](../../docs/spec/content.md) and checked by `src/output.test.ts` against the committed files;
- the stroke chunks `strokes-hiragana`, `strokes-katakana` and `origins` from KanjiVG ([content.md](../../docs/spec/content.md) "Strokes", [ADR 122](../../docs/adr/122-stroke-data-and-origin-kanji-from-kanjivg.md)), and `audit-origins.svg` into this folder: one cell per entry of the origins table `kanaOrigins` of `@nekotype/engine`, the kanji with the strokes the katakana kept drawn dark. Look at it after any change of the table. `apps/web` loads the stroke chunks in the kana details;
- the chunk `kana-words` from the two tables below ([Words in kana](#words-in-kana)), and `meanings-ru-hiragana` and `meanings-ru-katakana` from `word-meanings-ru.tsv` ([Russian meanings](#russian-meanings));
- the chunk `kana-sentences` from `kana-sentences.tsv` ([Sentences](#sentences)). For this chunk and the two above run `generate --set` after a change of a table, or the test fails;
- `build-report.json` (counts, raw and gzip size of every chunk, the selection report with the compile failures) and `ru-coverage.json` (words with a Russian gloss) into this folder. Commit them: the maintainer reads them in review.

The word step (`src/words.ts`) selects the common words written in kana (`selectKanaWords`), leaves out what the engine cannot read and the exclusion list, and merges homonyms ([ADR 123](../../docs/adr/123-words-written-in-kana-in-the-pipeline.md)). `src/particles.ts` then adds the readings of `word-particles.json`, which says of every word with は or へ after its first kana whether it is the particle; the build stops and names a word without an entry ([content-selection.md](../../docs/spec/content-selection.md) "Words", step 11).

The build fails when compile failures exceed 5% of the selected words, when a chunk is over 40 KB gzip, when KanjiVG has no file for a learnable kana's character, or when a part of the origins table is no group or strokes of its kanji. It serialises the output twice and compares hashes, and two runs on the same sources give identical files.

It is not named `build` on purpose: the root `pnpm run build` runs every package's `build`, and CI has no `.cache/`.

## Words in kana

`kana-words.tsv` is the set of words of [P13](../../docs/spec/learning-words.md#the-set), with the exclusion groups and the hints. The build turns it and `spare-meanings.tsv` into the chunk `kana-words` ([content.md](../../docs/spec/content.md#output)), which the application loads for the word session and the meanings it shows. The maintainer reviews it and edits it by hand, in a text editor or a spreadsheet: one row per word, separated by tabs, without quotes, in the order the words are learned.

| Column                     | Holds                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `word`, `also`             | the main spelling, and the spelling in the other script when the app has it as a word                                                                                                       |
| `script`, `class`          | the alphabet; the part of speech a question goes by: `noun`, `verb`, `adjective`, `adverb` (states too: びっくり), `pointing` (and asking: これ, どこ), `phrase` (greetings, interjections) |
| `meaning_en`, `meaning_ru` | the meaning shown: `;` stands between two meanings, `,` between two wordings of one, brackets hold a note                                                                                   |
| `hint_en`, `hint_ru`       | the hint of each language, empty when the word has no trap in it; the words of `this-that` share one on こ, そ and あ                                                                       |
| `groups`                   | the exclusion groups of the word, separated by spaces; a group is the words that carry its name                                                                                             |
| `seen`                     | how many times the sentences written in kana, the source of P15, use the word                                                                                                               |
| `source`                   | the JLPT list the word is in, `N5` or `N4`; `sentences` when only the sentences brought it in                                                                                               |
| `note`                     | for the review: after `now:` the meaning the app shows today, and other words with the same spelling                                                                                        |

Two words with no group in common must not share a meaning, that is, a part of a cell between `;` and `,`, in either language. The words and the English meanings come from JMdict and the JLPT lists ([their licences](../../docs/spec/content.md)); the Russian meanings and the hints are written for the project.

`spare-meanings.tsv` holds the [spare meanings](../../docs/spec/learning-words.md#the-options-of-a-question), which stand only as wrong options: `id`, a name in English in lower case with hyphens (`play-instrument`), which never changes once shipped and is never reused, then `script`, `class`, `meaning_en`, `meaning_ru`, `groups` and `note` as above. All of it is written for the project. A spare meaning must be wrong for every word it can stand beside, so a meaning that another word of that spelling has (つく "to arrive") is left out or shares a group with the word. For katakana it is a thing that Japanese names with a loanword more often than with a word of its own, so "gloves" (手袋) is out. The build checks the wordings and that every word keeps enough of them; `packages/sim/src/meanings.test.ts` checks the counts.

## Sentences

`kana-sentences.tsv` is the table of the [sentences of P15](../../docs/spec/learning-sentences.md#the-table), which describes its columns, the kinds of forms and the service words. It is edited as the table of the words is, with straight quotes only; the items of `words` and `forms` are separated by a space, and a note is a term and its text divided by `: ` (`literally: "where is here?"`), which the chunk holds apart. The rows stand in the order the sentences open and are shown.

`src/sentences.ts` builds the chunk and stops on a row that a reading could not show, naming its id and text ([Build checks](../../docs/spec/content.md#build-checks)). It finds the particles は, へ and を itself, so nobody marks them. The full `generate` also compares every text without its spaces, and every author, with the pinned export of Tatoeba (`src/tatoeba.ts`): run it, and not only `--set`, after a change of `id`, `author` or `text`.

## Russian meanings

`word-meanings-ru.tsv` holds the Russian meaning of every word outside the set, in the order of the word chunks. It is edited as the tables above are: one row per word, separated by tabs, without quotes.

| Column       | Holds                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `word`       | the word, as in the word chunk                                                                                                                         |
| `meaning_en` | its English meaning in the word chunk, copied: when a build changes that meaning, it fails until the translation has been checked and the copy updated |
| `meaning_ru` | the meaning shown: `;` stands between two meanings, `,` between two wordings of one, brackets hold a note. A list shows the part before the first `;`  |
| `check`      | for the review: how the Russian departs from the English and why, or what the English leaves unclear; empty when nothing is                            |

The meanings are made from the entries of JMdict and keep [its licence](../../docs/spec/content.md); its Russian glosses, which not every word has, only helped to tell the senses apart. Unless `word-meanings.json` sets it, `meaning_en` is no more than the first gloss of up to three senses, so it can begin with a rare sense, give an archaic one or lack the usual one. The Russian then follows the whole entry, the other words of that spelling and the Tatoeba sentences, and `check` says so. Where `word-meanings.json` sets the first sense by hand, the Russian keeps it.

A word that joins the set needs a sound in both voices ([word-sounds/](word-sounds/README.md)) and leaves this table, and a word that leaves the set needs a row here; the build names the word in both cases. The rows with a note: `awk -F'\t' '$4 != ""' word-meanings-ru.tsv`.

## Sounds

[kana-sounds/](kana-sounds/README.md) holds the sound of every kana in two voices, a page to listen to them, and the scripts that make them; [word-sounds/](word-sounds/README.md) the sounds of the words of the set and of the sentences. The scripts run on Python and a video card, by hand. The build copies the files into the folders `sounds`, `word-sounds` and `sentence-sounds` of `apps/web/src/entities/prompt/content/` (commit the copies) and stops, naming the file, when one is missing in a voice or nothing names it (`src/sounds.ts`, `src/word-sounds.ts`). Of the words and the sentences it also stops on two words of one name and on a file whose row in `sounds.tsv` is not `accepted`. `contentVersion` does not cover the sounds.

## The JMdict format

The original multilingual XML. The tags (`re_inf`, `pos`, `misc`, …) are written as entities declared in the internal DTD subset (`<re_inf>&sk;</re_inf>`); the parser reads each entity as its own name (`sk`). Glosses without `xml:lang` are English; `xml:lang="rus"` marks Russian ones. A sense can be restricted to some readings (`stagr`) and a reading to some kanji (`re_restr`). Many senses carry only glosses of other languages and no English gloss.
