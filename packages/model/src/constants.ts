/**
 * The constants of the knowledge model, as simulated for candidate A4 (ADR 100). A change to one
 * is made only with a run of `pnpm --filter @nekotype/sim run p9`, its output in the pull
 * request and the maintainer's consent (rule 3b of the P7 plan).
 */

export const DAY_MS = 86_400_000;

/** Kana learning at once. */
export const LEARN_MAX = 5;
/** First learning step; doubled per correct recall. */
export const STEP_MS = 30_000;
/** A learned kana is never due sooner than this after its last answer. */
export const REVIEW_WAIT_MS = 60_000;
/** The quantile of a device's correct answer times that separates good from hard (ADR 115). */
export const PACE_QUANTILE = 0.9;
/** Step of the streaming quantile, in log ms. */
export const PACE_STEP = 0.05;
/** Correct answers a pace needs before it grades. */
export const PACE_MIN = 20;
/** Correct recalls in a row to be learned. */
export const GRADUATE = 5;
/** Requested retention (the first lever: 0.93, ADR 100). */
export const RETENTION = 0.9;
/** Requested retention at full pressure. */
export const RETENTION_MAX = 0.98;
/** Review retention that adaptation holds. */
export const GOAL = 0.9;
/** Rate of the moving average of reviews. */
export const ADAPT_RATE = 0.05;
/** Points below the goal at full pressure. */
export const PRESSURE_SPAN = 0.1;
/** Added correct recalls at full pressure. */
export const EXTRA_RECALLS_MAX = 2;
/** A gap counts when over an hour. */
export const GAP_MIN_MS = 3_600_000;
/** Gaps in the median. */
export const GAPS_KEPT = 10;
/** Expected next session until a gap is known. */
export const HORIZON_DEFAULT_MS = 43_200_000;
/** Tasks of a session at most. */
export const SESSION_TASKS = 30;
/** Recognition on a learning kana. */
export const RECOGNITION_SHARE = 0.25;
/**
 * Choices on a learning kana asked by ear when its sound can be heard (P10 plan, D12). A change
 * needs a run of `pnpm --filter @nekotype/sim run p10`.
 */
export const LISTENING_SHARE = 0.5;
/** Introduced kana the other track may lag. */
export const TRACK_LAG = 10;
/**
 * Kana of the selected track that may learn at once whatever the other track holds (P16 plan,
 * D1): a place frees up 15.5 minutes after its kana came at the earliest, so the other track's
 * learning kana would keep the selected track out of whole sessions.
 */
export const TRACK_PLACES = 2;
/** Learned → mastered (A52). */
export const MASTERED_STABILITY_DAYS = 21;
/** Word tasks the learner keeps: a word among them is not given again (ADR 118, point 1). */
export const WORDS_RECENT = 30;
/** Planner tasks between two word slots of a session (ADR 118, point 1). */
export const WORD_EVERY = 5;
/** Readable words of the selected track a session needs to give words (ADR 116, point 4). */
export const WORDS_START = 25;
/** Kana of the round after a session at most (ADR 118, point 4). */
export const ROUND_MAX = 5;
/** Rule errors in a row that show a rule again (ADR 117, point 3; ADR 118, point 6). */
export const RULE_ERRORS = 2;
/** Word slots after a rule introduction that draw words needing the rule (ADR 118, point 6). */
export const RULE_WORDS = 2;
/** The task of a session at which the fluency run comes (P9 plan, D17). */
export const FLUENCY_AT = 15;
/** Accurate learned kana a fluency run needs (ADR 118, point 7). */
export const FLUENCY_MIN = 8;
/** Kana of a fluency run at most: about 20 s at 1.5 s a kana. */
export const FLUENCY_MAX = 12;
/**
 * Rejected keys a `place` answer may have and still be right, from 1, with no reveal and no kana
 * named (P11 plan, D2): a typo in the placement test is no evidence of not knowing the kana.
 */
export const PLACE_SLIP_MISSES = 2;
/**
 * Rows not known in a row that end the placement test (P11 plan, D3): the track is learned in
 * order, so two rows missed in a row mark where the learner's knowledge ends.
 */
export const PLACE_STOP_ROWS = 2;
/** Options of a contrast at most (ADR 117, point 5). */
export const CONTRAST_OPTIONS = 4;
/**
 * Options of a recognition and of a transfer: the answer and three introduced kana (learning.md,
 * "Recognition options"). A kana the learner has not met is never an option, so with fewer than
 * three to offer the plan gives a recall instead.
 */
export const CHOICE_OPTIONS = 4;
/** Kana of the word of "find the error" at most: the pick stays on the keys 1–9. */
export const MISMATCH_MAX_KANA = 9;
/** Recall answers per kana in the view. */
export const RECENT_RECALLS = 10;
/** Outcomes per kind for the forecast. */
export const OUTCOMES_KEPT = 200;
/** Fewer: the forecast uses the model. */
export const OUTCOMES_MIN = 20;
/** Sittings in the median. */
export const SITTINGS_KEPT = 10;
/** A sitting until one is known. */
export const SITTING_DEFAULT_MS = 300_000;
/** Task intervals in the median. */
export const TASK_MS_KEPT = 200;
/** A task until intervals are known. */
export const TASK_DEFAULT_MS = 4_000;
/** Answer time of a correct answer in a play. */
export const PLAY_OK_MS = 1_200;
/** Answer time of a wrong answer in a play. */
export const PLAY_WRONG_MS = 2_500;
/** Plays per forecast. */
export const FORECAST_PLAYS = 10;
/** Longest play, in sessions. */
export const FORECAST_MAX_SESSIONS = 60;
/** Longest play, in sittings. */
export const FORECAST_MAX_SITTINGS = 240;
/** Settled forecasts used for a correction. */
export const FORECAST_HISTORY = 10;
/** Settled forecasts needed for a correction. */
export const FORECAST_HISTORY_MIN = 3;

// The weak-kana labels (P8 plan, D1). The mix and the fluency run read them too (P9 plan, D14,
// D16), so from P9 a change needs a sim run like any other here.
/** Recall answers among the last RECENT_RECALLS needed to call a learning kana weak by accuracy. */
export const WEAK_MIN_RECALLS = 5;
/** Accuracy below which a learning kana is weak. */
export const WEAK_ACCURACY = 0.8;
/** Confusions of a learning kana that make it weak. */
export const WEAK_CONFUSIONS = 2;
/** Right typed answers in a row after which a kana is no longer weak by its confusions (P16 plan, D16). */
export const WEAK_CLEAR = 3;

// The words of P13 (docs/spec/learning-words.md). A change needs a run of
// `pnpm --filter @nekotype/sim run p13`.
/** Right checks that learn a word. */
export const WORD_RIGHT = 4;
/** The grade of a right answer about a meaning: hard, as a right choice of a kana. */
export const WORD_GRADE = 2;
/** The least time between an introduction or a check and the next check that counts. */
export const WORD_GAP_MS = 21_600_000;
/** Days before a word said to be known is asked again. */
export const WORD_KNOWN_DAYS = 3;
/**
 * New words a local day, and words learned at a time: while the selected track has a kana not
 * introduced, and after that.
 */
export const WORDS_NEW = [3, 6] as const;
export const WORDS_PLACES = [10, 20] as const;
/** Every so many learned words are marked once, at the end of a word session. */
export const WORDS_MILESTONE = 25;
