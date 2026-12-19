# Architecture

The repository is a pnpm monorepo with three applications (one of them a measurement tool) and five packages (one of them a simulator). The frontend keeps Feature-Sliced Design with the baseline boundary linters.

```
nekotype/
├── apps/
│   ├── web/        Preact + Vite + Tailwind v4, FSD: app → pages → widgets → features → entities → shared
│   ├── api/        Hono app (OAuth, sync, reports), mounted by Pages Functions; its D1 migrations are in apps/api/migrations
│   └── bench/      @nekotype/bench: the CPU and D1 measurement of one sync on Cloudflare (P5; a tool run by hand, never deployed to production)
├── functions/
│   └── api/[[route]].ts   Pages Functions entry point; imports apps/api
├── packages/
│   ├── engine/     @nekotype/engine: input engine, kana tables (with the sound of each kana from P10), visually-similar kana table; zero dependencies
│   ├── model/      @nekotype/model: the knowledge model of P7 (FSRS-6, items, grades, the fold of the answer log, the planner, statistics and the learn view, the forecast); pure TypeScript for the browser, a Worker and Node; entry points: . and /testing (event builders and the synthetic log, for tests and measurements)
│   ├── content/    @nekotype/content: dictionary build scripts → JSON chunks; not part of the runtime
│   ├── shared/     @nekotype/shared; entry points: /types, /runtime (type guards, the codec of log pages, the settings merge, sync constants), /schemas (valibot, server only), /testing (generated test data; for tests and measurements only)
│   └── sim/        @nekotype/sim: the learner simulation: a reference learner and the production model through an adapter; prints the acceptance tables of P9 and P11 (a tool run by hand, never bundled)
├── docs/           the documentation; docs/README.md is its index
├── scripts/        check-docs.mjs, docs-rules.mjs, docs-facts.mjs and docs-debt.json, the check of the documentation (pnpm run docs:check)
├── wrangler.toml   the Pages project's configuration: bindings, variables, D1 databases per environment
├── pnpm-workspace.yaml
└── .github/workflows/
```

The engine and all user data live in the browser. Pages Functions handle sign-in, sync and content reports only; content is built ahead of time and served as static assets.

## Dependency rules

| Package          | May import                                                                             | Must not import                                                        |
| ---------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `engine`         | nothing                                                                                | DOM, signals, storage, any package                                     |
| `model`          | `engine`, types from `shared/types`                                                    | DOM, storage, network, clock, timers, `Math.random`, any other package |
| `shared/types`   | types from `engine`                                                                    | runtime code                                                           |
| `shared/runtime` | `shared/types`                                                                         | `shared/schemas`, valibot, application code                            |
| `shared/schemas` | `shared/types`, valibot                                                                | application code                                                       |
| `shared/testing` | `shared/types`, `shared/runtime`                                                       | application code; `apps/web` imports it from test files only           |
| `content`        | `engine` (compile check for every item), `shared/types`, `shared/runtime`              | `apps/*`                                                               |
| `sim`            | `engine`, `model`, `shared/types`, `shared/runtime`                                    | `apps/*`; nothing imports it                                           |
| `apps/web`       | `engine`, `model` (lazy, never in the initial chunk), `shared/types`, `shared/runtime` | `shared/schemas`, `content`, `apps/api`                                |
| `apps/api`       | `shared/*`; `engine` from v2 for server-side result validation                         | `apps/web`                                                             |
| `apps/bench`     | `model`, `shared/*`, `apps/api`                                                        | `apps/web`; nothing imports it                                         |

The `apps/web` restriction on `shared/schemas` is enforced by an ESLint import rule, so valibot never reaches the client bundle. The same rule keeps `shared/testing` out of the application: only test files may import it.

The binding of the engine to the kana table is not part of the engine: it lives in `apps/web` (`pages/learn/lib/prompt`, since P6: `pages/learn` is its only consumer). Nor are the rules of the learning mode (see "Learning logic" below).

