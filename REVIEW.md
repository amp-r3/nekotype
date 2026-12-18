# Review instructions

How to review a change to Nekotype. Project rules are in `AGENTS.md`; the specification in `docs/spec/` says what correct behaviour is.

## What Important means here

Reserve Important for a finding that would do one of these:

- **Lose or corrupt the learner's data:** the log, the settings or the outbox in IndexedDB; a changed production origin; a changed store or record format without a raised `SCHEMA_VERSION` or, from the P14 release on, without a migration; a sync that drops, repeats or reorders events, or devices that no longer converge.
- **Break typing:** a component render or an IndexedDB write in the keystroke handler of a recall task, a lost key or lost focus, broken IME input.
- **Give a wrong answer:** `packages/engine` accepts or rejects input against the table in `docs/spec/engine.md`, or `packages/model` computes a wrong grade, schedule or forecast.
- **Open a hole:** a secret or personal data in the code, the client bundle, a log or an error message; a D1 query not limited to the signed-in user; `/api/reports` that accepts a report when Turnstile or its secret is missing or cannot be checked; `/api/sync` that skips its origin, size, session or schema check.
- **Break production:** the deploy, a D1 migration that the running code cannot work with, a CI gate or a hook that silently stops checking, or work that exceeds the free-tier limits in `docs/spec/backend.md`.

Everything else is a Nit at most, style, naming and refactoring included.

## Where to look hardest

`packages/engine`, `packages/model`, the sync (`apps/web/src/features/sync`, `apps/api/src/sync`, `apps/api/src/routes/sync.ts`), the IndexedDB schema (`apps/web/src/shared/lib/idb`), the D1 migrations (`apps/api/migrations`), CI (`.github/workflows`), the hooks (`.githooks`), the agent permissions (`.claude`) and the budgets (`apps/web/scripts/check-budget.mjs`). Here also check that the spec changed together with the behaviour it defines, and that a test would fail without the change.

## Evidence

- Back every claim about behaviour with a `file:line` in the source, not with an inference from a name. Say which input or state leads to which wrong result.
- When a bug is one case of a pattern, search for the pattern and list every place in the same finding.

## Nits

Report at most five Nits per review. If there are more, give their number in the summary.

## Do not report

- What CI already enforces: formatting, types, ESLint, Steiger, size budgets.
- Lockfiles.
- Generated files: `apps/web/src/entities/prompt/content/`, `packages/content/audit-*.md`, `apps/web/e2e/fixtures/reference-fold.js`, `docs/design/source/`. A hand edit of one of them is worth a finding; its content is not.
