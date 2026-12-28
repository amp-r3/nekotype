# Design workflow

How the design changes: who draws what where, how the maintainer reviews it, and how it reaches the repository. Decided by [ADR 106](../adr/106-design-sessions-in-a-workbench-artifact.md), amended by [ADR 136](../adr/136-advisor-review-for-risky-changes-and-small-design-changes-in-the-design-system.md).

## Two artifacts

| Artifact      | What it holds                                                                                                                       | Lifetime                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Design system | The approved design and nothing else: tokens, components, guidelines, previews of every screen, assets, the log of decisions        | Permanent; linked from [README.md](README.md)                               |
| Workbench     | One design session: for each open question, how it looks now and the proposed variants; the session's working copies of the changes | Created when a session starts, deleted after the session's export is merged |

Both live on claude.ai in the maintainer's account. Only the design system reaches the repository, through its export in [`source/`](source/README.md).

### Rules for the design system

- It shows what is approved. No variants, no explorations, no "proposal" or "open question" notes.
- Guidelines and captions describe what is. The history of a change lives in `decisions.md` only.
- It matches the code, or the code of the phase whose export it is. A state of a later phase is drawn only when a brief asks for it: switched off and named with its phase.
- It changes in two ways only: by the transfer at the end of a session, or by a [small change](#a-small-change) made in it directly. Either way the maintainer approves it, and the next code pull request exports it.

## A design session

A session answers a brief: the design section of a phase plan, or a question a code pull request raised. A large brief, such as a phase's screens, is split into rounds so it never has to be reviewed in one sitting.

1. **Rounds.** The agent splits the brief into rounds, each one screen or a small group of questions, and lists them on the workbench's first screen with their status: waiting, drawn, approved.
2. **Before a round.** The agent asks up to four questions where the brief leaves a real choice, or the maintainer says "draw what you recommend". Then the agent draws its understanding.
3. **Drawing.** Each question is a card: how it looks now, then variants A, B, and sometimes C. The recommended variant is marked. Each variant says in two or three lines why it works and what it costs.
4. **Review.** The maintainer writes remarks in the chat, in Russian. The workbench is a static page with no forms or buttons. The agent revises the card, which shows the latest version with a line on what changed since the last review.
5. **Approval.** When the maintainer approves the round, the agent marks it approved with the chosen variants and starts the next round.
6. **Breaks.** A session may stop after any round and continue in another conversation. The status on the workbench's first screen is the state: a new agent reads it, the brief and this file, then goes on.
7. **Transfer.** When every round is approved, the agent moves the approved variants into the design system in one change. It numbers the decisions from where the plan says. Each decision names, in one line, the variants that were considered. The agent checks every changed preview in a browser and lists for the maintainer what to look at in the design system.
8. **Export.** After the maintainer's last approval, the next code pull request copies the exported files into [`source/`](source/README.md) with `rsync -a --delete <export>/ docs/design/source/` (`.claude/settings.json` denies an agent the edit tools and `cp` there, so that nobody edits the export by hand). `--delete` drops what the design system no longer has, so `<export>` must hold everything `source/` keeps and nothing else (no previews, screens or font files): run it with `-ani` first, which only lists the changes, and go on when every added and deleted path is one the session made. The same pull request carries the spec changes that cite the decisions, and an ADR only when one of them meets the threshold ([Decision logs](../README.md#decision-logs)).
9. **Deletion.** After the export is merged, the agent deletes the workbench, and the maintainer confirms the deletion. Nothing of it goes into the repository.

## A small change

A change is small when it adds no screen and leaves no choice between variants: a spacing, a label, a state that follows from an approved one, a guideline's text, a catch-up with a decision already made. It needs no workbench.

1. The agent makes it in the design system ([Changing the design system](#changing-the-design-system)) and lists what to look at.
2. The maintainer approves it there. The code is changed only after that, never first.
3. Approved changes pile up in the design system; the next code pull request copies the export into [`source/`](source/README.md) with its code. No pull request exports them alone.

If drawing it shows a real choice, it becomes a round of a design session.

## The workbench page

The workbench is an ordinary HTML artifact, private, titled `Nekotype · <session>` (`Nekotype · P8 design`). It is not of the Design System type: that type shows one card per component and has no place for variants side by side.

- **First screen.** The brief's link, the rounds with their status, and the remarks still open.
- **A card.** The question and its constraints, then the frames: "now" and each variant. The maintainer can flip between them in one place and see them side by side.
- **A frame** is a page of its own, shown in an inline frame at a desktop width (1120 px) or a phone width (360 px). It has the switches of a design-system preview: the states of the screen and the language (`en`, `ru`).
- **Sources.** "Now" frames load the design system's files: `tokens.json` turned into CSS variables, `bundle.css`, `bundle.js`, the fonts and the screens' script, copied server-side with `files: { path: { artifact, path } }`. Variant frames load the session's working copies of the files the session changes. React 18 comes from jsDelivr with an exact version, as in the design system.
- **No runtime capabilities.** Remarks are written in the chat, so the page stores nothing.

## The build from the app

`pnpm run design:build` makes the design system of the running app: the screens and samples of `apps/web/design/screens.spec.ts`, with the texts, tokens and assets of [`source/`](source/README.md). The result is `apps/web/dist-design/project`, and the command fails when a card differs from the app. `pnpm run design:workbench <session> "ScreenLesson: recall"` puts states of that build on a workbench page, `.workbench/<session>/index.html`; with `--as a` they are variant A, for a variant made in the code of a branch.

## Changing the design system

The design system is an artifact of the Design System type. Its files are under `project/`, and `project/design-system.json` is its index.

1. Before the first publish in a conversation, `read` the artifact's URL with no `path`.
2. Read each file you change with `path`, and edit copies in the scratchpad, under one folder that mirrors `project/`.
3. Publish the changed files in one call, with `root` set to that folder.
4. Read `project/design-system.json` again. Set its `lastChange` (`by` the maintainer's name, `via` "Claude Code", `at` now, `note` one line). Publish it last, in a call of its own.
5. Check each changed preview in a browser before the maintainer looks: `node scripts/design-stand.mjs <folder> [Preview …]`, where the folder is a full copy of `project/`, fonts included. It opens every state, phase and language of a preview, and fails on a page error or on a task higher than the 280 px above a phone keyboard; `--shots <folder>` saves the screenshots, `--serve` only serves the pages.

Details that are easy to miss:

- Every `Screen*/preview.html` loads one script and one stylesheet, `screens/screens.js` and `screens/screens.css`, and names its screen in `data-screen`. A change to the screens' code or data is made once, there.
- Images (the logo, the cat) are uploads, not files. A new one is uploaded with `asset: true`, and the index's `assetGroups` points at its id.
- `index.d.ts` is published with `contentType: "text/plain"`.
- A token removed from `tokens.json` is removed from `apps/web/src/shared/styles/tokens.css` too, because `tokens.test.ts` compares them.
- The cat in `bundle.js` and in `apps/web/src/shared/ui/cat.tsx` is drawn from the same geometry as the SVG files, and the three stay identical.
