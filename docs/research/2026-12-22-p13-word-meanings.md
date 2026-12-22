# The word session of P13 on the simulator

Dec 22, 2026. The question: do the rules of [Learning: words](../spec/learning-words.md) hold for a learner who forgets meanings, and which of their numbers must change? The run is `pnpm --filter @nekotype/sim run p13`, on the branch of this note.

## Answer

- Every line of the acceptance is met on the four paths, after two changes of the rules: **a word is learned at 4 right checks, not 3, and a right answer is "hard", not "good"**.
- With "good" and 3 checks, the rules as they were, 88% of the reviews of words were right (the line is 90%) and about 6% of the learned words were not known (the line is 5%); the run no longer prints this pair. "Hard" mends the first, the fourth check the second.
- The price is time: the last word comes on day 127–131 for a beginner, two to three weeks later than with 3 checks.
- The answer depends on a guess about the memory. If a meaning shown once lasts half a day instead of 1.2 days, about 30% of the learned words are not known, and no rule compared here repairs it.

## What is modelled

- **The kana:** the production session plan and fold, the reference learner of the [P7 note](2026-11-21-p7-knowledge-model.md) with 3% slips. The word session follows each kana session, two sittings a day, 15% of them skipped. Kana read in a word are recorded in the fold.
- **A meaning** is forgotten exponentially, as a kana is, and not by FSRS, so that the rules are not measured against their own model. A right choice strengthens it with the share of a recognition (0.4), and an error keeps 0.3 of the stability; both are those of the kana.
- **Assumed for the meanings, with no data behind them:** a stability of 1.2 days after the meaning is shown once, with a spread per word; 35% of the katakana words clear from their sound; half of the failures said as `I don't know`, the rest guessed after ruling out the options whose words are recalled.
- **Spare meanings** are blanks, 12 a part of speech in hiragana and 30 nouns in katakana: their table is not drafted.
- **Not known** is a word whose recall was under one half just before the check that made it learned.

## The four paths

The learner placed by the test knows the hiragana and learns no katakana, so the katakana words stay out of that run. 4 learners a path, 200 days. "Truly recalled" leaves out the right guesses; "guess" is the chance to be right by ruling out every learned word.

| case                        | reviews right | truly recalled | first check right | learned, not known | guess, before / after the last word | late, days | most new in a day | min a day, new kana / after | longest day, min | last word met / 95% learned, day | words never met |
| --------------------------- | ------------- | -------------- | ----------------- | ------------------ | ----------------------------------- | ---------- | ----------------- | --------------------------- | ---------------- | -------------------------------- | --------------- |
| katakana at 46 hiragana     | 97.3%         | 95.1%          | 73.4%             | 3.2%               | 30.7% / 33.3%                       | 0.03       | 6                 | 2.2 / 5.3                   | 9.0              | 129 / 118                        | 0               |
| katakana after all hiragana | 97.6%         | 95.4%          | 73.1%             | 2.2%               | 30.7% / 33.3%                       | 0.03       | 6                 | 2.2 / 5.2                   | 8.7              | 127 / 116                        | 0               |
| a month of words between    | 97.6%         | 95.3%          | 71.3%             | 2.9%               | 30.9% / 33.3%                       | 0.03       | 6                 | 2.8 / 4.8                   | 8.0              | 131 / 118                        | 0               |
| hiragana placed by the test | 97.8%         | 95.6%          | 70.4%             | 3.4%               | 30.6% / 33.3%                       | 0.03       | 6                 | 0.5 / 4.1                   | 6.9              | 72 / 66                          | 0               |

All 36 lines are met. The late words and the days with nothing to do, the faults of the words inside the kana session, are gone.

## Other rules

The path "katakana at 46 hiragana"; each row changes one thing. The simulator had a copy of the rules with these numbers as options until P13 brought the rules to `packages/model`; the table can be printed again at commit `b13448d` (`PART=rules`).

