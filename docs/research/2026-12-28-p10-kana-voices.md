# P10 research: two voices for the kana sounds (O6)

Written on 2026-12-28, before P10 is specified. The [first note](2026-12-09-p10-sound-source.md) ended with three speech engines rejected by ear and said what a second try needs: a method that gives an isolated mora, such as a voice cloned from a reference with a clear licence. This is that try, made with models that run on the maintainer's computer.

This note changes no code of the app. The sounds, the record of how each one was made and the scripts are in [packages/content/kana-sounds](../../packages/content/kana-sounds/README.md).

## In short

- **Two voices are good enough by ear.** Three voices read all 122 sounds. On 2026-12-28 the maintainer listened to them and took two, a male one and a calm female one, and wants both in the app.
- **The male voice has no faults. The calm one had four:** ヴェ sounded like "de", and リャ, リュ, リョ like "bya byu byo".
- **The method:** a voice is designed from a text description, a second model goes on in that voice and reads whole rows of kana, and the rows are cut into single sounds.
- **The four sounds were read again.** The maintainer chose one of up to five variants of each by ear on the same day, and one of リ, so both voices are accepted whole.
- **The licences allow it.** The models are under MIT and Apache-2.0, and no recording of a person was used.
- **Size:** at most 9.3 KB a file as MP3 at 96 kbit/s, against a budget of 10 KB.
- **To decide:** the licence of the files and the credit, and how the app uses two voices ([What is open](#what-is-open)).

## What was tried

| Model                                                                                     | Licence of the weights | What came of it                                                                                                                            |
| ----------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [OmniVoice](https://github.com/k2-fsa/OmniVoice), the main engine of VoiceStudio          | CC BY-NC               | Excluded by its licence. It also read single kana worst: the recogniser confirmed 61 of 122 sounds after one pass, against 77–93 for Qwen3 |
| [Irodori-TTS-v4-Small](https://huggingface.co/Aratako/Irodori-TTS-v4-Small)               | MIT                    | Makes a voice from a description. Both chosen voices start here                                                                            |
| [Qwen3-TTS 1.7B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base)               | Apache-2.0             | Goes on in the voice of a sample. It reads every sound of the set                                                                          |
| [Qwen3-TTS 1.7B CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) | Apache-2.0             | Its ready voice "Ono Anna" was the third voice on the page. The maintainer did not take it                                                 |

VoiceStudio is a desktop program that runs such models; only its engine, audio.cpp 0.7.4, was used here. The program can also clone the voice of a person from a recording. That was not used: a designed voice raises no question of consent.

## How a voice is made

1. **The timbre.** Irodori-TTS reads か。き。く。け。こ。 five times by a description alone, in Japanese: a calm young woman (or a calm grown man, rather low), a soft voice, each sound apart, clearly and carefully, like a teacher of Japanese, in a quiet studio. One take becomes the voice: seed 2 for calm, seed 1 for male.
2. **The sample.** Irodori-TTS reads more rows in the voice of that take. From 9 to 14 clean sounds of one pitch are joined, with pauses of 0.36 s, into a sample of 8 to 12 seconds.
3. **The rows.** Qwen3-TTS Base gets the sample with its text, and then a row such as さ。し。す。せ。そ。 It goes on in the same voice and the same manner: single sounds with pauses.
4. **The cuts.** A reading is cut at its pauses into single sounds, each with its natural decay.
5. **The choice.** The recogniser of phonemes, the vowel formants, the pitch, the length, the end of the sound, its cleanness and clicks give every cut a cost, and the cheapest one wins. Sounds with a high cost are read again among other neighbours. The two voices took 60 and 76 readings.
6. **The finish.** Every sound gets one loudness. A silent reading is dropped and never raised: raising silence was a fault of the first trial.

What does not work:

- **A kana alone** (か。): the models garble it, as all engines of the first trial did.
- **A sample over about 11 s** does not leave room for the answer in 8 GB of video memory.
- **ヴ in Japanese** comes out as [b], as many speakers say it. The same voice says a real [v] when it reads the row in Italian (Va. Vi. Vu. Ve. Vo.), French or Russian.

## What the maintainer heard

| Voice    | Pitch, length of a sound (median) | Confirmed by the recogniser | Heard                                                    |
| -------- | --------------------------------- | --------------------------- | -------------------------------------------------------- |
| male     | 136 Hz, 288 ms                    | 108 of 122                  | no faults                                                |
| calm     | 239 Hz, 220 ms                    | 109 of 122                  | ヴェ sounds like "de", リャ リュ リョ like "bya byu byo" |
| Ono Anna | 260 Hz, 267 ms                    | 111 of 122                  | not taken; no fault was named                            |

The recogniser is weak where the ear is not: it has no [v], and it hardly knows rare sounds such as テュ and デュ. Most of the sounds it did not confirm are of that kind. Of the four faults it caught two, ヴェ and リャ, and passed リュ and リョ.

## Why リャ sounded like "bya"

A Japanese r is a tap: the tongue touches the ridge for a moment while the voice goes on. The voice stays audible during the touch. In a [b] or a [d] the mouth is closed, almost nothing but a low hum passes, and the release bursts.

- **リャ, リュ, リョ.** In the accepted male sounds the touch keeps sounding: between 1.2 and 4 kHz it is 15 to 34 dB weaker than the vowel. In the rejected ones it is 44 to 51 dB weaker, so only the hum is left, and the ear takes it for a [b].
- **ヴェ.** The rejected sound starts with a jump of 34 dB within 10 ms, a release of the tongue as in で. In the accepted male ヴェ the jump is 21 dB.

The cause was the sample: it had only ら and る of the r row, and their taps were weak. **The model copies the manner of the sample, not only the voice.** A new sample, made of the few readings whose tap keeps sounding, gave such a tap in nearly every reading after it. For ヴェ the new sample holds a real [v], and the row is read in Russian (Вэ. Ва. Вэ. Во. Вэ.).

## The new readings

The five sounds took 119 more readings, in Japanese and, for some, in Russian, French, Italian, Portuguese and German. The best cuts of each are its variants.

| Sound | Variants | The touch against the vowel (rejected → new) | Start sounds like r or v, 0 to 1 (rejected → variant 1) |
| ----- | -------- | -------------------------------------------- | ------------------------------------------------------- |
| リャ  | 5        | −45 → −12 to −22 dB                          | 0.67 → 0.96                                             |
| リュ  | 5        | −51 → −18 to −31 dB                          | 0.50 → 0.97                                             |
| リョ  | 5        | −44 → −2 to −36 dB                           | 0.71 → 0.97                                             |
| ヴェ  | 5        | jump at the start: 34 → 3 to 11 dB           | 0.01 → 0.88                                             |
| リ    | 3        | −37 → −8 to −22 dB                           | 0.33 → 0.98                                             |

- **The last column** is a classifier of the first 250 ms of a sound, trained on the other voices. It names the right kind of consonant for 79 of 80 sounds of the male voice and 65 of 76 of the calm one.
- **The measurements agree with the ear on the four faults.** Among all readings of the same sound, the rejected ones rank 44th of 63 (リャ), 46th of 64 (リュ), 47th of 64 (リョ) and 106th of 120 (ヴェ).
- **リ was not named by the maintainer.** The recogniser hears "bi" in it, and it ranks last of 19, so three new readings were offered.
- **What they cannot say** is whether a sound is pleasant or natural. That is for the ear.
- **What the ear took:** ヴェ 5, リャ 4, リュ 2, リョ 3, リ 2, so for no sound the variant that the measurements put first. They sort out the bad readings; they do not find the best one.

## Licence and credit

- **Irodori-TTS-v4-Small** is under MIT. Its card adds two rules: do not imitate a real person without consent, and do not mislead with synthetic speech. It says that JSUT and JVS, which excluded other models in the first note, are not in its training data. VoiceStudio lists the same file as v4.1 Small, which is under MIT too.
- **Qwen3-TTS** is under Apache-2.0. Its card sets no condition on the sound.
- **The files** can therefore be released by the project, under CC0 as O6 suggests for recordings, or under the licence of the repository. Neither model asks for a credit; a line on `/about` that the voices are synthetic, with the names of the models, keeps the page honest.
- **The recogniser** ([japanese-hubert-base-phoneme-ctc-v4](https://huggingface.co/prj-beatrice/japanese-hubert-base-phoneme-ctc-v4), Apache-2.0) only judged the sounds. Nothing of it is in the files.

## What is open

1. **The licence of the files** and the credit on `/about`.
2. **Two voices in the app.** The spec has one voice, and [ADR 099](../adr/099-learning-home-methods-and-phases-after-p6.md) keeps one for listening, dictation and minimal pairs. The simplest rule that keeps its reason: a setting picks the voice, and a session never mixes them.
3. **An ADR** with these decisions. It amends A44 ("speech synthesis is not the main path") and the "speech synthesis" item of the out-of-scope list: the files are made once, and every platform plays the same ones.
4. **The mnemonics** (O15) can be checked against these sounds, し, ち and つ first.

## Sources

- OmniVoice: [repository, "License"](https://github.com/k2-fsa/OmniVoice#license).
- Irodori-TTS: [card of v4-Small](https://huggingface.co/Aratako/Irodori-TTS-v4-Small), [card of v4.1-Small](https://huggingface.co/Aratako/Irodori-TTS-v4.1-Small).
- Qwen3-TTS: [card of 1.7B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base), [card of 1.7B CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice).
- The engine: [audio.cpp](https://github.com/0xShug0/audio.cpp) and its [converted models](https://huggingface.co/audio-cpp/audio.cpp-gguf).
