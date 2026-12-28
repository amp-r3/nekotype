# ADR 140: The Kana Sounds Are Files Made Once by Designed Synthetic Voices, Released Under CC0

- **Context:** P10 needs a sound for every learnable kana, with a licence that allows redistribution and a credit that fits `/about` (O6). A44 asked for recordings and kept speech synthesis off the main path, because the voices of browsers differ by platform. No open set of recordings covers the kana, and three speech engines were rejected by ear on 2026-12-09 ([first note](../research/2026-12-09-p10-sound-source.md)). On 2026-12-28 the maintainer accepted all 122 sounds of two voices made in another way ([second note](../research/2026-12-28-p10-kana-voices.md)), and decided the licence and the credit.
- **Decision:**
  1. **The source of the kana sounds is [packages/content/kana-sounds](../../packages/content/kana-sounds/README.md):** a male and a calm female voice, each designed from a text description, whose readings are cut into single sounds. They are files made once and shipped, never synthesised on the device of the learner.
  2. **The sound files are under CC0 1.0.** `NOTICE.md` lists them.
  3. **`/about` says that the voices are synthetic** and names the two models, Irodori-TTS and Qwen3-TTS (planned (P10), with the first sound the app plays).
  4. **No voice of a real person is cloned,** and a sound enters the set only after the maintainer has heard it.
- **Justification:**
  - The reason of A44 holds: every platform plays the same file.
  - The models are under MIT and Apache-2.0 and set no condition on their output, and no recording of a person was used, so the project can give the sounds away. CC0 lets anybody reuse them without a credit, as was planned for recordings.
  - Neither model asks for a credit. A learner who imitates a voice should still know that it is not a person's.
  - Measurements sort out bad readings but do not find the best one: of the five sounds chosen among variants, none was the first by measurement.
- **Rejected alternatives:** _Recordings by a native speaker:_ none exist; they can replace the files later. _The licence of the repository (AGPL):_ made for code, unclear for a sound. _Keeping the lossless copies:_ 2.4 MB in the repository for a file that `render.py` makes again bit for bit; a checksum of each stays in `sounds.tsv`.
- **Consequences:** A44 and the "speech synthesis" item of the out-of-scope list are amended, and O6 is resolved. How the app uses two voices, where [ADR 099](099-learning-home-methods-and-phases-after-p6.md) has one, is decided with the specification of P10. Making the sounds again needs the engine and the models named in the README of the folder.
- **Status:** In force.
