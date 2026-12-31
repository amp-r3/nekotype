# P10 research: the two voices read words and sentences

Written on 2026-12-30, with the marks of the maintainer added on 2026-12-31, for [the trial of the voices](../spec/phases.md#the-trial-of-the-voices), with which part B of P10 begins. The voices `calm` and `male` read 30 words of the set and 5 sentences, as D19 of the [plan of P10](../../p10-plan.md) says. No sound is in the repository: the scripts of [kana-sounds](../../packages/content/kana-sounds/README.md#read-words-and-sentences) make the same files again from the seeds of the [table](#the-result).

## In short

- **The trial passed,** already with the first reading: the maintainer accepted 27 of 30 words in calm, 30 of 30 in male, and all 5 sentences in both. After the second reading calm has 29; キッチン stays refused. It passes when in each voice the maintainer accepts at least 27 of the words and 4 of the sentences, after at most one new reading of each.
- **The checks and the ear disagree.** All seven recordings that the scripts doubted were accepted, and the scripts had nothing against the [three that were refused](#what-the-ear-refused).
- **By the scripts, nothing speaks against 63 of the 70 chosen recordings:** the recogniser writes down the right phonemes, and the pitch of a word falls where the dictionary says. The [other seven](#the-doubtful-ones) are ベッド and ありがとう in both voices, and コップ, おはよう and シャワー in calm.
- **おう is one long "o", and the `u` of ですか has no voice,** in every reading of both voices that was cut right ([O22](#the-long-o-and-the-silent-u)).
- **The accent is the weak side of these voices.** The model is not told it, so it comes by chance, and a word like ありがとう hardly ever gets it.
- **The files are smaller than planned:** about 12 MB for the 984 files of part B, against the 15 MB of the plan. Both limits of D3 hold.

## The result

Five seeds of each item and voice were read. "Phonemes, accent" is how many of the five have the right phonemes and how many the accent of the dictionary; the accent of a sentence is judged by ear alone. An asterisk marks a doubtful choice. "By ear, 2" is for what was read again, with its new seed.

| Item                       | calm: seed | phonemes, accent | by ear, 1 | by ear, 2 | male: seed | phonemes, accent | by ear, 1 | by ear, 2 |
| -------------------------- | ---------- | ---------------- | --------- | --------- | ---------- | ---------------- | --------- | --------- |
| ちょっと                   | 4          | 5, 5             | good      |           | 1          | 5, 5             | good      |           |
| もっと                     | 1          | 5, 4             | good      |           | 2          | 5, 3             | good      |           |
| やっぱり                   | 1          | 4, 4             | good      |           | 1          | 4, 4             | good      |           |
| ゆっくり                   | 2          | 4, 5             | good      |           | 4          | 4, 5             | good      |           |
| がっかり                   | 5          | 5, 5             | good      |           | 5          | 4, 5             | good      |           |
| サッカー                   | 3          | 4, 5             | good      |           | 5          | 5, 5             | good      |           |
| ベッド                     | 3 *        | 0, 4             | good      |           | 5 *        | 1, 4             | good      |           |
| コップ                     | 3 *        | 3, 0             | good      |           | 5          | 5, 2             | good      |           |
| キッチン                   | 4          | 5, 5             | bad       | 6: bad    | 1          | 5, 3             | good      |           |
| マッチ                     | 2          | 3, 3             | good      |           | 3          | 5, 3             | good      |           |
| コーヒー                   | 1          | 5, 4             | bad       | 10: good  | 2          | 5, 5             | good      |           |
| ビール                     | 2          | 5, 5             | good      |           | 5          | 5, 5             | good      |           |
| ビル                       | 5          | 5, 4             | good      |           | 2          | 5, 5             | good      |           |
| ゲーム                     | 4          | 5, 5             | good      |           | 5          | 5, 5             | good      |           |
| ケーキ                     | 4          | 5, 5             | good      |           | 4          | 5, 5             | good      |           |
| タクシー                   | 1          | 5, 4             | good      |           | 5          | 4, 4             | good      |           |
| ありがとう                 | 4 *        | 5, 0             | good      |           | 5 *        | 4, 1             | good      |           |
| おいしい                   | 3          | 5, 5             | good      |           | 3          | 4, 5             | good      |           |
| おはよう                   | 2 *        | 5, 0             | good      |           | 4          | 4, 2             | good      |           |
| どうぞ                     | 4          | 5, 5             | bad       | 10: good  | 5          | 4, 5             | good      |           |
| ごめん                     | 3          | 5, 2             | good      |           | 1          | 5, 5             | good      |           |
| パン                       | 3          | 5, 5             | good      |           | 1          | 5, 4             | good      |           |
| たくさん                   | 4          | 5, 1             | good      |           | 4          | 5, 1             | good      |           |
| すみません                 | 5          | 5, 5             | good      |           | 2          | 5, 4             | good      |           |
| もちろん                   | 4          | 5, 2             | good      |           | 4          | 5, 5             | good      |           |
| パソコン                   | 4          | 5, 4             | good      |           | 4          | 5, 5             | good      |           |
| シャツ                     | 4          | 5, 4             | good      |           | 1          | 5, 3             | good      |           |
| シャワー                   | 5 *        | 0, 5             | good      |           | 4          | 4, 5             | good      |           |
| ニュース                   | 4          | 5, 5             | good      |           | 3          | 5, 5             | good      |           |
| チョコレート               | 4          | 4, 4             | good      |           | 3          | 3, 5             | good      |           |
| この コーヒーは おいしい。 | 1          | 5                | good      |           | 2          | 5                | good      |           |
| これは いくらですか。      | 1          | 5                | good      |           | 5          | 5                | good      |           |
| わかった！ ありがとう。    | 3          | 1                | good      |           | 2          | 4                | good      |           |
| テニスを しませんか。      | 1          | 5                | good      |           | 1          | 5                | good      |           |
| ここは どこ？              | 1          | 5                | good      |           | 2          | 5                | good      |           |

|                          | calm        | male |
| ------------------------ | ----------- | ---- |
| Words accepted, of 30    | 27, then 29 | 30   |
| Sentences accepted, of 5 | 5           | 5    |

## What the ear refused

キッチン, コーヒー and どうぞ, all in calm. The recogniser and the accent had nothing against any of them. Five new seeds of each gave a good コーヒー and a good どうぞ.

**キッチン of calm is heard as "kitin", not "kicchin".** The recogniser writes a "ch" in both choices.

- **The noise of "ch" is weak in calm:** over the readings of キッチン that have it, its loudest 10 ms lie 14 to 24 dB under the peak of the word, and in male 0 to 6 dB.
- **This gives no filter:** the accepted マッチ of calm has a noise just as weak, 25 dB under the peak.
- **For part B:** キッチン of calm needs another reading. The words of calm with ち, ちゃ, ちゅ and ちょ, after っ above all, are to be heard with care.

## The doubtful ones

The scripts doubted these seven before anybody had heard them. The maintainer accepted all of them.

- **ベッド, both voices.** They say "betto": in 9 of the 10 readings the closure before ド has no voice. Speakers of Japanese may do the same in a loanword with two voiced consonants ([Kawahara](https://roa.rutgers.edu/content/article/files/1321_kawahara_1.pdf)), so it can still be a good reading. The one with a real "d" is the choice for male, but its accent is weak.
- **ありがとう, both voices.** The pitch stays high through が and falls at と in every reading that was cut right, and in the sentence too. The dictionary gives another accent.
- **コップ, calm.** The pitch falls after コ in all five, and the dictionary gives another accent. In two of them the recogniser hears "kappu".
- **おはよう, calm.** The last vowel falls by 4 to 6 semitones in all five, and the dictionary gives another accent.
- **シャワー, calm.** The recogniser hears no long vowel at the end in any of the five.

Two more had little to choose from: たくさん, which got the accent of the dictionary once of five in each voice, and わかった！ ありがとう。 in calm, of whose five readings the recogniser writes down one right.

## The long o and the silent u

This is for O22 of the [open items](../spec/open-items.md): what the learner is told where a word is not said as its romaji reads.

- **おう is one long "o"** in ありがとう, おはよう and どうぞ, and in わかった！ ありがとう。 The first formant tells "o" from "u": on a scale where 0 is the "o" of the kana in the same voice and 1 its "u", the middle of the vowel lies between −0.5 and +0.3 in all 37 readings that were cut right. In どうぞ the vowel leaves "o" only at the closure of the "z".
- **Its length** is 135 to 320 ms at the end of a word and 120 to 160 ms in どうぞ.
- **The `u` of ですか is silent.** In all ten readings of これは いくらですか。 nothing between "s" and "k" has a voice, for 50 to 110 ms, and the recogniser writes a voiceless vowel.
- **The same happens inside words:** by the recogniser the く of たくさん has no voice in any reading, nor has that of タクシー, and the last vowel of ケーキ has none in 7 of 10.
- **By ear** the question was not answered on its own. The maintainer accepted ありがとう, おはよう and いくらですか in both voices with the first reading, and どうぞ in male with the first and in calm with the second.

So a learner who types `arigatou` and `desuka` hears "arigatoo" and "deska" in both voices.

## What a reading of words has to respect

- **A short sample.** With `calm_q14` and `male_q14` the 8 GB of video memory ran out after one to four readings. With `calm_q` and `male_q` all 110 readings ran in two processes.
- **The start of a reading can be lost.** When パン stood first, four of the five male readings began in the middle of its [p]. Behind ごめん it is whole in all ten. サッカー and テニスを しませんか。 lost their start once each, in male too. `pick.py` finds such a start and takes another seed.
- **The cut at the longest silences** was right in 57 of 60 rows. In the other three the phonemes of the pieces are wrong, so they fall out by themselves.
- **The accent comes by chance.** The same words with the same seeds got other accents when パン and ごめん changed places: ごめん had that of the dictionary in 2 of 5 calm readings instead of 4, すみません in 5 instead of 3.
- **More seeds of the same row do not help** where all five readings have another accent than the dictionary: of five more, コップ of calm and ありがとう of male got no good one. **Another row may help.** As the first word of a new row コップ got the accent in both readings that were cut right, though the recogniser hears "hoppu" in one of them. ありがとう got it in 1 of 10, alone or in a new row.
- **Kana only.** Written 有難う and お早う, the two words were misread in all 24 readings.
- **The pitch of one word wanders:** ちょっと of calm lies between 210 and 365 Hz. Of the right readings the choice is the one nearest to the usual pitch of the voice, 247 Hz for calm and 127 Hz for male.
- **ッ before a voiced kana, for D22.** The plan offers ベット as a wrong spelling of ベッド, and that is what the voices say. The set has three such words: ベッド, バッグ and ハンドバッグ.
- **The time.** The two voices took 4 minutes on the engine and half a minute on the recogniser. At this pace the 372 words and 120 sentences of part B, with five seeds in both voices, are about 50 minutes on the engine.

## The sizes

MP3 at 96 kbit/s, as the kana are:

|                 | Files | Mean    | Largest                              | Limit of D3 |
| --------------- | ----- | ------- | ------------------------------------ | ----------- |
| Words, calm     | 30    | 10.0 KB | 13.3 KB (すみません)                 | 20 KB       |
| Words, male     | 30    | 10.3 KB | 14.2 KB (すみません)                 | 20 KB       |
| Sentences, calm | 5     | 19.2 KB | 23.1 KB (この コーヒーは おいしい。) | 40 KB       |
| Sentences, male | 5     | 18.8 KB | 23.9 KB (わかった！ ありがとう。)    | 40 KB       |

- **The 984 files of part B** come to about 12 MB: 7.5 MB of words and 4 MB of sentences. The words of the set are as long as those of the trial, 3.4 morae against 3.5; its sentences are shorter, 7.2 against 8.6.
- **The longest** word of the set has 8 morae (ガソリンスタンド) and would be about 16 KB, the longest sentence 12 and about 24 KB.

## How the first choice was made

- **The phonemes** are written down by the [recogniser](https://huggingface.co/prj-beatrice/japanese-hubert-base-phoneme-ctc-v4) of the kana. It confirmed 153 of 175 pieces of calm and 159 of 175 of male.
- **The accent** is that of [Kanjium](https://github.com/mifunetoshiro/kanjium), CC BY-SA 4.0; any that it lists for the word will do. It only checks, and nothing of it is in the repository.
- **The pitch** is taken by Praat in the middle of each vowel, whose place the recogniser gives. The nearest of the melodies that the word could have is its accent. This is a rough filter: a fall that is spread over two kana can be placed one too late. The ear decides.
- **The same files again:** a second run of all 110 readings gave the same 350 pieces and the same 70 MP3 files, bit for bit.
