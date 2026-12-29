# Design workflow

How the design changes: what is written by hand, where a variant is drawn, how the maintainer reviews it and how the design system is kept equal to the app. Decided by [ADR 142](../adr/142-the-design-system-is-built-from-the-app.md).

## What holds the design

| What                                                           | Where                                                             | Changed by                                          |
| -------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------- |
| How screens and components look                                | the app                                                           | the pull request that changes the code              |
| What a screen does and says                                    | the [specification](../spec/README.md)                            | the same pull request                               |
| The rules a picture does not show, and when to use a component | the texts in [`source/`](source/README.md)                        | the pull request that changes the rule              |
| The values                                                     | `source/tokens.json` and `shared/styles/tokens.css`               | one pull request for both: a test compares them     |
| The design system on claude.ai                                 | [the artifact](https://claude.ai/artifact/22bxWBXuofNxqfnPzuvej1) | [the build](#the-build-from-the-app), never by hand |
| The variants of a design session                               | a workbench                                                       | the session; deleted after it                       |

Nothing is drawn twice. The app is the picture, and the design system is made from it, so there is nothing to transfer, to export or to compare by hand.

**A decision has no log.** A rule changes in its place, with its reason beside it when the rule alone would surprise. The variants that were not taken stay in the description of the pull request. The [closed log](../archive/design-decisions.md) explains the numbers ("design decision 205") that the code and the documents cite; no new number is given.

## A small change

A change is small when it adds no screen and leaves no choice between variants: a spacing, a label, a state that follows from one already there.

1. It is made in the code at once, with the text or the spec item it changes.
2. The maintainer looks at it on the preview of the pull request, whose description says where.

If making it shows a real choice, it becomes a question of a design session.

## A design session

For a new screen, a new kind of task, or a question with more than one good answer. It answers a brief: the design section of a phase plan, or a question that a pull request raised.

1. **Rounds.** The agent splits the brief into rounds, each one screen or a few questions, and lists them on the first screen of the workbench with their status: waiting, drawn, approved.
2. **Before a round** the agent asks up to four questions where the brief leaves a real choice, or the maintainer says "draw what you recommend".
3. **Drawing.** Each question is a card: how it looks now, then the variants A, B and sometimes C, the recommended one marked. Each variant says in two or three lines why it works and what it costs. For something new there is no "now".
4. **Review.** The maintainer writes remarks in the chat, in Russian. The agent revises the card, which always shows the latest version with a line on what changed.
5. **Approval.** The agent marks the round approved, with the variants chosen, and starts the next one.
6. **Breaks.** A session may stop after any round and go on in another conversation: the first screen of the workbench is its state.
7. **Into the code.** The pull requests that build the screens follow the approved cards. What a card leaves open is asked, not filled by taste. The rules that came out of the session go into the spec and the texts in the same pull requests.
8. **Deletion.** When the screens are merged the agent deletes the workbench, and the maintainer confirms it. Nothing of it goes into the repository.

## The workbench page

An ordinary HTML artifact, private, titled `Nekotype · <session>`. It is not of the Design System type, which shows one card per component and has no place for variants side by side.

- `pnpm run design:workbench <session> "ScreenLesson: recall"` puts states of the last [build](#the-build-from-the-app) on the page `.workbench/<session>/index.html`, as they are now. Without a state it lists those there are.
- A variant is drawn in one of two ways:
  - **in the code of a branch,** built and added with `--as a`: for a change of what exists, because it is then real at every width and in both languages;
  - **in a copy of a frame,** edited by hand: for something the app does not have yet.
- What a variant already has is kept when the command runs again, because it may be edited by hand; the command names the files that differ from the build, and `--replace` takes them from it. "Now" is always taken anew.
- Each card has an address, the link of the page with `#screenlesson-recall` after it. A phase plan links an approved card by it.
- Every state is seen on a computer (1120px) and a phone (360px), in English and in Russian, one variant after another in the same place.
- The first screen has the link to the brief, the rounds with their status and the remarks still open.
- It has no forms and stores nothing: remarks are written in the chat.

## The build from the app

`pnpm run design:build` makes the design system from the running app in about a minute. It plays the scenarios of `apps/web/design/screens.spec.ts`, keeps each screen and component as a card, adds the texts, the tokens and the assets of `source/`, and fails when a card differs from the app. The result is `apps/web/dist-design/project`, file for file what the artifact holds.

- **A new screen or state** is added to `screens.spec.ts` in the pull request that builds it.
- **A new component** gets a guide in `source/components/<Name>/README.md` in the same way, when there is something to say that its card does not show.
- **When it is run:** before a design session, for its "now", and when a phase closes. It is not a gate in CI.

**Publishing.** After the last pull request of a phase is merged, the agent builds from `main` and asks the maintainer, because the artifact is public. Then it publishes the whole folder in one call, in place of everything the artifact holds. The images of the logo and the cat are uploads of the artifact: `source/design-system.json` names them by id, and a new drawing is uploaded first.

## The texts

`docs/design/source/` is written by hand and is what `design:build` puts beside the cards. `docs:check` keeps it short, so that it does not become a second description of the app:

- the book, `source/README.md`, at most 15 KB; a guide at most 3 KB; every text of `docs/design/` together at most 60 KB;
- a guide says when to use the component and what not to do with it. It does not list its properties, sizes or strings: the code and the card have them. So it holds no Russian;
- no number of a design decision;
- no link: the texts are read on claude.ai too, where a path of the repository leads nowhere.
