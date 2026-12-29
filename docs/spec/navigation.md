# Screens and navigation

The routes of the app, what the profile shows, the navigation, "Back" and the sign-in notice. How a screen is built and loaded is in [Frontend](frontend.md).

## Screens

| Route       | Basic content                                                                                                                                                                                                                                                                                                                                                   |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`         | Learning home (the reason for Continue, the forecast, the path, since the last session, the words, the streak), learning sessions, session summary, word sessions ([Learning: words](learning-words.md)) ([Learning](learning-home.md)); the placement test ([Placement test](learning-placement.md)) and the reading session ([Learning](learning-session.md)) |
| `/progress` | The kana table of the shown track, then its words in kana, the statistics and the words by row; a kana opens its details in a dialog, a word its card; see [Progress](progress.md). `/stats`, its address until P8, is redirected here                                                                                                                          |
| `/profile`  | The person, learning settings, the account: [The profile](#the-profile). `/settings`, its address until the profile, is redirected here                                                                                                                                                                                                                         |
| `/about`    | Sources and licences of what is shipped, Nekotype's terms; see [Content pipeline](content.md); kana audio credit in P10, stored data in P14, the authors of the sentences in pages of 25 ([ADR 066](../adr/066-about-page-design.md))                                                                                                                           |

A redirect is a 301 at the edge, and the router makes the same replacement.

### The profile

The person comes first (design decisions 189–191).

1. **The "you" block.**
   - A signed-in user: a lazy chunk with the cat mark, the profile (display name, else email, else "Account"; no avatar image), one line with the provider and the sync status (synced, pending, offline, session expired with "Sign in again", blocked), and sign-out.
   - A guest: the cat mark, "guest", where the progress lives, one line on what signing in gives and the Google and GitHub sign-in buttons; that line and the buttons are hidden on previews.
2. **Learning:** learning strictness; the sound and its voice, planned (P10): [Learning: sound](learning-sound.md#the-voice-and-the-switch).
3. **The last section.** A signed-in user: account deletion with a confirmation dialog. A guest: "Reset progress", in a Data section, for guests only (A33).

Sign-out is disabled without a connection, unless the session has expired. Deletion is disabled without a connection and with an expired session, its reason in a reserved line ([Storage and sync](storage-sync.md)).

## Navigation

- The bar holds the logo, the links to `/`, `/progress` and `/profile` (`learn · progress · profile`), the `en`/`ru` switch and a sign-in link to `/profile`. The open link is `fur` with an underline.
- The sign-in link is hidden on previews and after sign-in; while the session is expired it is back on every screen as "Sign in again" ([ADR 079](../adr/079-account-and-report-states.md)).
- `/about` is linked from the page footer.
- During a learning session the navigation and the footer are not rendered; the session line holds "Leave session" instead ([Learning](learning-session.md)).

## The history and "Back"

"Back" closes what is on top and never leaves the site from there (#331):

- an open dialog closes as with `Esc`; one whose request runs stays;
- a session, a word session, a placement test or a reading session is left as its leave button leaves it: the answers stay, a word session gives way to the home, a test with a recorded row shows its result, a reading with a word read or a translation shown its end;
- an end screen (the summary, the end of a word session, the test result, the end of reading) gives way to the home. The link `learn` and the logo do the same, since its path is `/` already.

The router numbers every entry it writes and marks those a layer holds (`{ at, layer }` in `history.state`):

- at most one entry stands over the route's, however many layers are open; a layer that closes leaves it spent, and the next layer takes it over;
- "Back" over an open layer, by one entry or a jump of several, returns to the layer's entry by the jump's length and closes the top layer;
- "Back" from a spent entry goes one entry further, so one press goes where the learner expects; a link from a layer's entry replaces it;
- a layer's entry keeps the scroll as it is (`scrollRestoration` `manual`), and so does the route entry a layer was opened over: "Back" lands on it before it returns, and the browser restores the scroll before the router can stop it. Any other route entry has its own restored.

Accepted: in a tab where nothing was open before the app, the first "Back" after a layer was left changes nothing on screen; "Back" while a session loads leaves the page; a dialog that opens with no action of the learner (another account after a sign-in) may not hold "Back" in Chromium, whose back button skips an entry under one pushed without a user gesture.

## Sign-in notice on `/`

After an OAuth failure ([Storage and sync](storage-sync.md), "Guest, sign-in and sign-out") the reserved notice line of `/` shows "Sign-in was cancelled" (`auth_error=denied`) or, as an error, "Sign-in failed. Try again in your profile." (`auth_error=failed`), until the next navigation ([ADR 079](../adr/079-account-and-report-states.md)).

The line shows one notice at a time, in this order: the progress load error, a session that failed to load, the progress still loading, storage unavailable, the words that did not load, the sign-in notice.

The dialog for signing in to another account with unsent data also opens on `/`; the screen behind it stays in its loading state until the user chooses.
