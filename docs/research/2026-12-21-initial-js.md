# Room in the Initial JS and the Session Chunk Before P13 and P15

Measured from 2026-12-19 to 2026-12-21 on `main` at a245516. The question: is there room in the two size budgets for P13 (vocabulary) and P15 (sentences), and what can be freed?

The words used below:

- **Initial JS**: the one chunk `index-*.js` that loads with the page. Budget: 35 KB gzip.
- **Session chunk**: `session-runtime-*.js`. Budget: 25 KB gzip (the line "lazy route chunk").
- **Home total**: the initial JS plus the lazy chunks that `/` asks for by itself on every visit: the model, the insights, the home's panels, the dictionary part `home` and what they share.
- **Session start**: the JS that a first session loads on top of the home total.
- 1 KB is 1,024 bytes. A size is gzip unless marked brotli (quality 11, as in `check-budget.mjs`). In "−514 / −428" the first number is gzip, the second brotli, both in bytes.

## 1. Conclusion

1. **There is no room for both phases today.** Free: 0.95 KB of initial JS and 3.39 KB in the session chunk. P13 and P15 together may need 1.4–2.1 KB and 3–5.5 KB; P13 alone may already reach the limit of the initial JS (an estimate, section 3).
2. **Initial JS: the goal of 3–4 KB is met.** Built together, the changes give −4.23 KB (34.05 → 29.81 KB, 5.19 KB free). Three small ones give almost all of it: the row label without the kana tables, the logo as a file, the session's strings in the session's part of the dictionary.
3. **Session chunk: the goal of 2–3 KB is not met.** It loses 0.87 KB (21.61 → 20.74 KB, 4.26 KB free); the rest is code that every session runs. P13 fits. The code of P15 should come in a chunk of its own.
4. **Order:** row label and logo before P13 (3.69 KB of the initial JS); strings, merged chunks and the two session changes before P15.
5. **Speed, apart from size:** the idle prefetch takes bandwidth from the home. Started after the home (PR 6), it lets the home of a first visit stand about 0.2 s sooner on production over HTTP/2; over HTTP/3 nothing measurable changes.
6. **Reserve:** the learn store as a lazy chunk, with the log still read at once, gives 2.71 KB more of the initial JS at a medium price.

## 2. Baseline

```bash
git checkout a245516
pnpm install --frozen-lockfile
GITHUB_SHA=a24551698ff048275ccf3d5c1cbf847ceae94c22 pnpm run build && pnpm run budget
```

The fixed `GITHUB_SHA` keeps the version string in the bundle the same in every experiment. Node 24.15.0, pnpm 10.33.3, Vite 8.3.5, Rolldown 1.2.16 (Oxc 0.156.0), Preact 11.1.0, @preact/signals 2.11.4 (signals-core 1.14.5).

| What                          | Files | Raw, B  | gzip, B                    | brotli, B |
| ----------------------------- | ----- | ------- | -------------------------- | --------- |
| Initial JS                    | 1     | 95,825  | 34,865 (34.05 of 35 KB)    | 30,530    |
| Session chunk                 | 1     | 68,993  | 22,127 (21.61 of 25 KB)    | 19,915    |
| First load, as the budget has | 8     |         | 105,334 (102.87 of 160 KB) | 99,901    |
| Home total                    | 17    | 154,281 | 57,736                     | 51,107    |
| Session start                 | 9     | 104,970 | 35,189                     | 31,677    |
| All JS but the content        | 51    | 389,949 | 137,987                    | 122,444   |

Production served the same `index` and `session-runtime` files, byte for byte. It sends them as brotli of about quality 4 (`index`: 35,361 B on the wire), so the gzip column is closer to what a visitor downloads than the brotli column.

## 3. What is in the two chunks

Bytes come from the source map and are exact. "Marginal gzip" is an **estimate** of what the chunk would lose without the module: its gzip with and without those bytes. The marginals do not add up to the chunk.

### Initial JS

| Part                                           | Bytes  | Marginal gzip | Why it is here                                                                  |
| ---------------------------------------------- | ------ | ------------- | ------------------------------------------------------------------------------- |
| Preact, its hooks and JSX runtime              | 14,049 | 5,641         | the framework                                                                   |
| `pages/learn`: the page and the home           | 13,332 | 3,658         | `/` is in the first chunk by decision (ADR 067, ADR 113)                        |
| `entities/learn`: the store, the log, insights | 12,058 | 4,350         | `learn-page.tsx` and `home-screen.tsx` import `@/entities/learn` (ADR 112)      |
| `shared/i18n`: the English core and the loader | 8,864  | 2,777         | the core is static so that English needs no request (ADR 057)                   |
| signals-core and @preact/signals               | 8,437  | 2,823         | the framework                                                                   |
| `shared/ui`                                    | 7,416  | 2,393         | the shell; 2,142 B (marginal 777) are the cat: first visit, "nothing due", 404  |
| `shared/lib`: the router, IndexedDB, storage   | 7,155  | 2,538         | `init.ts`                                                                       |
| `app/App.tsx`                                  | 6,091  | 2,144         | 3,562 B of it are the logo, an SVG inlined as a data URI                        |
| Code the bundler writes                        | 3,789  | 1,705         | the preload list of 31 files (1,076 B), 30 `import()` calls, the export list    |
| `packages/shared`: the log codec, settings     | 3,670  | 1,369         | the store reads the log with it                                                 |
| `packages/engine`: the kana tables             | 3,123  | 1,986         | only `lib/rows.ts`, for the name of a row (`next: the k row`), and `trackOfKey` |

