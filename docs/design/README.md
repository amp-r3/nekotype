# Design system

How Nekotype looks and why. The picture is the app itself: the [design system on claude.ai](https://claude.ai/artifact/22bxWBXuofNxqfnPzuvej1), a public page, is [built from it](workflow.md#the-build-from-the-app), a card for every screen and for each component in use. This folder holds what is written by hand. Where it disagrees with [`docs/spec/`](../spec/README.md), the spec wins.

| Path                                                  | Contents                                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [workflow.md](workflow.md)                            | How the design changes: small changes, design sessions, the workbench, the build       |
| [`source/README.md`](source/README.md)                | The book: principles, tone, colour, type, grid, motion, the cat, what is not done      |
| [`source/components/`](source/components/)            | A guide per component: when to use it and what not to do                               |
| [`source/tokens.json`](source/tokens.json)            | Every token with its use; `tokens.test.ts` compares it with the code                   |
| [`source/assets/`](source/assets/)                    | The logo, the favicon and the cat; all rights reserved, see [BRAND.md](../../BRAND.md) |
| `source/design-system.json`                           | The index of the artifact: its groups and the ids of its images                        |
| [design-decisions.md](../archive/design-decisions.md) | The closed log of design decisions 1–266, which code and documents cite by number      |

Most components are in `shared/ui` of the app, under the same names, and follow [Frontend](../spec/frontend.md#ui-architecture). `ActivityMap` and `ResultChart` (`StatsChart` in the code) belong to `/progress`; `Input` and `Tooltip` are styles, not components. The history of the system: [ADR 031](../adr/031-adopt-the-nekotype-design-system.md) adopted it, [ADR 094](../adr/094-design-system-without-typing.md) took the typing trainer out of it, [ADR 142](../adr/142-the-design-system-is-built-from-the-app.md) made the app its source.
