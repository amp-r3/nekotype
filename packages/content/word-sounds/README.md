# Word sounds

The sound of every [word of the set](../../../docs/spec/learning-words.md#the-set) and of every [sentence](../../../docs/spec/learning-sentences.md) in the two voices of the [kana](../kana-sounds/README.md), **male** and **calm** (female). The content build copies `mp3/` into the app ([Sounds](../README.md#sounds)), which plays none of them yet (planned (P10)).

| Path           | Holds                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------ |
| `mp3/<voice>/` | the files for the app: MP3, mono, 24 kHz, 96 kbit/s; a word under 20 KB, a sentence under 40 KB  |
| `sounds.tsv`   | one row per file: what it says, its state and the reading it was cut from                        |
| `readings.tsv` | one row per request to the engine that a file comes from: the sample of the voice, text and seed |

- **Names.** A word is the sounds of its kana joined, っ as `q` and ー as `-`: ちょっと is `choqto`, コーヒー `ko-hi-` (`soundName` of the engine). A sentence is `s` and its number in Tatoeba.
- **`item`** is a word by its main spelling or a sentence by its number. The other spelling of a word (ばか and バカ) has the same sound. A word outside the set has none, though its name can be that of one inside (まま and ママ).
- **`state`:** `accepted` was heard by the maintainer, `waiting` was not yet, `refused` has no file until another reading takes its place. The build takes `accepted` alone.
- **`place`** is the number of the word in its reading, from 1. **`refused`** holds the seeds that the maintainer refused.
- **`pcm`** is the SHA-256 of the 16-bit samples before MP3.

## Change the files

A word that joins the set, or another sentence, needs a file in both voices. How they are read, chosen and heard is in the [README of the kana sounds](../kana-sounds/README.md#read-words-and-sentences). Then run `pnpm --filter @nekotype/content run generate --sounds` and commit the copies with the tables.

## Licence

The sounds are under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) ([ADR 140](../../../docs/adr/140-kana-sounds-from-designed-voices-under-cc0.md)), as those of the kana. The accents that checked them come from a dictionary under CC BY-SA, and nothing of it is here. The tables are under the licence of the repository.
