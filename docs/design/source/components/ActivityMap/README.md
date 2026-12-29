# ActivityMap

The activity by day on `/progress`: a calendar with a column per week, so that a streak is seen as a picture beside its number.

**Use it** for one value per day over months, where the pattern matters more than the figure. For a figure use `Stat`, for a time that changes `ResultChart`.

- It fills the width it is given: as many weeks as fit, then the cells grow. The weeks before the first answer are empty cells, so a new learner and an old one see the same frame.
- Three things are told apart without colour: a day without an answer is an outline, a day of the current streak carries a dot in the ink of the cell, today has an `eye` border. The dot is not `eye`, because `eye` is only today.
- The dots and the large number of the streak show the same days.
- The first column names its month, so that the oldest weeks are never unnamed.

**Do not**

- put it on the home, or animate it;
- make a cell an action: it is smaller than `touch-min` and only shows its tooltip;
- judge a day by its colour: the scale is the amount of tasks, not a mark.
