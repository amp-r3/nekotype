# Budget figures at the end of each phase

What each budget of [Budgets and quality](../spec/quality.md#budgets) measured when a phase closed. The limits are there; `pnpm run budget` prints the sizes of the current build.

- "Baseline" is the v1 code at commit 0f4927d. P0, P1 and P10 have no column: the few figures recorded for the first two are in [p0.md](p0.md) and [p1.md](p1.md), and P10 is not built yet.
- How a column was measured, and what makes it differ from its neighbours, is in the file of its phase, such as [p9.md](p9.md). Two changes of method cross the table: the latency rows measure recall only from [P6](p6.md), and the cost rows (fold, forecast, home) are scaled to the standard runner from [P9](p9.md).
- A dash: the budget or the thing it measures did not exist.

| Item                                                                          | Baseline     | P2        | P3        | P4       | P5        | P6       | P7       | P8       | P9        | P11       | P12       | P16       | P13       |
| ----------------------------------------------------------------------------- | ------------ | --------- | --------- | -------- | --------- | -------- | -------- | -------- | --------- | --------- | --------- | --------- | --------- |
| HTML                                                                          | 0.27 KB      | 0.45 KB   | 0.50 KB   | 0.42 KB  | 0.42 KB   | 0.42 KB  | 0.42 KB  | 0.42 KB  | 0.41 KB   | 0.42 KB   | 0.42 KB   | 0.41 KB   | 0.48 KB   |
| Initial JS (gzip)                                                             | 24.0 KB      | 32.67 KB  | 32.33 KB  | 29.51 KB | 32.64 KB  | 31.06 KB | 30.38 KB | 30.86 KB | 31.49 KB  | 32.52 KB  | 33.27 KB  | 34.04 KB  | 31.06 KB  |
| Initial CSS (gzip)                                                            | 5.0 KB       | 6.13 KB   | 7.88 KB   | 8.48 KB  | 8.83 KB   | 7.64 KB  | 7.69 KB  | 7.76 KB  | 7.00 KB   | 7.08 KB   | 7.28 KB   | 7.28 KB   | 7.41 KB   |
| Noto Sans JP (kana only)                                                      | 16.4 KB      | 20.77 KB  | 20.77 KB  | 20.38 KB | 20.38 KB  | 20.38 KB | 20.38 KB | 20.38 KB | 20.75 KB  | 20.75 KB  | 20.75 KB  | 20.75 KB  | 20.75 KB  |
| JetBrains Mono                                                                | 14.9 KB      | 10.69 KB  | 10.79 KB  | 10.79 KB | 10.79 KB  | 10.79 KB | 10.79 KB | 10.79 KB | 10.79 KB  | 10.79 KB  | 10.79 KB  | 10.79 KB  | 10.79 KB  |
| Golos Text                                                                    | —            | 9.55 KB   | 9.56 KB   | 9.56 KB  | 9.56 KB   | 9.56 KB  | 9.56 KB  | 9.56 KB  | 9.56 KB   | 9.56 KB   | 9.56 KB   | 9.56 KB   | 9.56 KB   |
| Total first load                                                              | 60.6 KB      | 101.74 KB | 103.31 KB | 99.17 KB | 102.65 KB | 99.88 KB | 99.26 KB | 99.79 KB | 100.03 KB | 101.15 KB | 102.08 KB | 102.85 KB | 101.46 KB |
| Lazy route chunk (gzip)                                                       | —            | 1.98 KB   | 10.53 KB  | 11.81 KB | 12.46 KB  | 10.09 KB | 9.90 KB  | 10.41 KB | 19.62 KB  | 21.64 KB  | 19.82 KB  | 21.61 KB  | 23.76 KB  |
| Content chunk (gzip; never in the first load)                                 | —            | 2.05 KB   | 2.05 KB   | 24.15 KB | 24.15 KB  | none     | none     | none     | 22.85 KB  | 22.79 KB  | 26.42 KB  | 26.42 KB  | 26.42 KB  |
| Keystroke work (handler + style + layout) of recall, p95 at 4× CPU throttling | not measured | 1.7 ms    | 3.4 ms    | 1.7 ms   | 3.6 ms    | 3.6 ms   | 2.7 ms   | 2.4 ms   | 2.7 ms    | 2.0 ms    | 2.4 ms    | 2.8 ms    | 2.9 ms    |
| Keystroke → next frame of recall, p95 at 4× CPU throttling                    | not measured | 21.9 ms   | 22.1 ms   | 19.6 ms  | 21.3 ms   | 17.2 ms  | 16.8 ms  | 18.0 ms  | 18.6 ms   | 14.8 ms   | 16.4 ms   | 16.3 ms   | 17.3 ms   |
| Keystroke work of recall, worst keystroke, 4× CPU throttling                  | not measured | 12.9 ms   | 15.4 ms   | 12.5 ms  | 16.9 ms   | 5.2 ms   | 3.5 ms   | 3.0 ms   | 4.9 ms    | 6.2 ms    | 4.2 ms    | 5.5 ms    | 4.6 ms    |
| Keystroke → next frame of recall, worst keystroke, 4×                         | not measured | 25.5 ms   | 24.7 ms   | 27.0 ms  | 31.4 ms   | 19.7 ms  | 19.7 ms  | 18.7 ms  | 28.6 ms   | 20.3 ms   | 23.6 ms   | 23.0 ms   | 28.3 ms   |
| Component renders per keystroke                                               | 5            | 0; 1      | 0; 1      | 0; 1     | 0; 1      | 0; 1     | 0; 1     | 0; 1     | 0; 1      | 0; 1      | 0; 1      | 0; 1      | 0; 1      |
| Fold of 40,000 answers (both tracks, statistics on) at 4× CPU throttling      | —            | —         | —         | —        | —         | —        | 64.9 ms  | 61.6 ms  | 43.9 ms   | 43.5 ms   | 40.1 ms   | 47.1 ms   | 51.4 ms   |
| Forecast of the next row at the same slowdown                                 | —            | —         | —         | —        | —         | —        | 131.8 ms | 49.7 ms  | 22.8 ms   | 32.7 ms   | 30.2 ms   | 36.6 ms   | 31.3 ms   |
| Home: forecast, "since the last session" and words after store is ready, 4×   | —            | —         | —         | —        | —         | —        | —        | 136 ms   | 105 ms    | 129 ms    | 164 ms    | 157 ms    | 222 ms    |
