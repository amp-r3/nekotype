# @nekotype/sim

The learner simulation that checks the knowledge model. It is a tool run by hand: nothing in `apps/web` or `apps/api` imports it. A change to a rule or a constant of the model runs it, with its output in the pull request (`packages/model/src/constants.ts`).

- `src/learner.ts` — the reference learner, the "truth" the model is measured against: exponential forgetting with a difficulty per kana, of another family than FSRS. Its parameters (`REFERENCE`) are assumptions, listed in the [P7 research note](../../docs/research/2026-11-21-p7-knowledge-model.md). `src/timing.ts` is its answer-time model (motor speed, a phone, practice, distractions).
- `src/run.ts` — the harness: two sittings a day of about 5 minutes, sometimes one skipped, and the metrics. `src/items.ts` holds both tracks, `src/words.ts` loads the committed word chunks.
- `src/policies/production.ts` — `createProductionPolicy`, the model as it runs in the app: a `Fold` and `nextTask` of `@nekotype/model`, with the simulator's tasks and answers converted to keys and log events and no rule of its own. With `{ plan: true }` each session is the production session plan (`createSessionPlan`), turned into the harness's tasks by `src/policies/production-plan.ts`.
- `src/p9.ts` — the acceptance run with the lines of P7 and P9 (`pnpm --filter @nekotype/sim run p9`, about 1.5 minutes; `PART=main|forecast|slow` for one table; `SEEDS`, `DAYS`, `SLOW_SEEDS`).
- `src/p10.ts` — the listening tasks of P10 with the lines of its acceptance item 3 (`pnpm --filter @nekotype/sim run p10`, about 2.5 minutes): first `p9.ts` with `SOUND=1`, where the plan hears every kana and a listening task is answered as a recognition, then the listening tasks a session, the difficulty of the kana with and without them (O10) and one sitting a day (`SimOptions.sittings`, O23) (`SEEDS`, `DIFFICULTY_SEEDS`).
- `src/placement.ts` — the placement test of P11 before day 1 (`SimOptions.placement`): the learner answers each row of `createPlacementPlan` as recalls, with its typos, typing speed and continuations; `src/p11.ts` is its acceptance run with the lines of the P11 plan, D4 (`pnpm --filter @nekotype/sim run p11`; `SEEDS`, `DAYS`).
- The word session of P13 ([Learning: words](../../docs/spec/learning-words.md)), before its screens in the app: `src/meanings.ts` reads the table of words and that of the spare meanings; `src/policies/word-session.ts` runs `createWordPlan` of `@nekotype/model/session` and writes the events of the session (`words`, the reading, `intro`, `meaning`) to the same `Fold`, with no rule of its own; `src/meaning-learner.ts` is the reference memory of a meaning, and `src/meaning-run.ts` plays the session after each kana session (`SimOptions.meanings`).
- `src/p13.ts` — its acceptance run (`pnpm --filter @nekotype/sim run p13`; `PART=main|memory|kana` for one table, the three side by side in under a minute; `SEEDS`, `DAYS`).
- `src/p15.ts` — the days the sentences of P15 open, with the lines of its acceptance item 2: the committed chunk, `isSentenceOpen` of `@nekotype/model/session` at each planned session (`pnpm --filter @nekotype/sim run p15`; `SEEDS`, `DAYS`).

```bash
pnpm --filter @nekotype/sim run p9
SEEDS=200 pnpm --filter @nekotype/sim run p9
pnpm --filter @nekotype/sim run p10
pnpm --filter @nekotype/sim run p11
pnpm --filter @nekotype/sim run p13
pnpm --filter @nekotype/sim run p15
```

The same seed gives the same run. The kana come from `@nekotype/engine` (the tracks, their dependencies and the visually-similar table).

## The research scripts

The research of P7 and P9 ran on scripts and candidate policies of this package: the rule before P7, the FSRS-6 and FSRS-7 planners, the answer-time rules, the two-device merge and the tables of each note (`part3`, `part4`, `part5`, `p7`, `answer-time`, `sensitivity`, `p9-words`, `p9-tasks`, `p9-planner`, `scripts/p9-jmdict.py`). They were removed once their decisions were taken (ADR 134). Each note names the commit its numbers come from; every script is in the tree at `b016eb5`:

```bash
git worktree add ../nekotype-research b016eb5
```
