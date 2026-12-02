# ADR 129: The Stream Mechanic Stays in the Session Runtime

- **Status:** In force. Amends [ADR 121](121-the-sessions-lazy-parts.md), point 3.
- **Context:** ADR 121 planned a chunk `session-stream` for the words of a session. Built in P9 PR 17, it and the session runtime imported each other: the matcher and the feedback, which both need, stay in the runtime (with them the chunk is 6.25 KB, over its line of 5.0). The bundle worked because nothing in the chunk reads a binding of the runtime while it is evaluated, but no check holds that, and a break would show only in the production bundle.
- **Decision:** There is no chunk `session-stream`. `model/stream.ts`, `lib/typed-answer.ts` and `shared/ui/kana-word.tsx` are part of the session runtime, which keeps its line of 20.0 KB gzip. `session-plan` stays as it is.
- **Justification:** The runtime imported the chunk statically, so a session always loaded both: the split saved no request and no byte.
- **Consequences:** The cycle is gone. The session runtime is 16.6 KB, less than the two chunks together (17.3 KB), and the initial JS stays 31.48 KB. `useOnline` (`shared/lib/platform.ts`), which the runtime and the report dialog share, is a chunk of 0.2 KB. The fluency run (P9 PR 20) adds to the runtime, which with the allowances of the P9 plan ends near 19.6 KB, 0.4 under its line.
