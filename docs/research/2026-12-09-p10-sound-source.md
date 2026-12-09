# P10 research: the source of the kana sounds (O6)

Written on 2026-12-09, before P10 is specified. O6 asks for the source of the kana sounds ([Decisions](../spec/decisions.md)): a licence that allows redistribution, one voice and one level for every learnable kana of both scripts, and an attribution that fits `/about`. On 2026-12-09 the maintainer allowed speech synthesis rendered once into files, the third candidate of O6. Choosing it amends A44 and the "speech synthesis" item of the out-of-scope list ([Product scope](../spec/README.md#product-scope)).

This note changes no code. Its [outcome](#outcome) is that synthesis was rejected by ear and P10 deferred. It compares the candidates, renders every sound with three synthesis engines and measures the files. The maintainer chooses a voice by listening, and an ADR records the choice.

## In short

- **The set is 122 sounds.** The tracks have 104 kana in each script (46 basic, 25 with dakuten or handakuten, 33 yōon) and 21 extended katakana. ぢ, づ and を share the files of じ, ず and お ([Architecture](../spec/architecture.md)), which leaves 101 + 21 = 122 sounds. The hiragana and katakana of one entry share a file.
- **Wikimedia Commons has no set.** "Pronunciation of Japanese syllables" holds about 16 kana from 2010. It has no dakuten, yōon or katakana and no single speaker. The 6,371 Lingua Libre recordings are words. Commons fails coverage and "one voice".
- **Recordings made for the project** remain the best sound, but they need a native speaker and a session. They are not needed now: the provider plays whatever file the `sound` field names, so recordings can replace synthesised files later without a change of code.
- **Three engines can be shipped.** Each was run on all 122 sounds:
  - **Open JTalk with the HTS voice "Mei"**, CC BY 3.0, © Nagoya Institute of Technology. This is checked in the voice's own `COPYRIGHT.txt`.
  - **Kokoro-82M with the voice `jf_alpha`**, weights under Apache-2.0. The model card says it was trained only on permissive or non-copyrighted audio. Its author grades `jf_alpha` C+.
  - **MeloTTS-Japanese**, MIT. Its training data is not named anywhere.
- **Two are excluded.** VOICEVOX makes everyone we pass the audio to follow each character's terms, so the files cannot be put under an open licence. Voices trained on the JSUT or JVS corpora fall too: their audio is licensed for research and personal use only.
- **Text-to-phoneme errors are fixable.** Hiragana は and へ are read as the particles "wa" and "e" by every engine's frontend. Kokoro's default frontend also gets 12 of the 122 sounds wrong (きょ becomes "ki-yo", ざ "zan"). Katakana input and phonemes passed to Kokoro directly fix all of them.
- **Durations differ by engine.** Medians after trimming: Open JTalk 200 ms, Kokoro 355 ms, MeloTTS 480 ms. MeloTTS is uneven, from 130 to 700 ms, and its し lasts 130 ms.
- **Size is no issue.** The largest file of any engine is 4.8 KB as MP3 at 48 kbit/s, against a budget of 10 KB a file. The whole set is 220–380 KB. MP3 plays everywhere. Opus in Safari is reported consistent only from Safari 17.4, so it is not worth the saving of 1 KB.
- **The listening bench** has the 366 files, three per sound. Faults can be marked there and copied for the chat. It is a private artifact of the maintainer.
- **The maintainer heard all three as not good enough** (2026-12-09), and marked 121, 114 and 117 of the 122 sounds as bad:
  - Open JTalk ends each sound like a squeaky toy;
  - Kokoro sounds wrong, with a stray note at the end;
  - MeloTTS is noisy.

  For MeloTTS the trial was at fault, see [The listening](#the-listening).

## What the source must give

From O6, [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md) and the P10 items of [phases.md](../spec/phases.md):

1. **A licence that allows redistribution** of the files with the app, which is AGPL-3.0-only, and an attribution that fits `/about`.
2. **One voice and one level for every sound** of both scripts. One voice is kept for listening, dictation and minimal pairs (ADR 099).
3. **Every learnable kana**, extended katakana included.
4. **At most 10 KB a file**, not in the first load ([Budgets and quality](../spec/quality.md)).
5. **The same sound on every platform:** the reason A44 rejected browser speech synthesis. Files rendered once meet it whatever made them.

## The candidates

### Wikimedia Commons

- `Category:Hiragana` holds images only.
- `Category:Pronunciation of Japanese syllables` holds 23 files, uploaded in 2010, for about 16 kana. Some are words (`Ja-Ie.oga`, `Ja-Ryu.oga`). There is nothing for the k, t or n rows other than か and ん, and no dakuten, yōon or katakana.
- `Category:Lingua Libre pronunciation-jpn` holds 6,371 crowd recordings by several speakers, mostly of words. The first page held one single kana (あ).

No combination gives one voice for 122 sounds. Commons is dropped.

### Recordings made for the project

A native speaker reads 122 sounds, and the files are released under CC0. That is about an hour of recording and an afternoon of cutting and levelling. It gives the most natural sound and the simplest licence, but it needs a person and probably a fee. Nothing in the design ties P10 to synthesis: the files are static assets named by the `sound` field. Recordings can replace them in any later release, with a change of the credit on `/about`.

### Speech synthesis rendered once

| Engine                                       | Licence, as checked                                                                                                                        | Voice                                                              | Training data                                                                                                                                                  | Notes                                                                                                                                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open JTalk 1.11 through pyopenjtalk 0.4.1    | HTS voice "Mei" 1.5: CC BY 3.0, © 2009–2018 Nagoya Institute of Technology (its `COPYRIGHT.txt` in MMDAgent_Example-1.8). pyopenjtalk: MIT | Mei, female, "normal"                                              | Not stated; recorded at NIT for MMDAgent                                                                                                                       | HMM synthesis: clear, slightly buzzy. The best-known Japanese open voice. It is pyopenjtalk's default voice                                                                                                                                                                               |
| Kokoro-82M v1.0 (kokoro 0.9.4, misaki 0.9.4) | Weights: Apache-2.0 (model card). misaki: Apache-2.0                                                                                       | `jf_alpha`, female; graded C+ by its author, trained on 1–10 hours | "Exclusively on permissive/non-copyrighted audio": public domain, Apache/MIT audio, and synthetic audio from closed TTS models of large providers (model card) | Neural, the most natural of the three. The card warns that non-English support "may be absent or thin due to weak G2P". The other Japanese voices (`jf_gongitsune`, `jf_nezumi`, `jf_tebukuro`, `jm_kumo`) are graded C or C− and trained on minutes of CC BY 3.0 readings (Koniwa `tnc`) |
| MeloTTS-Japanese (melotts 0.1.2)             | MIT (model card and repository)                                                                                                            | One speaker, `JP`                                                  | Not named in the card, the README or the repository                                                                                                            | Neural (VITS2). Data of unknown origin is a risk for an open licence, small but not checkable                                                                                                                                                                                             |

Excluded:

- **VOICEVOX.** Its terms allow commercial and non-commercial use with a credit "VOICEVOX:<character>". Anyone we pass the audio to must also be bound to follow the character's terms (許諾内容 2 and 3). A file in an AGPL repository cannot carry that duty, so the files could not be offered under an open licence.
- **Models trained on JSUT or JVS** (many ESPnet and VITS checkpoints). The corpus audio is licensed for academic research, non-commercial research and personal use, with commercial use by separate arrangement. Nekotype is not commercial today, but the files would then carry a restriction that the AGPL and the open-licence rule of O6 do not allow.

## The trial

**Method.**

1. Each engine renders the 122 sounds alone, one sound per call. The input is the katakana of the sound (see "Text to phonemes" below). Kokoro gets its phonemes directly.
2. Each file is trimmed at −40 dB of its peak, with 20 ms kept before and 30 ms after and 10 ms fades.
3. The voiced part is levelled to −20 dBFS RMS, with peaks at −1 dBFS or lower.
4. The files are encoded with ffmpeg 6.1.1: Opus at 24 and 32 kbit/s (WebM and Ogg), AAC-LC at 32 and 48 kbit/s, and MP3 at 32 and 48 kbit/s. AAC and MP3 are resampled to 24 kHz mono.

The scripts ran in a Python container and are not committed. The renderer of P10 will be part of the repository, with its own pinned versions.

**Text to phonemes.** Every engine reads text through a frontend first:

| Input    | Open JTalk (pyopenjtalk)                            | Kokoro, default frontend (cutlet)                                                                                                                                | Kokoro, phonemes from pyopenjtalk | MeloTTS     |
| -------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------- |
| hiragana | は → wa, へ → e (read as particles); the rest right | 12 wrong: は → wa, へ → e, ざ → "zan", ヴィ → "bi", トゥ → "toː", and 7 yōon split into two morae (きょ → "kiyo"; also ひょ, みゅ, みょ, りょ, ぎょ, びょ, ぴょ) | —                                 | not checked |
| katakana | all right                                           | —                                                                                                                                                                | all right                         | used        |

Katakana input is the rule for any engine. ヲ is read "o" and ヴ "vu", ヴァ "va" and so on, with [v], not [b].

**Duration after trimming** (ms):

| Engine             | median | shortest                   | longest          |
| ------------------ | ------ | -------------------------- | ---------------- |
| Open JTalk, Mei    | 200    | ん 80, い 110, う 140      | シェ 300         |
| Kokoro, `jf_alpha` | 355    | ん 175, お 270             | ぬ 490           |
| MeloTTS            | 480    | し 130, にゃ 140, ファ 140 | ぷ 700, みゅ 700 |

Open JTalk speaks each mora quickly. That suits feedback after a task, but an isolated mora of 80–150 ms may be too short for a listening task. Its speed can be lowered at render time. MeloTTS varies more than fivefold, and its shortest files may have lost their vowel. The bench is where to check it.

**Size** (KB a file, all 122 sounds):

| Format               | Open JTalk: median / max | Kokoro: median / max | MeloTTS: median / max | Set, the largest engine |
| -------------------- | ------------------------ | -------------------- | --------------------- | ----------------------- |
| Opus 24 kbit/s, WebM | 1.2 / 1.6                | 1.7 / 2.1            | 1.5 / 2.1             | 213 KB                  |
| Opus 32 kbit/s, Ogg  | 1.0 / 1.4                | 1.6 / 2.1            | 1.5 / 2.8             | 200 KB                  |
| AAC 48 kbit/s, M4A   | 2.5 / 3.1                | 3.3 / 4.4            | 2.4 / 4.5             | 413 KB                  |
| MP3 32 kbit/s        | 1.3 / 1.7                | 1.9 / 2.4            | 2.3 / 3.3             | 265 KB                  |
| MP3 48 kbit/s        | 1.8 / 2.4                | 2.7 / 3.5            | 3.4 / 4.8             | 383 KB                  |

Every format meets 10 KB by more than half. MP3 at 48 kbit/s plays in every browser the app supports. Opus would save 1–2 KB a file, but its playback in Safari was inconsistent before 17.4 (WebKit bugs 238546 and 245428). The set loads lazily with the session, as the spec has it: a track's unlocked kana are prefetched, about 40–100 files of 2–5 KB each.

**Level.** All files are levelled to the same RMS. The pitch of an isolated mora still differs: a frontend gives each word an accent, and a one-mora word gets high or low by its dictionary entry. For Kokoro the accent marks were removed from the phonemes. Open JTalk and MeloTTS keep their own accents. Whether the set sounds even is for the ear.

## The listening

The maintainer listened to the bench on 2026-12-09 and marked the sounds that are not good enough:

| Engine             | Marked bad | Not marked                                     | What was heard                                                                                  |
| ------------------ | ---------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Open JTalk, Mei    | 121 of 122 | に                                             | "as if a squeaky toy is pressed at the end"                                                     |
| Kokoro, `jf_alpha` | 114 of 122 | ね, ゆ, よ, フェ, フォ, ウォ, トゥ, ジェ, チェ | "the sounds are different", and at the end almost the same effect as Open JTalk on another note |
| MeloTTS            | 117 of 122 | か, て, だ, で, みょ                           | "hard noise everywhere", and poor sound where there is none                                     |

A check of the files afterwards found three causes:

- **MeloTTS gave nearly silent output for 92 of the 122 sounds.** Their peaks are below −34 dBFS, and あ peaks at 0.0002. The levelling of the trial raised them by up to 74 dB, which turned silence into noise. MeloTTS does not synthesise a single mora, and the trial should have rejected those files instead of levelling them. Its 30 audible files are its real sound, and the maintainer heard them as poor too.
- **Open JTalk ends while still loud.** The last 50 ms of a file are 10 dB under its mean (Kokoro: 19 dB, MeloTTS: 22 dB). The HTS voice stops on a fast fall of pitch, which is likely the "toy" heard. A longer fade could soften it, but the timbre stays.
- **No file of any engine clipped** after MP3 encoding, so the encoding is not the cause.

All three engines are trained on sentences, and a single mora is not a sentence. That fits what was heard: none of them gives an isolated kana that the maintainer accepts.

## Pronunciation choices, whatever the source

1. **ぢ, づ, を** share the files of じ, ず, お, as the spec says. ウォ is a separate sound, [wo], with its own file.
2. **は and へ** are rendered from ハ and ヘ, so the sound is "ha" and "he".
3. **The ヴ row** is rendered with [v] by every engine. Many speakers say ヴァ like バ [ba], so a [b] file would make ヴァ and バ the same sound in a listening task. [v] keeps them apart and matches the spelling the learner types (`va`). Either way, a listening or minimal-pair task should not offer ヴァ and バ together.
4. **ん** alone is short in every engine, 80–175 ms. Its file may need padding to be heard as a sound.
5. **Devoiced vowels.** し, す, つ, ひ, ふ and ち are often devoiced in speech. In isolation all three engines say the vowel, except possibly MeloTTS's 130 ms し.

## Licence and credit

- **Is a synthesised file a work derived from the voice?** That is unsettled. For a CC BY voice the safe course is to treat the files as covered by its licence and credit it.
- **Open JTalk and Mei.** The files are distributed under CC BY 3.0. The credit on `/about`: "Kana sounds: synthesised with Open JTalk and the HTS voice "Mei" (© Nagoya Institute of Technology), CC BY 3.0." NOTICE.md gets an "Audio" section with the files and the licence.
- **Kokoro.** Apache-2.0 sets no condition on output, so the files can be released under CC0 by the project. A credit to Kokoro-82M on `/about` is a courtesy. The model was partly trained on synthetic audio of closed commercial models. That is a matter between Kokoro's author and those providers, not a licence term that reaches the files.
- **MeloTTS.** MIT sets no condition on output either, but the unnamed data cannot be checked. If it chose MeloTTS, the ADR would have to accept that.
- **Each engine runs once, at build time,** on a developer machine. Nothing is added to the runtime, the JS budget or the dependencies of the app. The renderer and its pinned model versions live in the repository, so the files can be rebuilt.

## What changes in the spec if synthesis is chosen

- **A44:** "Kana sounds are recorded files with an open licence" becomes "files with an open licence, recorded or synthesised once at build time". The reason stays: every platform plays the same file.
- **The out-of-scope list** keeps "speech synthesis" in the browser and says so. Files rendered at build time are not in it.
- **O6** is resolved by the ADR. O15 (mnemonics checked against the sound) can then be done with the chosen voice.
- **content.md or architecture.md** describe the renderer: its input (the kana table), its output (`sound` per entry, the files) and the credit. phases.md P10 names the source.

## Outcome

On 2026-12-09 the maintainer rejected the three voices by ear and deferred P10; P12 comes next. O6 stays open. The path left is recordings by a native speaker, released under CC0. Everything else in this note applies to them unchanged:

- the 122 sounds and the files shared by ぢ, づ and を;
- katakana as the reading of は and へ, and the [v] question of the ヴ row;
- MP3 at 48 kbit/s;
- the rejection of near-silent files before any levelling.

If synthesis is tried again, it needs a method that gives an isolated mora: for example the mora cut out of a carrier word, or a voice cloned from a reference recording with a clear licence. It must not level a silent file.

## Sources

- Wikimedia Commons: [Category:Pronunciation of Japanese syllables](https://commons.wikimedia.org/wiki/Category:Pronunciation_of_Japanese_syllables), [Category:Lingua Libre pronunciation-jpn](https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-jpn), [Category:Hiragana](https://commons.wikimedia.org/wiki/Category:Hiragana).
- Open JTalk and Mei: [MMDAgent_Example-1.8](https://sourceforge.net/projects/mmdagent/files/MMDAgent_Example/MMDAgent_Example-1.8/), `Voice/mei/COPYRIGHT.txt`; [pyopenjtalk](https://github.com/r9y9/pyopenjtalk); [hts-voice-nitech-jp-atr503-m001 in Debian](https://sources.debian.org/src/hts-voice-nitech-jp-atr503-m001/1.04-1/README/).
- Kokoro: [model card](https://huggingface.co/hexgrad/Kokoro-82M), [VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md), [misaki](https://github.com/hexgrad/misaki), [Koniwa](https://github.com/koniwa/koniwa).
- MeloTTS: [MeloTTS-Japanese](https://huggingface.co/myshell-ai/MeloTTS-Japanese), [repository](https://github.com/myshell-ai/MeloTTS).
- VOICEVOX: [利用規約](https://voicevox.hiroshiba.jp/term/).
- JVS and JSUT: [JVS corpus](https://sites.google.com/site/shinnosuketakamichi/research-topics/jvs_corpus).
- Opus in Safari: [caniuse: Opus](https://caniuse.com/opus), [WebKit bug 238546](https://bugs.webkit.org/show_bug.cgi?id=238546), [WebKit bug 245428](https://bugs.webkit.org/show_bug.cgi?id=245428).
