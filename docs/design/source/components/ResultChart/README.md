# ResultChart

The answer time over days or weeks on `/progress`: a bar for the middle half of the answers, a tick for the median.

**Use it** for a time that changes from day to day. For how much was done use `ActivityMap`, for one figure `Stat`.

- It shows a spread, not a single line: one slow answer is not a bad day.
- The axis covers the bars and ends on a labelled line; it does not start at zero, so that a change can be seen. A legend says that lower is better.
- Every number behind a bar is in its tooltip, which is also what a screen reader hears.
- It is drawn at the real width, so its text keeps its size on a phone and only the labels thin out.
- With a long period the days are joined into weeks: a bar never gets too thin to point at.

**Do not**

- draw a target line, or colour a good day: the learner's own pace is the measure;
- draw a period without answers as an empty chart: say so and offer the whole time;
- animate it, or put it on the home.