The largest single modules: `preact.mjs` 10,821 B / 4,360; `App.tsx` 6,091 / 2,144; `i18n/en.ts` 5,739 / 1,674; `learn-store.ts` 5,678 / 2,162; signals-core 4,700 / 1,554; @preact/signals 3,737 / 1,269; `home-screen.tsx` 3,556 / 1,011; `log-codec.ts` 2,994 / 1,147; `preact/hooks` 2,890 / 1,071; `learn-page.tsx` 2,522 / 785; `insights-state.ts` 2,274 / 679; `idb.ts` 2,161 / 696; `cat.tsx` 2,142 / 777; `log.ts` 2,024 / 724.

**The logo got in by accident.** It was a file of its own until commit 264018f (2026-11-09, ADR 065). The cleaner drawing shrank it from 4,317 to 3,562 B, under the 4,096 B below which Vite inlines an asset. Building both commits confirms it: `lockup.svg` is in `dist` before and gone after, and the entry holds `data:image`. ADR 034 and `docs/architecture/quality-gates.md` still describe it as an SVG of the first load.

### Session chunk

| Module                                        | Bytes  | Marginal gzip | Role                                            |
| --------------------------------------------- | ------ | ------------- | ----------------------------------------------- |
| `ui/session-screen.tsx`                       | 10,512 | 2,834         | the screen of every task                        |
| `shared/ui/kana-task.tsx`                     | 6,220  | 1,513         | the card of a task                              |
| `model/session.ts`                            | 4,875  | 1,824         | the core                                        |
| `model/stream.ts`                             | 4,663  | 1,485         | words, rules, the fluency run, rows of the test |
| `shared/ui/task-controller.ts`                | 3,292  | 1,132         | the DOM of a keystroke                          |
| `ui/session-test-result.tsx`                  | 2,883  | 585           | **only** after a placement test                 |
| `model/typed.ts`, `lib/typed-answer.ts`       | 5,399  | 1,747         | recall, introductions; the answers of a word    |
| `model/choice.ts`                             | 2,646  | 828           | recognition and the other choices               |
| `input-source.ts`, `input-adapter.ts`         | 3,086  | 1,045         | keys and IME                                    |
| `shared/ui/kana-word.tsx`, `session-word.tsx` | 3,698  | 853           | words on the screen                             |
| engine `data/origins.ts`                      | 1,131  | 489           | **only** katakana transfers                     |
| `ui/session-reading.tsx`                      | 1,136  | 263           | **only** the end of a reading session           |

The runtime also imports statically the chart of the kana table (2,458 B), which only the result of a test draws, so every session loads it.

### What was looked for and not found

- **Duplicates between chunks:** none. 264 modules, each in one chunk.
- **Barrels:** no code of a barrel and no module kept by one. The first chunk has 80 modules. 35 of its declarations are used only by lazy chunks: 1,617 B, at most 582 B gzip in all, the largest `readUnsent` (233 B). Not worth a change.

### Growth since the close of P9

Every commit from 16db690 on was built with one version string.