| case                             | reviews right | truly recalled | first check right | learned, not known | guess, before / after the last word | late, days | most new in a day | min a day, new kana / after | longest day, min | last word met / 95% learned, day | words never met |
| -------------------------------- | ------------- | -------------- | ----------------- | ------------------ | ----------------------------------- | ---------- | ----------------- | --------------------------- | ---------------- | -------------------------------- | --------------- |
| the rules of the spec            | 97.3%         | 95.1%          | 73.4%             | 3.2%               | 30.7% / 33.3%                       | 0.03       | 6                 | 2.2 / 5.3                   | 9.0              | 129 / 118                        | 0               |
| a right answer is "good"         | 89.5%         | 81.4%          | 71.5%             | 3.0%               | 30.5% / 33.3%                       | 0.02       | 6                 | 1.8 / 3.9                   | 5.8              | 128 / 119                        | 0               |
| "good", due at 95% of recall     | 96.1%         | 92.5%          | 71.7%             | 3.2%               | 30.5% / 33.3%                       | 0.03       | 6                 | 2.1 / 4.7                   | 8.0              | 131 / 118                        | 0               |
| learned at 3 right checks        | 96.6%         | 93.2%          | 70.7%             | 7.3%               | 30.7% / 33.3%                       | 0.03       | 6                 | 2.7 / 6.0                   | 9.5              | 113 / 103                        | 0               |
| the last check 2 days later      | 97.2%         | 94.4%          | 76.1%             | 6.6%               | 30.7% / 33.3%                       | 0.03       | 6                 | 1.8 / 4.3                   | 9.7              | 156 / 140                        | 0               |
| new words not asked in the round | 97.5%         | 95.0%          | 71.0%             | 3.2%               | 30.6% / 33.3%                       | 0.03       | 6                 | 2.2 / 5.1                   | 9.0              | 130 / 117                        | 0               |
| no spare meanings                | 97.7%         | 94.4%          | 73.4%             | 3.8%               | 43.9% / 97.3%                       | 0.03       | 6                 | 2.2 / 5.2                   | 8.1              | 127 / 115                        | 0               |
| 2 and 6 new words a day          | 97.6%         | 95.1%          | 75.4%             | 2.6%               | 30.7% / 33.3%                       | 0.03       | 6                 | 2.1 / 5.0                   | 8.2              | 130 / 119                        | 0               |
| 3 and 8 new words a day          | 97.4%         | 95.1%          | 73.2%             | 3.2%               | 30.8% / 33.3%                       | 0.03       | 8                 | 2.2 / 5.1                   | 8.6              | 130 / 116                        | 0               |

- **A longer gap before the last check** makes things worse: the word is forgotten more often by then, and a guess passes it.
- **"Good" with a review at 95% of recall** does nearly what "hard" does. "Hard" keeps one retention for the whole app.
- **The spare meanings are needed:** without them a word can be found by ruling out the others almost always once the set is learned.
- **The round of the new words** raises the first check by about 2 points here, less than hoped: it costs little and stays.
- **The limits of new words** stay: 8 a day do not end the set sooner, because the places are taken.

## Other memories

The same path with the rules of the spec.

| case                        | reviews right | truly recalled | first check right | learned, not known | guess, before / after the last word | late, days | most new in a day | min a day, new kana / after | longest day, min | last word met / 95% learned, day | words never met |
| --------------------------- | ------------- | -------------- | ----------------- | ------------------ | ----------------------------------- | ---------- | ----------------- | --------------------------- | ---------------- | -------------------------------- | --------------- |
| shown once lasts 0.5 days   | 94.4%         | 87.9%          | 59.7%             | 30.5%              | 30.3% / 33.3%                       | 0.03       | 6                 | 2.2 / 5.6                   | 8.9              | 200 / 188                        | 7               |
| shown once lasts 2.5 days   | 98.0%         | 96.1%          | 83.4%             | 0.5%               | 30.8% / 33.3%                       | 0.03       | 6                 | 2.1 / 4.8                   | 8.6              | 116 / 104                        | 0               |
| gain ×0.5                   | 93.9%         | 87.9%          | 71.4%             | 8.3%               | 30.9% / 33.3%                       | 0.03       | 6                 | 2.4 / 5.8                   | 10.1             | 163 / 139                        | 0               |
| never says "I don't know"   | 97.4%         | 91.8%          | 82.0%             | 5.0%               | 30.5% / 33.3%                       | 0.03       | 6                 | 2.1 / 4.9                   | 8.0              | 124 / 113                        | 0               |
| always says it              | 97.7%         | 96.7%          | 64.3%             | 1.3%               | 31.0% / 33.3%                       | 0.03       | 6                 | 2.2 / 5.2                   | 8.9              | 140 / 124                        | 0               |
| no clear katakana word      | 97.3%         | 94.5%          | 71.8%             | 3.9%               | 30.5% / 33.3%                       | 0.03       | 6                 | 2.0 / 5.0                   | 9.2              | 146 / 134                        | 0               |
| 80% of them clear (English) | 97.7%         | 95.7%          | 72.6%             | 2.3%               | 30.9% / 33.3%                       | 0.03       | 6                 | 2.7 / 4.9                   | 8.9              | 117 / 102                        | 0               |

The reviews stay above 90% for every memory. The words not known go over 5% in two cases: a meaning shown once that lasts half a day, and a gain halved. The share of first checks right hints at the worst case: 60%, against 73% for the memory assumed. It is no proof, since a learner who never guesses has 64%. Once P13 logs the answers about meanings, it is the figure to look at first.

## What the words cost the kana

| case                            | reads 46 hiragana, day | reads 46 katakana, day | reads all, day | reviews right |
| ------------------------------- | ---------------------- | ---------------------- | -------------- | ------------- |
| no word session                 | 13                     | 27                     | 54             | 99.3%         |
| words on top of the sitting     | 13                     | 27                     | 54             | 99.4%         |
| words inside the same 5 minutes | 13                     | 28                     | 57             | 99.3%         |

On top of the kana's 5 minutes the words cost the kana nothing. A learner who fits both into the same 5 minutes reads every kana about 3 days later.
