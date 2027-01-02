# Kana sounds

The sound of every kana in two synthetic voices, **male** and **calm** (female), with the record of how each file was made and the tools that make it. These are the sounds of P10: the content build copies `mp3/` into the app ([Sounds](../README.md#sounds)), which does not play them yet (planned (P10)). How the voices were found and judged is in the [research note](../../../docs/research/2026-12-28-p10-kana-voices.md); why they are the sounds of P10, in [ADR 140](../../../docs/adr/140-kana-sounds-from-designed-voices-under-cc0.md).

## State

The maintainer accepted all 122 sounds of both voices on 2026-12-28, by ear. No variant waits for a choice.

- **male** had no faults.
- **calm** had four: ve sounded like "de", and rya, ryu, ryo like "bya byu byo". They were read again, and so was ri, in which the phoneme recogniser heard "bi". The variants taken: ve 5, rya 4, ryu 2, ryo 3, ri 2. The others are in the commits of #405.

## Choose a variant

For the next time `tools/offer.py` puts new variants on the page:

1. Open `listen.html` in a browser, from the disk: it needs no server.
2. Under "Waiting for a choice", play the variants and press "take this one" on the best one, or "keep the set".
3. In this folder, run the command that the page writes under "The result", for example `python3 tools/accept.py calm ve=1 rya=3`. It puts the files into the set, marks the sounds as accepted in `sounds.tsv` and deletes the other variants of these sounds.

## Files

| Path           | Holds                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| `mp3/`         | the files for the app: MP3, mono, 24 kHz, 96 kbit/s, each under 10 KB                                    |
| `sounds.tsv`   | one row per file: its kana, its state and the reading it was cut from                                    |
| `readings.tsv` | one row per request to the engine, in the order they ran: the sample of the voice, the text and the seed |
| `voices/`      | the samples that tell the engine whose voice to read in, each with the text said in it                   |
| `listen.html`  | the page to listen to the sounds, to mark the bad ones and to choose the variants                        |
| `tools/`       | the scripts below; `tools/voice/` designs a voice and reads a set in it, `tools/words/` reads words      |

- **122 sounds.** Hiragana and katakana of one kana share a file. ぢ, づ and を have none: they use the files of じ, ず and お.
- **Names** are the romaji of the kana table. The less obvious ones: `nn` is ん, `who` ウォ, `thi` ティ, `dhi` ディ, `twu` トゥ, `dwu` ドゥ, `thu` テュ, `dhu` デュ.
- **State** in `sounds.tsv`: `accepted` was heard by the maintainer, `waiting` is variant 1 until one is chosen, `variant` is a file of `calm-variants`.
- **`place`** is the number of the sound in its reading, from 1.
- **The tools are research scripts.** They stay until P10 closes, for the trial of the voices on words and sentences ([Phases](../../../docs/spec/phases.md#the-trial-of-the-voices)).

## Set up

Everything runs on this computer, without a server. The scripts were run in WSL, the engine and the recogniser on Windows.

```bash
pip install numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 praat-parselmouth==0.4.7   # Python 3.12, and ffmpeg 6.1
export AUDIO_CPP=<folder of audiocpp_cli> KANA_MODELS=<folder of the two .gguf files>
```

- **Engine:** [audio.cpp](https://github.com/0xShug0/audio.cpp/releases/tag/v0.7.4) 0.7.4, the Vulkan build, on a video card with 8 GB. The one that VoiceStudio installs on Windows was used.
- **[Qwen3-TTS 1.7B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base)** (Apache-2.0) makes every reading: [qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf/blob/main/Qwen3-TTS-12Hz-1.7B-Base-GGUF/qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf), 2.7 GB, SHA-256 `92641a8022d521efd79a5db45e952589b3f2b781680f9abfcf26f075d37b86c6`.
- **[Irodori-TTS-v4-Small](https://huggingface.co/Aratako/Irodori-TTS-v4-Small)** (MIT) designs a voice: [irodori-tts-v4-small-f16.gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf/blob/main/Irodori-TTS-v4-Small-GGUF/irodori-tts-v4-small-f16.gguf), 1.8 GB, SHA-256 `9bf7e431597f21d1ee4fd48fd4f0bbdc83c83ba6f47c6e4ea0557cbf69aaeda5`.
- **[The recogniser](https://huggingface.co/prj-beatrice/japanese-hubert-base-phoneme-ctc-v4)** (Apache-2.0) judges: `judge.py` and `recogniser.py` take the folder with its files. They need a Python with torch 2.8.0 and transformers 5.15.1, such as the one of VoiceStudio.
- **Work folder:** any folder outside the repository. The scripts put their readings and cuts there.

## Read the sounds again

`tools/render.py` repeats every reading and compares the sounds with the column `pcm` of `sounds.tsv`, the SHA-256 of their 16-bit samples before MP3. On the machine they were made on, every sound comes out bit for bit.

```bash
python3 tools/render.py <work folder>          # about 13 minutes; or name the batches of readings.tsv
```

## Make new variants of a sound

```bash
python3 tools/again.py <work folder> t1 calm_c Japanese 301-310 "りゃ。りゅ。りょ。" "リャ リュ リョ"
python3 tools/judge.py <work folder> t1 <folder of the recogniser>
python3 tools/offer.py <work folder> t1 calm rya=t1_303-1,t1_301-1
```

1. `again.py` reads the text once with each seed, in the voice of a sample, and cuts the readings into finished sounds, in the folder `new` of the work folder.
2. `judge.py` ranks the cuts. It learns the start of each consonant from the accepted sounds and is rough: the four sounds heard as wrong come only in the lower half of their readings. Listen to the best ten.
3. `offer.py` puts the cuts you name on the page as variants, with their files and rows. Then [choose](#choose-a-variant).

What a new reading has to respect:

- **Read a row, not a single kana:** `か。き。く。け。こ。` The model garbles a kana that stands alone.
- **The sample sets the manner, not only the voice.** For a clear り or りゃ the sample needs one: `calm_c` was made for that, `calm_v` for ヴ.
- **ヴ is read in a language that has [v]:** Russian, Italian or French. In Japanese the model says [b].
- **For another manner make another sample:** `tools/sample.py` joins sounds that are said as the new ones have to be.
- **A sample is at most about 11 seconds long,** or the video memory runs out.

The samples:

| Sample     | Made of                                                                                    | Read with it             |
| ---------- | ------------------------------------------------------------------------------------------ | ------------------------ |
| `male_q14` | 14 sounds of the designed male voice                                                       | the first pass of male   |
| `male_q`   | 9 sounds of the same voice: a shorter sample leaves room for the answer                    | the rest of male         |
| `calm_q14` | 14 sounds of the designed calm voice                                                       | most of calm             |
| `calm_q`   | 10 of the 14 sounds                                                                        | the rest of calm, ve too |
| `calm_r`   | the calm set's own ら, り, れ and ろ; it helped little, because their taps are weak too    | ryo                      |
| `calm_c`   | five new readings of りゃ, りゅ and りょ with a sounding tap, among five sounds of the set | rya, ryu and ri          |
| `calm_v`   | the set's ヴァ, ヴィ and ヴォ and two new readings of ヴェ with a real [v], and plain ones | nothing in the set       |

## Design another voice

`recogniser.py` runs in a second terminal and answers the other scripts; the rest takes about 5 minutes for one voice, without the listening.

```bash
cd tools/voice
python3 recogniser.py <work folder> <folder of the recogniser>
python3 design.py <work folder> caption bright "<description in Japanese>"   # five voices: listen and choose a seed
python3 design.py <work folder> rows bright 2                               # more rows in the voice of seed 2
python3 design.py <work folder> sample bright bright_q 240 10               # a sample of its 10 clearest sounds near 240 Hz
python3 passes.py <work folder> bright bright_q 0                           # reads every row once
python3 choose.py <work folder> bright                                      # takes the best cut of each sound
python3 passes.py <work folder> bright bright_q weak:5 v                    # the doubtful sounds and the row ヴ again
python3 choose.py <work folder> bright
```

The finished sounds are in the folder `final` of the work folder, as WAV and MP3, and a report beside them says which ones are doubtful. The two voices of the set began with these descriptions:

- **calm, seed 2:** 落ち着いた若い女性の声。柔らかく澄んだ声質。日本語教師のように、一音ずつ、はっきりと丁寧に発音している。静かなスタジオで録音された、ノイズのないクリアな音質。
- **male, seed 1:** 落ち着いた大人の男性の声。低めで柔らかい声質。日本語教師のように、一音ずつ、はっきりと丁寧に発音している。静かなスタジオで録音された、ノイズのないクリアな音質。

## Read words and sentences

Every word of the set and every sentence in both voices, with the samples `calm_q` and `male_q`, into [word-sounds/](../word-sounds/README.md). What a reading of words has to respect is in the [note of the trial](../../../docs/research/2026-12-30-p10-word-voices.md), whose own scripts, with its 30 words, are at commit `c49bef02`. The work folder also needs `accents.txt`, the [list of accents](https://raw.githubusercontent.com/mifunetoshiro/kanjium/9ebca45/data/source_files/raw/accents.txt) of Kanjium. It stays there: its licence is CC BY-SA.

```bash
python3 tools/words/read.py <work folder> calm 1-5      # everything with five seeds, about 25 minutes; then male
python3 tools/words/hear.py <work folder> calm <folder of the recogniser>    # writes down the phonemes; then male
python3 tools/words/pick.py <work folder>               # the best of each by phonemes and accent, into word-sounds/
python3 tools/words/page.py <folder> [accents.txt]      # listen-1.html, ...: 50 items on a page, with the sounds inside
python3 tools/words/mark.py <file with the result of a page>                 # accepted, or refused and without a file
```

- **`read.py` goes on where it stopped** when it is run again with the same words.
- **Another reading** of what was refused: `read.py <work folder> calm 6-10 refused`, or the words and the numbers of the sentences in place of `refused`. Each first seed puts a word into another row, because a wrong accent often comes from the row. Then run the other steps again: a page has only what waits.
- **A refused seed is never offered again,** and an accepted sound is left alone.
- **The last two steps need Python alone,** without the engine, the recogniser and the work folder, so the sounds can be heard on another computer. With `accents.txt` the page shows the accents, and the packages above are needed.

## Change the files

- **Another format or bitrate:** run `render.py`, which leaves every sound as WAV in the folder `again` of the work folder, and encode those. The files in `mp3/` were made with `ffmpeg -i ve.wav -ac 1 -c:a libmp3lame -b:a 96k ve.mp3`.
- **After any change** run `pnpm --filter @nekotype/content run generate --sounds` and commit the copies, or a test fails. `python3 tools/levels.py` prints the loudness, the start and the size of every folder. Every file has one loudness (−19.5 dB, K-weighted, over its loudest 170 ms), starts within 40 ms and is under 10 KB.

## Licence

The sounds in `mp3/` are under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) ([ADR 140](../../../docs/adr/140-kana-sounds-from-designed-voices-under-cc0.md)). The voices were designed from a text description: no recording of a person was used. The rest of the folder is under the licence of the repository.
