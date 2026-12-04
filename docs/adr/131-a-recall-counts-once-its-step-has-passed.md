# ADR 131: A Recall Counts Toward Learning Only Once Its Step Has Passed, and the Step Counts From the Last Counted Recall

- **Status:** In force.
- **Context:**
  - [ADR 100](100-knowledge-model-fsrs-planner-and-answer-log.md), point 2, has learning steps in time: a learning kana comes back 30 s after its last answer, the step doubles after each correct recall (30 s, 1, 2, 4, 8 min), and 5 correct recalls in a row make it learned. Its task order ends with "a learning kana whose step has not passed": when nothing else is left, the planner gives a kana before its step rather than end the session.
  - The fold counted every correct recall toward the 5, the early ones too. A product audit (2026-12-04) found that within one session the fallback asks the same few kana every 20–30 s, so 5 correct recalls come in about two minutes, from short-term memory. The steps were in the planner's order, not in what makes a kana learned.
  - `packages/sim` shows the cost: the next-day recall of a new kana was 44–48% ([ADR 100](100-knowledge-model-fsrs-planner-and-answer-log.md), point 3, put it at about 46% and called the relearning on the second day part of the plan). A kana was "learned" on the first day and mostly forgotten by the next.
  - Counting a recall only after its step, with the step measured from the last answer as before, stalls learning: each early answer moves `lastAt`, so a step of a minute or more never passes within a session, and with `LEARN_MAX` kana learning no new kana comes. On the P9 production plan the beginner read the 46 basic hiragana on day 33.5 (median) instead of 7, and the 104 never within 60 days.
- **Decision:**
  1. **A correct recall adds to the streak only when its step has passed** at the answer: `at − stepAt ≥ STEP_MS × 2^streak`. A recall before it (the planner's fallback, a word, the round) still grades the memory and still resets the streak when it is wrong; it adds nothing when it is right. This amends ADR 100, point 2 ("Learning steps in time").
  2. **The step counts from `stepAt`**, a new field of the item state: the time of its introduction, of the last error that reset its streak, or of the last recall that added to it. An answer before the step leaves it, so early answers do not push the step back. `stepPassed` reads `stepAt`, for the fold, the planner's order and the readable words alike; this amends ADR 100, point 2 ("Tasks": a step "has passed" from `stepAt`), and [ADR 127](127-the-model-on-the-production-plan.md), point 3 (`now − stepAt` in place of `now − lastAt`). `lastAt` stays the time of the last event that updated the kana: the memory's elapsed time reads it.
  3. **The planner is unchanged:** it still gives a waiting kana when nothing else is left, so a short session does not end early.
  4. **No constant changes:** `STEP_MS`, `GRADUATE` and `LEARN_MAX` stay as they are, so that the runs below show the effect of `stepAt` alone.
  5. **The lines of `packages/sim` move** (`pnpm --filter @nekotype/sim run p9`): the beginner reads the 46 basic hiragana by day 13 (was day 8), and each slow learner is at most 3 points under its P7 review retention (was 2; [ADR 127](127-the-model-on-the-production-plan.md), point 5). The other lines stay.
- **Justification:**
  - A recall seconds after the kana was shown measures the last half minute, not memory; [ADR 127](127-the-model-on-the-production-plan.md), point 3, already kept such reads out of the words for the same reason.
  - The runs, 50 beginners, the reference learner (`p9`: the production plan with words, the round and 3% slips; `p7`: the production model):

    |                                                                                                        | before                       | after                         |
    | ------------------------------------------------------------------------------------------------------ | ---------------------------- | ----------------------------- |
    | next-day recall of a new kana (`p9`, hiragana, P7 row / production plan)                               | 44.2% / 48.3%                | 94.2% / 92.3%                 |
    | next-day recall of a new kana (`p7` main table)                                                        | 44%                          | 94%                           |
    | the 46 basic hiragana read, day (median)                                                               | 7                            | 12                            |
    | the 104 hiragana read, day (median)                                                                    | 13                           | 25–27                         |
    | kana known on day 14 (production plan)                                                                 | 103.3                        | 49.7                          |
    | review retention (production plan)                                                                     | 94.0%                        | 99.5%                         |
    | reviews in 60 days (production plan, hiragana)                                                         | 921                          | 226                           |
    | minutes a day, days 1–14                                                                               | 9.1                          | 9.9                           |
    | forecast of the next row, median error (hiragana / both tracks)                                        | 1 / 1 session                | 0 / 0 sessions                |
    | slow learners against P7 (`recallGain ×0.5`, `gainExponent ×1.5`, `lapseKeep ×0.5`, `recallGain ×1.5`) | +1.2, −0.4, 0.0, −0.3 points | +1.2, −2.3, −0.2, +0.3 points |

  - What is called learned is now kept: 92–94% the next day against 44–48%, and the reviews hold 99% instead of 94%. The price is time: the basic hiragana take 12 days instead of 7. The maintainer took that trade: the earlier progress was mostly not kept.
  - `gainExponent ×1.5` loses 2.3 points against its P7 value because P7's value was measured with the early recalls: on both sides of the comparison it now takes the same 30 days to read the basic kana (P7 row 29.5 days, the plan 30), and its retention is 88.7% against 91.0%. The line had no margin for a change of the learning rule itself.
  - The rejected step anchor (`lastAt`) is the run in the last point of the context: it misses three lines.
- **Rejected alternatives:**
  - _Keep counting early recalls:_ the learned state is mostly not kept the next day.
  - _Count from `lastAt`:_ early answers push the step back without end; the beginner reads the basic hiragana on day 33.5.
  - _Stop giving waiting kana (end the session):_ sessions end after a few tasks on day 1; a separate decision if wanted.
  - _Tune `STEP_MS`, `GRADUATE` or `LEARN_MAX` in the same change:_ left out on purpose (point 4); a later change can, with its own runs.
- **Consequences:**
  - `ItemState` has `stepAt`; it is folded from the log, never stored, so no schema or sync change follows.
  - A kana takes at least 15.5 min from its introduction to learned, so a first session of a few minutes learns none ([Learning](../spec/learning.md)), and the home's session outline of an empty log shows 5 introductions and 25 learning tasks (was 6 and 24).
  - Test fixtures follow the rule: `syntheticLog` answers a learning kana met before its step right at `EARLY_OK` = 0.99 (LEARNING_OK = 0.8 there kept the log from reaching katakana), `@nekotype/model/testing` has `LEARN_GAPS` and `learnAts` for a kana learned in tests, and the digests of `fold.digest.test.ts`, `fold.format3.test.ts` and `rng.test.ts` are recorded again; the forecast digests start later in the logs (10,000 and 6,000 events), as the logs reach katakana later. The web simulation test gives each task 4 s, as a real session, and expects 45 kana after 40 sessions (measured 53).
  - [Phases](../spec/phases.md) keeps the lines of P7 and P9 as they were met when those phases closed.