## Key technical decisions

- **Deployment goes to the Cloudflare Pages project `nekotype`, origin `nekotype.pages.dev`.** The origin changed from `kana-flow.pages.dev` before launch (ADR 025): there were no users, so no data is carried over. The API runs as Pages Functions: `functions/api/[[route]].ts` mounts the Hono app with a D1 binding. Single origin: no CORS; session cookie `HttpOnly; Secure; SameSite=Lax`.
- **Routing of requests.** `_routes.json` includes only `/api/*`, so static requests never invoke Functions. `_redirects` rewrites each known SPA route (`/progress`, `/profile`, `/about`) to `/` with status 200, and redirects `/stats` (the statistics screen until P8) to `/progress` and `/settings` (the settings screen until it became the profile) to `/profile` with status 301 (`ROUTE_REDIRECTS`; the router makes the same replacement on the client, so the dev server and a stale copy of `index.html` at the edge follow it) ([ADR 039](../adr/039-redirects-rewrite-to-root.md)): Pages redirects `/index.html` to `/`, so a rewrite to `/index.html` would send every route to `/`. Any other unknown path, including a missing `/assets/*` file, returns the static `404.html` with status 404: a copy of the app's not-found screen (cat, title, `go home`) in the saved or browser language, drawn without the application ([ADR 077](../adr/077-static-404-page.md)).
- **Router:** a dependency-free client router on the History API. All routes except `/` are lazy-loaded.
- **Sessions:** factories instead of global stores (D17): `createLearnSession(deps)` for learning. `Clock`, `Scheduler`, `Rng`, storage and, for learning, `AudioProvider` are injected, keeping tests deterministic.
- **Learning logic** lives in `@nekotype/model`: FSRS-6, the grades, the fold of the answer log, the planner, the statistics and the learn view ([ADR 100](../adr/100-knowledge-model-fsrs-planner-and-answer-log.md), [ADR 101](../adr/101-model-package.md)). `apps/web` loads it in a lazy chunk. `entities/learn` holds the log in IndexedDB and the learn store, a fold of that log exposed as signals, with the chart cells, the due count and the streak drawn from the view ([ADR 103](../adr/103-log-on-the-client.md)). The learning session lives in `pages/learn` (`model`: `createLearnSession`, which asks the planner for each task; `lib`: recognition options from the confusion counts): `pages/learn` is its only consumer, so a `features` slice would be merged into it ([ADR 015](../adr/015-merging-widgets-layer-into-pages-trainer-ui.md)). The server stores the log as received and never folds it.
- **Input source.** The hybrid input source lives in `shared/lib/input`, so any slice can use it without importing another slice of its layer.
- **Audio.** `AudioProvider` (`play(key: KanaKey): void`) is a type in `shared/types`, injected like `Clock`. Until P10 a provider that plays nothing is used. From P10 the provider in `apps/web/src/shared/lib/audio` is loaded with a dynamic `import()` when a learning session starts, prefetches the sounds of the track's unlocked kana and plays the file named by the `sound` field of the kana's table entry. The engine never reads that field. The hiragana and katakana of one entry share its sound, and entries with the same pronunciation share a file (じ/ぢ, ず/づ, お/を). Sound files are static assets and never part of the first load ([Budgets and quality](quality.md)).
- **Validation:** valibot schemas in `shared` are used by the server only. The client imports shared/types and shared/runtime only, so schemas and valibot are not bundled.
- **TypeScript and ESLint strictness**: TypeScript strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, noImplicitReturns, noFallthroughCasesInSwitch, noImplicitOverride, verbatimModuleSyntax; ESLint strictTypeChecked with no any, no type assertions, no non-null assertions, no inline disable comments, and FSD boundary rules; configuration moves to a root base config inherited by each package.
- **Versions:** Node ≥ 24, pnpm ≥ 10. Baseline versions of Preact, Vite, Tailwind, TypeScript and Vitest are retained.
