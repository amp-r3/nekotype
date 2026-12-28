# Kana sounds

The sound of every kana in two synthetic voices, **male** and **calm** (female), with the record of how each file was made and the tools that make it. P10 takes its sounds from here (planned (P10)): the app, the build and the tests do not read this folder yet. How the voices were found and judged is in the [research note](../../../docs/research/2026-12-28-p10-kana-voices.md); what is still to decide, in [O6](../../../docs/spec/open-items.md).

## State

What the maintainer heard on 2026-12-28:

| Voice | Heard                                                                                  | Left                                                          |
| ----- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| male  | no faults                                                                              | nothing                                                       |
| calm  | faults in four sounds: ve sounds like "de", and rya, ryu, ryo sound like "bya byu byo" | choose among five new readings of each; the rest has no fault |

- Until a variant is chosen, the set holds variant 1 of the four sounds.
- ri of the calm voice was not named by the maintainer, but the phoneme recogniser hears "bi" in it. It has three new readings too, and the set keeps the old one.
- The new readings were judged by measurements only. Nobody has listened to them yet.

## Choose a variant

1. Open `listen.html` in a browser, from the disk: it needs no server.
2. Under "Waiting for a choice", play the variants and press "take this one" on the best one, or "keep the set".
3. In this folder, run the command that the page writes under "The result", for example `python3 tools/accept.py calm ve=1 rya=3`. It puts the files into the set, marks the sounds as accepted in `sounds.tsv` and deletes the other variants of these sounds.

## Files

| Path           | Holds                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| `mp3/`         | the files for the app: MP3, mono, 24 kHz, 96 kbit/s, each under 10 KB                                    |
| `flac/`        | the same sounds without loss, to encode them again                                                       |
| `sounds.tsv`   | one row per file: its kana, its state and the reading it was cut from                                    |
| `readings.tsv` | one row per request to the engine, in the order they ran: the sample of the voice, the text and the seed |
| `voices/`      | the samples that tell the engine whose voice to read in, each with the text said in it                   |
| `listen.html`  | the page to listen to the sounds, to mark the bad ones and to choose the variants                        |
| `tools/`       | the scripts: [Read the sounds again](#read-the-sounds-again), [Change the files](#change-the-files)      |

- **122 sounds.** Hiragana and katakana of one kana share a file. ぢ, づ and を have none: they use the files of じ, ず and お.
- **Names** are the romaji of the kana table. The less obvious ones: `nn` is ん, `who` ウォ, `thi` ティ, `dhi` ディ, `twu` トゥ, `dwu` ドゥ, `thu` テュ, `dhu` デュ.
- **State** in `sounds.tsv`: `accepted` was heard by the maintainer, `waiting` is variant 1 until one is chosen, `variant` is a file of `calm-variants`.
- **`place`** is the number of the sound in its reading, from 1.

## Read the sounds again

`tools/render.py` repeats every reading and compares the sounds with `flac/`. On the machine they were made on, all 267 come out bit for bit.

```bash
pip install numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0   # and ffmpeg 6.1
export AUDIO_CPP=<folder of audiocpp_cli> KANA_MODELS=<folder of the model>
python3 tools/render.py <work folder>          # about 10 minutes; or name the batches of readings.tsv
```

- **Engine:** [audio.cpp](https://github.com/0xShug0/audio.cpp) 0.7.4, the Vulkan build, on a video card with 8 GB. The one that VoiceStudio installs on Windows was used, run from WSL.
- **Model:** `qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf` from [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf), 2,695,186,240 bytes, SHA-256 `92641a8022d521efd79a5db45e952589b3f2b781680f9abfcf26f075d37b86c6`: [Qwen3-TTS 1.7B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base), Apache-2.0.

What a new reading has to respect:

- **Read a row, not a single kana:** `か。き。く。け。こ。` The model garbles a kana that stands alone.
- **The sample sets the manner, not only the voice.** For a clear り or りゃ the sample needs one: `calm_c` was made for that, `calm_v` for ヴ.
- **ヴ is read in a language that has [v]:** Russian, Italian or French. In Japanese the model says [b].
- **A sample is at most about 11 seconds long,** or the video memory runs out.

The samples:

| Sample     | Made of                                                                                    | Read with it              |
| ---------- | ------------------------------------------------------------------------------------------ | ------------------------- |
| `male_q14` | 14 sounds of the designed male voice                                                       | the first pass of male    |
| `male_q`   | 9 of its sounds: a shorter sample leaves room for the answer                               | the rest of male          |
| `calm_q14` | 14 sounds of the designed calm voice                                                       | most of calm              |
| `calm_q`   | 10 of its sounds                                                                           | the rest of calm          |
| `calm_r`   | the calm set's own ら, り, れ and ろ; it did not help, because their taps are weak too     | one variant of ryo        |
| `calm_c`   | five new readings of りゃ, りゅ and りょ with a sounding tap, among five sounds of the set | rya, ryu, ryo and ri      |
| `calm_v`   | the set's ヴァ, ヴィ and ヴォ and two new readings of ヴェ with a real [v], and plain ones | variants 1, 2 and 3 of ve |

## Change the files

- **Another format or bitrate:** encode `flac/` again. The files in `mp3/` were made with `ffmpeg -i ve.flac -ac 1 -c:a libmp3lame -b:a 96k ve.mp3`.
- **After any change** `python3 tools/levels.py` prints the loudness, the start and the size of every folder. Every file has one loudness (−19.5 dB, K-weighted, over its loudest 170 ms), starts within 40 ms and is under 10 KB.

## Licence

The voices were designed from a text description: no recording of a person was used. The licence of the files and the credit on `/about` are still to be decided (O6). Until then they are under the licence of the repository.
