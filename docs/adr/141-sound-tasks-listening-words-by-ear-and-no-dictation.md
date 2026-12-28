# ADR 141: Sound Tasks: Listening for a Kana, Words by Ear, and No Dictation of a Single Kana

- **Context:** [ADR 099](099-learning-home-methods-and-phases-after-p6.md) planned three sound tasks for P10, all with one voice: listening (sound → kana), dictation (sound → romaji) and minimal pairs (か/が, は/ば/ぱ). [ADR 100](100-knowledge-model-fsrs-planner-and-answer-log.md) gave each a grade. Since then the sounds exist in two voices ([ADR 140](140-kana-sounds-from-designed-voices-under-cc0.md)), and the app teaches words (P13) and sentences (P15) that nobody hears. On 2026-12-28 the maintainer specified P10 ([Phases](../spec/phases.md#p10--sound), [Learning: sound](../spec/learning-sound.md)).
- **Decision:**
  1. **Listening is the one sound task of a single kana.** It takes half of the places in which the session plan gives a learning kana a choice or a build, after a contrast and "hiragana or katakana?". Its grade stays as ADR 100 has it.
  2. **No dictation of a single kana.**
  3. **No task of its own for か or が.** The kana that differ only by ゛ or ゜ are options of a listening task.
  4. **Minimal pairs are asked in words:** a word is played and its spelling is chosen among spellings made by rule, which differ by っ, ー, a long vowel or voicing. It changes no memory, no rule and no confusion.
  5. **The words of the set and the sentences get sounds,** made as those of the kana, once a trial of 30 words and 5 sentences has passed. If it fails, P10 closes with the kana.
  6. **Two voices, one at a time.** The learner chooses the voice in the profile, and a session keeps the one it began with. The voice is a synced setting; whether sound plays belongs to the device.
  7. **P10 comes before the release (P14).**
- **Justification:**
  - A dictated kana never appears on the screen: the learner hears "ka" and types `ka`. The model would grade that as a full recall of か, so the memory of a shape would grow without the shape.
  - English and Russian tell か from が already. Length is what learners of Japanese miss, and it exists only in words: 128 of the 372 words of the set have っ, ー or a long vowel, while the word lists hold three pairs that differ by っ or ー alone. Hence the spellings made by rule.
  - Listening in place of plain recognition alone would fade out: on the simulator a beginner has about 7 choices in a session in the first three days and almost none after day 14, when the new kana have parts and get builds instead.
  - With listening in half of these places the simulator (50 beginners, 60 days; listening answered as a recognition) gives about 3 a session until day 30 and meets every line of P9. The 46 basic hiragana are read on day 12, as before; the reviews rise from 242 to 269, and the next-day recall falls from 92.3% to 91.3%.
  - A switch that syncs would silence a computer because a phone was silenced.
  - The log and the settings change, and before the release that needs no migration ([ADR 061](061-schema-reset-before-release.md)).
- **Rejected alternatives:**
  - _Dictation that grades nothing:_ practice of romaji, which is the way to answer and not the goal.
  - _Listening for learned kana:_ a choice is weaker evidence than the recall of a review.
  - _Both voices mixed in a session:_ the gain of several talkers is small, and a replication did not find it ([research note](../research/2026-11-21-kana-learning-methods.md)).
  - _Sounds for all 1,894 words:_ about four times as many files for the maintainer to hear. They can follow later.
  - _Sound that ignores the silent mode of a phone:_ it would play aloud after every task in a quiet place. A button that skips the tasks by ear serves the same learner.
- **Consequences:**
  - ADR 099, point 7, and the rows of dictation and minimal pair in ADR 100, point 4, are amended. The task type `dictation` leaves the log format, and `pair` becomes the word by ear.
  - A session gets sound controls, which the design system ruled out until now.
  - The words outside the set stay silent, so in a kana session some words are heard and most are not.
- **Status:** In force.
