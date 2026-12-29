# Notice

One line that says what state something is in: loading, a failure, a layout or an input method that is in the way, the status of the sync, the romaji shown on request.

**Use it** in the place the message is about. For a question use a `Dialog`, for an empty screen an `EmptyState`.

- **Its place is reserved** where a message may come while one works, so that nothing moves.
- **One message at a time** in a place. When two apply, the one that blocks more wins; the order for the home is in the specification.
- It has at most one action, at the end of the line, and only one that helps: `retry`, `sign in again`.
- `miss` is for a failure or a blocked action. What the learner can go on without (offline, a cancelled sign-in, no answers in this period) stays `fur-dim`.
- Loading is a still text with an ellipsis. Only what needs the data waits: the buttons of a summary work while its lists load.
- The romaji shown on request is `eye`: it belongs with the buffer.
- It goes when its cause goes, or with the next page. It has no way to close it.

**Do not**

- let it float over the page or disappear on a timer;
- add an icon or a fill;
- say only that something failed: say what to do.