| Period        | Initial JS, B       | Session chunk, B                                                    |
| ------------- | ------------------- | ------------------------------------------------------------------- |
| Close of P9   | 32,237              | 20,089                                                              |
| P11           | +1,074              | +1,790                                                              |
| P12           | +738                | −1,860 (+956, and −2,816 when the word romaji left the chunk, #311) |
| P16           | +779                | +1,012                                                              |
| Fixes between | +37                 | +1,096                                                              |
| a245516       | 34,865 (**+2,628**) | 22,127 (**+2,038**)                                                 |

- Largest additions to the initial JS: the first visit (#297) +732, the word card's host and loader (#311) +437, "Back" closes the top layer (#331) +408, the placement test (#296) +328.
- Largest additions to the session chunk: the placement test (#296) +1,422, the reading words (#315) +1,036, the rejected key and Backspace (#323) +754, the task screen (#332) +542.

### What P13 and P15 may need

An **estimate**: neither phase is specified yet (`docs/spec/phases.md`).

- **Initial JS: 0.7–1.05 KB per phase**, so 1.4–2.1 KB for two. Assumption: they grow it as P11, P12 and P16 did.
- **Session chunk: 1.5–3 KB for P13.** Assumption: two or three new kinds of task (a word with its meaning, the choice of a meaning, the word for a meaning). In P9 the first word tasks cost 3,580 B, the three choices 1,062 B, build and transfer 1,629 B, the fluency run 390 B.
- **Session chunk: 1.5–2.5 KB for P15.** Assumption: a sentence reuses the stream of a word and adds spaces, the particle rules, the translation and the credit of the author (A19). O17–O19 are open.

What that makes of the two budgets, in KB:

|                                             | Initial JS (limit 35) | Session chunk (limit 25) |
| ------------------------------------------- | --------------------- | ------------------------ |
| Today                                       | 34.05                 | 21.61                    |
| After P13, nothing changed                  | 34.8–35.1             | 23.1–24.6                |
| After P13 and P15, nothing changed          | **35.5–36.2**         | 24.6–**27.1**            |
| PR 1–5 of section 6 done, before the phases | 29.79                 | 20.74                    |
| After P13 and P15, PR 1–5 done              | 31.2–31.9             | 23.7–**26.2**            |
| The same, P15 in a chunk of its own         | 31.2–31.9             | 22.2–23.7                |

## 4. Experiments

Each variant was built alone from a245516, the changes of code in a worktree of their own, the build settings (16–23) one at a time in a shared one.

### The variants

| #   | Hypothesis and change                                                                 | Saves (gzip / brotli)        | Where the weight went                                                      | Risk                                                                       | Complexity               | Verdict                                                               |
| --- | ------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------- |
| 1   | The head of a row from its id, not from the kana tables                               | initial −2,162 / −1,332      | the tables go to a lazy chunk the home loads; −369 / −66 in all            | low: a test compares the heads with the table                              | low: 2 small files       | **do**                                                                |
| 2   | The logo as a file (`?no-inline`) with a preload in `index.html`                      | initial −1,617 / −1,333      | an SVG of 1,416 B, one more request; first load −136 / −20                 | low                                                                        | 2 lines                  | **do**, with the preload                                              |
| 3   | 35 strings that only the session and its summary use go to the part `session`         | initial −514 / −428          | +457 / +396 in the part, which a session loads anyway                      | low: a screen without the part would show raw keys                         | low: keys are renamed    | **do**                                                                |
| 4   | Two chunks for the small modules the home's lazy chunks share                         | initial −196 / −173          | nowhere: home total −1,297 / −1,113, 17 → 8 files                          | low                                                                        | low: two lists of paths  | **do**                                                                |
| 5   | The table of origin kanji only for a katakana session                                 | session −404 / −287          | a file of 1.2 KB raw; all JS +91 / −3                                      | low: without it the pair shows alone, as now when the origins fail         | low                      | **do**                                                                |
| 6   | The result of a placement test in a chunk of its own, imported by the session runtime | session −391 / −344          | a chunk of 1.3 KB; session start **−2,842 / −2,580**, all JS +1,029 / +867 | medium: it must be in hand before the test, or the test cannot end offline | low                      | **do**                                                                |
| 7   | The idle prefetch starts after the home's parts and one more idle moment              | initial +35 / +48            | nothing moves                                                              | low                                                                        | about 10 lines           | **do**: for speed, not for size (section 4, "Time")                   |
| 8   | The learn store, the log and the insights in one lazy chunk                           | initial −5,037 / −4,437      | home total +513 / +599                                                     | **high: the home is later** (+61 to +241 ms with a long log)               | medium                   | do not                                                                |
| 9   | The same, but the log is still read at once by the first chunk                        | initial −2,770 / −2,444      | home total +619 / +630                                                     | medium: the store's signals go through a facade                            | medium                   | return when less than 1 KB of the initial budget is left after 1–4    |
| 10  | The first visit and the cat lazily                                                    | initial −504 / −419          | home total +225 / +145                                                     | the cat comes later on a first visit                                       | medium                   | return together with 11                                               |
| 11  | 10 and the 404 screen lazily                                                          | initial −1,536 / −1,323      | home total +116 / +35, 3 files more in all                                 | as 10                                                                      | medium                   | return when 1–4 are used up, before 9                                 |
| 12  | The word mechanic (`stream.ts`) in a chunk of its own                                 | session −2,177 / −1,876      | session start **+1,146 / +1,205**, all JS +1,408                           | medium                                                                     | medium                   | do not for the code of today (ADR 129 holds for a dynamic import too) |
| 13  | The reading session in a chunk of its own                                             | session −183 / −266          | all JS +1,014                                                              | low                                                                        | medium                   | do not                                                                |
| 14  | Drop the plural forms English does not use (`.few`, `.many`)                          | initial −118 / −85           | nowhere: all JS −416 / −359                                                | low                                                                        | medium: the type of keys | do not                                                                |
| 15  | Short names for the keys of the dictionary at build time                              | at most −512 / −429          | nowhere; session at most −213                                              | high: dynamic keys                                                         | high: a build step       | do not                                                                |
| 16  | The classic JSX transform                                                             | initial −286 / −206          | nowhere: session −140, all JS −807 / −670                                  | low                                                                        | a plugin of our own      | return when the last 0.3 KB decides                                   |
| 17  | `optimization.inlineConst: { mode: 'all', pass: 3 }`                                  | initial −138 / −95           | nowhere: all JS −214                                                       | low                                                                        | 1 line                   | return with 16                                                        |
| 18  | No preload lists (`modulePreload: false`)                                             | initial −603 / −374          | nowhere                                                                    | each nested import costs a round trip                                      | 1 line                   | do not                                                                |
| 19  | Shorter names of files: a 6-character hash; the hash alone                            | −154 / −117; −299 / −198     | nowhere                                                                    | reports and the network panel lose the names                               | 1 line                   | do not                                                                |
| 20  | Another minifier: esbuild; terser, 3 passes; terser with unsafe options               | +745; +23 / −242; −50 / −289 | all JS +3,245; +507; +340                                                  |                                                                            | a development dependency | do not                                                                |
| 21  | `treeshake`: properties and unknown globals have no side effects                      | initial −658 / −608          | nowhere                                                                    | **breaks the app** (section 5)                                             | 3 lines                  | never                                                                 |
| 22  | `target: 'esnext'`; `moduleSideEffects: 'no-external'`; `pifeForModuleWrappers` off   | −6; 0; 0                     |                                                                            |                                                                            |                          | no effect                                                             |
| 23  | Order of modules by id; `chunkOptimization: false`                                    | +121; all JS +517            |                                                                            |                                                                            |                          | do not                                                                |
| 24  | `modulepreload` links for the home's files in `index.html`                            | nothing: for speed only      | nothing moves                                                              | the header comes 0.1 s later over HTTP/2, the home 0.25–0.45 s sooner      | medium: a build step     | return in P14, if the first visit must get faster (section 4, "Time") |

**Dependencies.** Preact, its hooks, its JSX runtime and the signals are about 8.5 KB of the 34.05 (the sum of the marginals: an estimate). Other versions of them give no room worth a change:

| Versions                                              | Initial JS  | Session chunk | All JS but the content |
| ----------------------------------------------------- | ----------- | ------------- | ---------------------- |
| Preact 11.3.0, @preact/signals 2.12.0 (both newest)   | −10 / −28   | +27 / +42     | −17 / −56              |
| Preact 11.3.0, @preact/signals 2.11.4                 | −57 / −75   | +29 / +48     | −86 / −96              |
| Preact 10.29.8 (a major version back), signals 2.11.4 | −340 / −280 | 0 / +40       | −380 / −379            |

Only sizes were measured: the tests were not run on these versions. No other library was tried in their place.

### All figures

Change against the base, gzip / brotli, bytes; in the brackets the number of files. Not here: 15, a calculation and not a build; 19, 20, 22 and 23, settings that gain too little or lose; 24, which changes only the HTML.

| #   | Initial JS      | Session chunk   | First load (files)  | Home total (files)   | Session start (files) | All JS but the content (files) |
| --- | --------------- | --------------- | ------------------- | -------------------- | --------------------- | ------------------------------ |
| 1   | −2,162 / −1,332 | +12 / +46       | −2,164 / −1,331 (8) | −369 / −66 (17)      | +70 / +104 (9)        | −267 / +59 (51)                |
| 2   | −1,617 / −1,333 | +3 / +29        | −136 / −20 (9)      | −1,621 / −1,405 (17) | −1 / +33 (9)          | −1,635 / −1,383 (51)           |
| 3   | −514 / −428     | −1 / +2         | −516 / −430 (8)     | −524 / −499 (17)     | +457 / +396 (9)       | −120 / −162 (51)               |
| 4   | −196 / −173     | −47 / −55       | −197 / −161 (8)     | −1,297 / −1,113 (8)  | −48 / −66 (9)         | −1,445 / −1,270 (42)           |
| 5   | −3 / −31        | −404 / −287     | −7 / −18 (8)        | −29 / −117 (17)      | −416 / −303 (9)       | +91 / −3 (52)                  |
| 6   | +51 / +6        | −391 / −344     | +51 / +6 (8)        | +51 / −30 (17)       | −2,842 / −2,580 (8)   | +1,029 / +867 (52)             |
| 7   | +35 / +48       | +6 / +8         | +32 / +45 (8)       | +33 / +47 (17)       | 0 / −6 (9)            | +40 / +49 (51)                 |
| 8   | −5,037 / −4,437 | +96 / +129      | −5,039 / −4,437 (8) | +513 / +599 (18)     | +92 / +128 (9)        | +751 / +826 (52)               |
| 9   | −2,770 / −2,444 | +22 / +48       | −2,773 / −2,445 (8) | +619 / +630 (17)     | +18 / +48 (9)         | +743 / +748 (51)               |
| 10  | −504 / −419     | −20 / +52       | −500 / −409 (8)     | +225 / +145 (17)     | −21 / +57 (9)         | +261 / +286 (51)               |
| 11  | −1,536 / −1,323 | −6 / +9         | −1,531 / −1,314 (8) | +116 / +35 (18)      | −6 / +21 (9)          | +985 / +764 (54)               |
| 12  | +42 / +34       | −2,177 / −1,876 | +39 / +33 (8)       | +240 / +191 (18)     | +1,146 / +1,205 (11)  | +1,408 / +1,388 (54)           |
| 13  | +25 / +32       | −183 / −266     | +25 / +33 (8)       | +27 / −67 (17)       | −181 / −262 (9)       | +1,014 / +718 (52)             |
| 14  | −118 / −85      | +2 / +33        | −121 / −85 (8)      | −224 / −246 (17)     | −85 / −9 (9)          | −416 / −359 (51)               |
| 16  | −286 / −206     | −140 / −104     | −288 / −206 (8)     | −379 / −317 (17)     | −159 / −122 (9)       | −807 / −670 (51)               |
| 17  | −138 / −95      | −2 / +15        | −140 / −94 (8)      | −188 / −198 (17)     | −32 / −23 (9)         | −214 / −224 (51)               |
| 18  | −603 / −374     | −68 / −53       | −603 / −374 (8)     | −664 / −439 (17)     | −68 / −53 (9)         | −882 / −648 (51)               |
| 21  | −658 / −608     | −152 / −137     | −660 / −608 (8)     | −724 / −670 (17)     | −223 / −197 (9)       | −1,015 / −919 (51)             |

### The best variants together

1–7 in one build, in the form section 6 gives them, with their tests changed:

| What                   | Base    | Together | Change, gzip / brotli | Files   |
| ---------------------- | ------- | -------- | --------------------- | ------- |
| Initial JS             | 34,865  | 30,529   | **−4,336 / −3,101**   | 1       |
| Session chunk          | 22,127  | 21,240   | **−887 / −710**       | 1       |
| First load             | 105,334 | 102,480  | −2,854 / −1,788       | 8 → 9   |
| Home total             | 57,736  | 54,108   | −3,628 / −2,777       | 17 → 8  |
| Session start          | 35,189  | 32,307   | −2,882 / −2,589       | 9 → 8   |
| All JS but the content | 137,987 | 135,710  | −2,277 / −1,587       | 51 → 44 |

- **The gains add up.** Alone the seven save 4,406 B of the initial JS and 822 B of the session chunk; together 4,336 and 887. No part of the 887 B moved into a file that every session loads: the start of a session gets lighter by 2,882 B.
- Without variant 7 (the prefetch) the initial JS is 30,503 B (29.79 KB); no other figure differs by more than 25 B.
- `pnpm run verify:quick`: every step passes (2,500 unit tests, types, lint, formatting, `docs:check`, budgets).
- `pnpm run e2e`: all 81 tests pass (13 of them in WebKit) and the 5 of the sync.
- Without a network after the idle prefetch, a placement test can be taken on both: its result shows the kana table, and "continue the test" opens the next one.
- `pnpm run e2e:latency`: passes on both, two runs each, alone on one machine (speed index 1.4–1.9). The figures of the two runs:

| What                                     | Limit   | Base              | Together          |
| ---------------------------------------- | ------- | ----------------- | ----------------- |
| Keystroke work, p95 (worst)              | 8 (25)  | 2.4, 2.6 (4.9)    | 2.4, 2.4 (4.4)    |
| Keystroke to the next frame, p95 (worst) | 33 (50) | 18.5, 18.2 (23.5) | 17.1, 17.4 (22.8) |
| Fold of 40,000 answers                   | 100     | 49, 46            | 45, 45            |
| Forecast of the next row                 | 200     | 39, 36            | 35, 36            |
| Home after a ready store: forecast       | 300     | 164, 148          | 148, 162          |
| Home after a ready store: got stronger   | 300     | 32, 28            | 39, 29            |
| Home after a ready store: words          | 300     | 214, 172          | 169, 169          |

All in milliseconds; the last five on the standard runner (ADR 125). The two builds differ no more than two runs of one build.

### Time

Headless Chromium, a local HTTP/2 server that compresses as production does, 150 ms per round trip, 1.6 Mbit/s, CPU at 4×. Nine loads of each build in turn; the median, in milliseconds from the start of the navigation to the moment the reason (or the question of a first visit) is in the DOM. "Shared": all requests share the bandwidth equally (the throttling of the DevTools protocol). "In order": the server sends the files one after another as they were asked for.

**One variant at a time:**

| Build                               | First visit, shared | First visit, in order | 40,000 answers, shared | 40,000 answers, in order | 40,000 answers, all in the cache |
| ----------------------------------- | ------------------- | --------------------- | ---------------------- | ------------------------ | -------------------------------- |
| Base                                | 1,659               | 1,085                 | 1,791                  | 1,229                    | 454                              |
| 1, row label                        | 1,655               | 1,084                 | 1,790                  | 1,216                    | 472                              |
| 2, logo with the preload            | 1,654               | 1,082                 | 1,787                  | 1,217                    | 445                              |
| 2 without the preload               | 1,647               | 1,078                 | 1,784                  | 1,215                    | 464                              |
| 3, strings                          | 1,663               | 1,081                 | 1,798                  | 1,207                    | 475                              |
| 4, merged chunks                    | 1,617               | 1,080                 | 1,760                  | 1,220                    | 437                              |
| 8, the whole store lazy             | 1,667               | 1,095                 | **1,969**              | **1,470**                | **515**                          |
| 11, first visit, cat and 404 lazy   | 1,679               | 1,085                 | 1,810                  | 1,219                    | 455                              |
| Base, second series                 |                     |                       | 1,787                  | 1,227                    | 428                              |
| 8, second series                    |                     |                       | 1,925                  | 1,414                    | 496                              |
| 9, store lazy, the log read at once |                     |                       | 1,803                  | 1,228                    | 436                              |

- Differences up to about 20 ms are noise: the runs of one build spread that much.
- **The logo needs its preload.** With it the logo stands at the moment of the header (671 ms); without it at 832 ms on a first visit and at 965 ms with a long log.

**Together, in a later series.** "Words" is the panel of the words the learner can read, the last part of the home to appear:

| Build                                  | First visit, shared | First visit, in order | 40,000 answers, shared | 40,000 answers, in order | Words, shared | Words, in order |
| -------------------------------------- | ------------------- | --------------------- | ---------------------- | ------------------------ | ------------- | --------------- |
| Base                                   | 1,665               | 1,091                 | 1,809                  | 1,243                    | 2,162         | 1,615           |
| 1–6 ¹                                  | 1,600               | 1,073                 | 1,742                  | 1,222                    | 2,118         | 1,597           |
| 1–7, with 7 as first written           | 1,169               | 1,105                 | 1,321                  | 1,234                    | 1,999         | **1,748**       |
| 1–7                                    | **1,156**           | 1,078                 | **1,307**              | 1,235                    | **1,662**     | 1,586           |
| 1–7, with 7 as first written, and 24 ¹ | 883                 | 770                   | 1,199                  | 1,078                    | 1,552         | 1,750           |

¹ From a series of its own, whose base was within 11 ms of this one.

- **The idle prefetch delays the home where requests share the bandwidth.** `requestIdleCallback` fires as soon as the first render is done, so 33 requests (76 KB) start 20–40 ms after the first of the model, at the same priority.
- The header stands at 630–680 ms in every build but one: with the links of 24 and a shared bandwidth it comes at about 815 ms.
- With everything in the cache there is no difference: 479 and 480 ms, the words 552 and 542 (15 loads of the base and of 1–7).

**On production** (a245516). Guest visits to <https://nekotype.pages.dev> through a local relay that narrows the line to 1.6 Mbit/s; about 150 ms to the server, CPU at 4×. Nothing was deployed: a script in the page held the prefetch back or added the links. "Home" is the whole home of a first visit, with the path. One figure per series, the median of 5–13 loads, each in a new browser; milliseconds after the HTML was in:

| Kind                                        | HTTP/2, header | HTTP/2, home        | HTTP/3, header  | HTTP/3, home          |
| ------------------------------------------- | -------------- | ------------------- | --------------- | --------------------- |
| As deployed                                 | 498, 493, 495  | 1,223, 1,202, 1,112 | 596, 913 ², 591 | 1,097, 1,362 ², 1,072 |
| The prefetch held until the home stands (7) | 505, 490, 496  | **967, 946, 949**   | 578, 596, 600   | 1,056, 1,090, 1,047   |
| Links for the home's files in the HTML (24) | 646, 588       | **782, 760**        | 583, 589        | **847, 776**          |
| Both                                        | 596, 625       | 747, 787            | 607, 577        | 775, 799              |

² The network disturbed this series before the prefetch could matter: its header is late too.

- **HTTP/2: variant 7 gains 0.16–0.26 s.** A small module of the home often arrives behind the files of the prefetch: in one load 0.6 KB came 0.19 s after the rest of the home. On a line of 0.9 Mbit/s the gain is 0.20–0.35 s. PR 4 leaves fewer small files and may take a part of this gain; without a deployment that cannot be measured.
- **HTTP/3: variant 7 gains 0.03–0.04 s, within the noise.** The server sends the files in the order they were asked for.
- **Variant 24 gains more, at a price.** The home's files compete with the first chunk: over HTTP/2 the header comes 0.1–0.15 s later, and in the local runs the layout shift of a first visit grew from 0.08 to 0.10–0.16. The links need hashed names, so a build step has to write them; every route would load them; and `check-budget.mjs` does not count them (tried: it passes with the same figures).

## 5. What did not work, and why

- **The whole learn store in a lazy chunk (8).** The best number of all, −4.92 KB, but the log can only be read once that chunk is there. Today it is read while the model is still on its way (ADR 103, point 4). With 40,000 answers the home comes 61–68 ms later from the cache and 138–241 ms later on a slow connection. Variant 9 keeps the read in the first chunk and loses nothing measurable, for 2.21 KB less.
- **Aggressive tree shaking (21).** It removes real writes: those of signals (`applyDefaults`, `setAuthError`, `requestPlacement`, `closeWordCard`) and of Preact's own fields (`n.__ = r`). `check-budget.mjs` passes on the broken bundle. Seen in the built file; the app was not run.
- **The row label alone, without the wider chunk group (1).** The bundler then moves code so that the model becomes a static import of `/progress`. `check-budget.mjs` catches it.
- **The logo without the preload (2).** The same bytes, but the header stands without its logo for 165–300 ms.
- **Splitting the session chunk by mechanic (12).** The file loses 2.1 KB and each session loads 1.1 KB more: the shared code needs export lists and two more files. ADR 129 refused a static split; a dynamic one costs the same as long as nearly every session needs it.
- **The reading session apart (13).** 0.18 KB for 1 KB more JS in all.
- **The result of a test apart (6), as first written.** The `import()` stood in `session-loader.ts`, beside that of the runtime. The screen and the runtime share three modules (`session-text.tsx`, `session-figure.tsx`, `use-enter-key.ts`), and the bundler made a third file of them: the session chunk lost 933 B, but 784 B of that were in the new file, which every session loads. Imported by the runtime itself, the screen takes the shared code from it, and no such file appears. The rule for any later split: a chunk that needs the runtime is imported by the runtime.
- **The prefetch right after the home's parts (7), as first written.** Its 33 requests went out before the home had drawn its panels and asked for its list of words. When the files arrive in order, the words came 0.13 s later than on the base. One more idle moment lets the home ask first (PR 6).
- **Minifiers (20).** Oxc is already the smallest in gzip on this code. Terser wins only in brotli 11, which production does not send.
- **Short keys of the dictionary (15).** At most 0.5 KB, with a build step that must also understand ``t(`home.since.${group}`)``.
- **`mangleProps`.** Works only when the output is one chunk.

## 6. Plan

Chosen on 2026-12-21: PR 1, 2, 3, 5 and 6, before P13, each as a pull request of its own; this section is their plan. PR 3 also adds the first check of section 7 (the strings). PR 4 is dropped: 0.19 KB of the budget does not pay for two lists of paths that no test guards. The second check of section 7 and a chunk analyzer in the repository are not added.

Small pull requests, independent of each other unless noted. The gain is that of the variant alone. `pnpm run budget` before and after goes into each.

### PR 1. The row label without the kana tables: initial −2.11 KB

Files: `entities/learn/lib/row-label.ts` and `keys.ts` (new), `rows.ts`, `tracks.ts`, `chart.ts`, `path.ts`, `mnemonic.ts`, `index.ts`, their tests, `vite.config.ts`, `docs/architecture/entities.md` (it says `rows.ts` is in the initial chunk).

```ts
// lib/row-label.ts: the first screen names a row, so this reads no kana table.
const HEADS: Readonly<Record<string, string>> = {
  vowels: '',
  w_n: 'w',
  ext_fa: 'fa',
  ext_va: 'va',
  ext_wi: 'wi',
  ext_ti: 'thi',
  ext_che: 'she',
};
export function headOfRow(id: RowId): string {
  const row = id.slice(id.indexOf(':') + 1);
  return HEADS[row] ?? row;
}
```

- `rowLabel` moves there unchanged; `chartRows` takes its `head` from `headOfRow`.
- `keyOf` and `trackOfKey` move from `tracks.ts`, which computes the keys from the tables, to `keys.ts`.
- The group `kana-table` of `vite.config.ts` must also take `engine/src/data/tracks.ts` and `entities/learn/lib/rows.ts`, or the model becomes a static import of `/progress`.
- Check: a new test compares `headOfRow` with the table for every row of both tracks; `check-budget.mjs`.
- May break: a new row whose head is not its id. The test names it.

### PR 2. The logo as a file: initial −1.58 KB, first load −0.13 KB, one more request

```tsx
// app/App.tsx
import lockupUrl from '@/assets/logo/lockup.svg?no-inline';
```

```html
<!-- index.html, after the font -->
<link rel="preload" as="image" type="image/svg+xml" href="/src/assets/logo/lockup.svg?no-inline" />
```

- Check: `dist/assets` holds one `lockup-*.svg` and both places name it; the network panel shows one request for it.
- May break: an SVG of other bytes in the two places would be downloaded twice. `check-budget.mjs` could check this preload as it checks the one of the font.

### PR 3. The session's strings in the part `session`: initial −0.50 KB

- 35 keys leave `shared/i18n/en.ts` and `ru.ts` for `parts/session/`: `learn.session.*` (but not `learn.session.input`, which the page draws), `learn.option.*`, `learn.summary.*`, `stage.*`, `key.esc`.
- They are renamed to `session.*`, `session.option.*`, `session.summary.*`, `session.stage.*`, `session.key.esc`: a part may not share the prefix `learn.` with dynamic keys of the core (`dictionary-parts.test.ts`).
- `summary-loader.ts` also waits for the part `session`; the owners of the part in the test gain `pages/learn/ui/summary-(screen|panel)`.
- ADR 121 and `docs/architecture/learn-session.md` say that these strings stay in the core. No reason is recorded.
- Check: `dictionary-parts.test.ts`, the tests of the summary. May break: a screen that does not load the part shows a raw key.

### PR 4. Two chunks for the home's small shared modules: initial −0.19 KB, home total −1.27 KB, 17 → 8 files

Two groups of `codeSplitting` in `vite.config.ts`. The file is linted as plain JavaScript and type-checked, so a helper function would need a type that the lint refuses: the lists are constants. With PR 1 the first group replaces `kana-table`.

```ts
const HOME_SHARED = new RegExp(
  `/(${[
    'engine/src/data/(tables|tracks)',
    'entities/learn/lib/(rows|canonical|romaji|tracks)',
    'entities/learn/model/word-list-request',
    'pages/learn/lib/format-count',
    'shared/ui/(icons|kana-cell|kana-cell-button|opener|word-tiles)',
  ].join('|')})\\.tsx?$`,
);
const PROMPT_SHARED = new RegExp(
  `/(${[
    'entities/prompt/(index|model/(content|strokes|word-index)|ui/load-report-dialog)',
    'shared/ui/(strokes|stylesheet)',
    'pages/learn/ui/(kana-buttons|word-buttons|use-word-index|home/panels/forecast-copy)',
  ].join('|')})\\.tsx?$|/report-dialog\\.css`,
);
// groups, before `session-plan` and `model`:
{ name: 'home-shared', test: HOME_SHARED },
{ name: 'prompt', test: PROMPT_SHARED, includeDependenciesRecursively: false },
```

- `report-dialog.css` is there because Vite makes a module of its address (`?url`), and alone it is a file of 58 B that the home asks for.
- Check: `check-budget.mjs`; the requests of a first visit (`node closure.mjs`, or the network panel): 8 JS files until the home is complete.
- May break: a path in the lists that is renamed later is silently left out and becomes a small file again. Nothing fails; the number of files grows.
- A first visit that starts on another route, without the prefetch: `/progress` loads 11 files instead of 17 and 0.2 KB more, `/profile` 6 files as before and 1.0 KB more. With PR 1–5 together both are lighter than today, by 2.1 and 1.2 KB.

### PR 5. The result of a test and the origins out of the session chunk: −0.38 and −0.39 KB, a session start −2.78 KB

The result, imported by the runtime, so that the code the two share stays there:

```ts
// ui/session-runtime.tsx: exports this in place of TestResultScreen
import type * as TestResult from './session-test-result';
export function loadTestResult(): Promise<typeof TestResult> {
  return import('./session-test-result');
}

// session-loader.ts
export type TestRuntime = SessionRuntime & { readonly TestResultScreen: typeof TestResultScreen };
export async function loadTestRuntime(): Promise<TestRuntime | null> {
  // … the runtime and the part `progress`, as now
  if (runtime === null || !table) return null;
  const result = await runtime.loadTestResult().catch(() => null);
  return result === null ? null : { ...runtime, TestResultScreen: result.TestResultScreen };
}
// prefetchSessionRuntime(), at its end, so that a test works offline:
await runtime?.loadTestResult().catch(() => undefined);
```

`learn-page.tsx` keeps `SessionRuntime | TestRuntime` in its state and draws the result when `'TestResultScreen' in runtime`.

The origins: `lib/origins.ts` re-exports `originOf` of the engine and is imported dynamically by `loadOrigins(track)` beside the glyphs, for katakana only; `TaskContext` gets `originOf`, which `model/typed.ts` calls instead of the engine's. If either fails, the pair of a transfer shows alone, as it does today without the glyphs.

- Most of the gain at the start of a session is the chart of the kana table, which only the result draws.
- Check: the e2e of the placement test; the loader's tests (the result fails, a later call asks again, a plain session does not ask for it). Checked here with a script: after the idle prefetch, without a network, a test is taken, its result shows the table and "continue the test" opens the next one, on the base and on the combination alike.
- May break: a test started before the idle prefetch is over waits one round trip more, because the result is asked for after the runtime.
- `docs/architecture/learn-session.md` says that `TestResultScreen` is in the session runtime chunk.

### PR 6. The idle prefetch after the home: a first visit about 0.2 s sooner over HTTP/2

```ts
// app/prefetch.ts, schedulePrefetch()
runWhenIdle(async () => {
  // Not beside them: on a slow connection the rest takes their bandwidth.
  await Promise.allSettled([prefetchHomePanels(), import('@nekotype/model')]);
  // Idle once more: the panels are drawn first and ask for the words they name.
  runWhenIdle(() => prefetch({ … }), scheduler);
}, scheduler);
```

- `scheduler` is the object that is the second argument today, taken out into a constant; the `task` of `runWhenIdle` becomes `() => unknown`.
- Not about size (+35 B), so it is a decision of its own. `docs/spec/frontend.md` ("Loading") describes the prefetch.
- Over HTTP/3 it gains nothing measurable.
- In some loads the second idle moment still comes before the home asks for its words; they are then as late as with one (1,751 ms in the slowest of nine loads, 1,586 in the median).
- Safari has no `requestIdleCallback`: the timer of 1.5 s runs twice, so the prefetch starts 3 s after the first render.
- May break: a request of the home's parts that hangs holds the prefetch, and with it the offline use, back.

### The reserve: variants 11, 9 and 16

Not planned. Section 4 says when each one returns; this is how it was built at a245516, so that it can be repeated. Only the sizes and, for 9, the load times were measured: the tests were not adapted.

**11, the first visit, the cat and the 404 screen (−1.50 KB).**

- `home-panels.tsx` also exports `FirstVisit` and `Cat`, and `HomePanels` in `home-loader.ts` gets both types. `home-screen.tsx` draws `panels.FirstVisit` once the panels are in, and until then `HomeAction`; it passes the sleeping cat to `HomeAction` as a prop, in a box of `h-24` so that nothing jumps.
- The strings `learn.first.*` move from the core to the part `home`, in both languages.
- `NotFound` moves from `route-view.tsx` to `app/not-found.tsx`, loaded by an `import()` in an effect. The prototype showed nothing while it loaded and did not handle a failed load: a real change must, and `app/prefetch.ts` must fetch the chunk.
- Variant 10 is the first two points alone.

**9, the learn store in a lazy chunk, the log still read at once (−2.71 KB).**

- `entities/learn/model/stored.ts` (first chunk): `readStored(db, newId)`, taken out of `createLearnStore`, reads the log, its meta and the key intervals.
- `learn-state.ts` (first chunk): the facade. `initLearn` starts three things at once: the import of the model, `readStored` and `import('./learn-core')`; then it passes the promise of the log to the store's `init(first)`. `learnView`, `learnVersion`, `learnStatus`, `learnReady` and `insights` are `computed` over a signal that holds the loaded module, with `null`, `0`, `'loading'`, `false` and `null` until then. A failed import gives `'error'`, and `retryLearn` loads again.
- `learn-core.ts` (lazy): re-exports the store and the insights. The store imports the insights statically, because the home needs both.
- `vite.config.ts`: a chunk group `learn-store` with `includeDependenciesRecursively: false` for `learn-core`, `learn-store`, `insights`, `insights-state`, `forecasts` and `lib/answer-time`.
- `entities/learn/index.ts` exports the signals and the calls of the home from `learn-state`, the rest from `learn-store` as before.

**16, the classic JSX transform (−0.28 KB).** A plugin with `enforce: 'pre'` sets `oxc.jsx` to `{ runtime: 'classic', pragma: '_h', pragmaFrag: '_F' }` and puts `import { h as _h, Fragment as _F } from 'preact';` before the code of every `.tsx` file.

## 7. Rules for P13 and P15

**Must not enter the first chunk:**

- The list of the learned words and its strings: the chunk of `/progress` and the part `progress`.
- A meaning or a sentence on a card: the chunk of the word card. Its host is there already; a new host in `App.tsx` with its loader cost 437 B in #311.
- The strings of a task: the part `session`. The core takes only what the home shows before its panels are in.
- New blocks of the home: `ui/home/panels/`.
- The kana tables and any value of `@nekotype/model`. In a file of the first chunk only `import type` from them.

**The code of P15's sentences** (the spaces, the particles, the credit, their screens) belongs in a chunk that `openSession` loads beside the sentences, only when the learner can read one. It must be in hand before the first task: nothing loads on the hot path. If it fails to load, the session goes on without sentences, as it does for words (P9 plan, D20).

**A new lazy chunk** must be fetched by `app/prefetch.ts`, or the app breaks offline. It costs up to 0.1 KB of the first chunk (its place in the preload list) and up to 1 KB of all JS (its export lists and what it no longer shares in the compression), so below about 1 KB of code it does not pay. One that needs the session runtime is imported by the runtime, not beside it (section 5).

**How to notice:** `pnpm run budget` before and after, both figures in the pull request.

**Checks that could be automatic:**

1. **Strings, no build needed.** Add the reverse rule to `dictionary-parts.test.ts`: a key of the core that only the files of one part use fails the test. `lib/home-copy.ts` is the exception: it owns keys of `home` but is in the first chunk. Tried as a script: 29 of the 126 core keys break the rule today, none of the 91 after PR 3.
2. **Modules, on the build.** A small plugin writes the modules of each chunk beside the manifest, and `check-budget.mjs` compares those of the first chunk (80 today) with a committed list. A new module then fails by name, and the pull request has to say why the first screen needs it. An idea only: not built, and it does not see a module that grows.
3. `check-budget.mjs` already refuses the model, the session plan, the dialogs, the mnemonics and the content in the first load. It caught one of the experiments (section 5).

## 8. What is not known

- **What P13 and P15 need.** The estimates rest on past phases, not on a specification.
- **How many visitors PR 6 helps.** Production offers HTTP/3 by `alt-svc`; whether a first visit starts with HTTP/2 depends on the browser and its DNS. Not examined.
- **Real devices.** All times come from headless Chromium on one computer with a throttled CPU and line: no phone, no Safari, no Firefox.
- **Newer and older dependencies.** Only their size was measured (section 4).
- **Seen in passing, not examined:** the fonts are 61.13 KB of the 102.87 KB first load; the layout shift is 0.08 on a first visit and 0.27 with a long log, on the base and on the combination alike. P14 asks for a Lighthouse Performance of 95.

**Taking the chunks apart again.** The scripts are not in the repository; adding them is the maintainer's decision. `node analyze.mjs <checkout> <out.json>` builds `apps/web` with hidden source maps and gives each module its minified bytes and its marginal gzip and brotli; `node show.mjs <out.json> index` prints one chunk; `node measure.mjs <checkout> <label>` builds and prints every figure of the table "All figures" against the base.
