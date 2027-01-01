<p align="center">
  <img src="docs/design/readme-banner.svg" alt="Nekotype" width="340" height="104" />
</p>

# Nekotype (ねこタイプ)

> A lightweight, keyboard-first web app for learning Hiragana and Katakana from zero, with an adaptive knowledge model, spaced reviews and progress tracking, instantaneous feedback, dual-tier romaji matching and zero latency.

**Status.** In development, live at <https://nekotype.pages.dev>. What is built, what comes next and what each phase brings is in [Phases](docs/spec/phases.md); how the closed ones went is in the [history](docs/history/README.md).

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)
[![TypeScript: Strict](https://img.shields.io/badge/TypeScript-Max%20Strict-blue.svg)](https://www.typescriptlang.org/)
[![FSD: Verified](https://img.shields.io/badge/Architecture-Feature--Sliced%20Design-orange.svg)](https://feature-sliced.design/)
[![Bundle Budget](https://img.shields.io/badge/First%20Load-%E2%89%A4%20160%20KB-success.svg)](#-performance-budgets)

---

## ✨ Features

- **🌱 Learning on `/`:** two tracks (hiragana, katakana) and one "Continue". It starts a short session that a knowledge model (FSRS-6) plans from what the learner remembers: new kana, kana still being learned, and reviews before a kana is forgotten. The home says what comes first and why, and what got stronger. The rules: [Learning](docs/spec/learning.md).
- **🧩 Varied tasks:** recall by typing, recognition, words written in kana, contrast between similar kana, "hiragana or katakana?", building a kana from its parts, "find the error" and a fluency run. After a wrong answer the learner's kana is shown next to the right one.
- **🧭 Start where you are:** a placement test, row by row, marks the kana you already know as learned.
- **🧠 Mnemonics and stroke order:** a mnemonic for the shape of a kana, and its strokes drawn one by one in the kana's details.
- **🈁 Words in kana:** `learn words` teaches the meanings of frequent words that are usually written in kana, such as これ and テレビ: read the word, then pick its meaning; the checks come back over days. The rules: [Learning: words](docs/spec/learning-words.md).
- **📖 Words you can read:** the common words made of the kana you know, each with a card: read it first, then see the reading and the meaning.
- **💬 Short sentences:** when nothing is due, `read` opens with up to five real sentences from Tatoeba made only of words you have learned, then words. Type the line, recall what it means, compare with the translation and its notes, and say whether it is clear: if not, the sentence comes back once at the end. The rules: [Sentences](docs/spec/learning-sentences.md).
- **🗃️ Progress on `/progress`:** the kana table, the words in kana, the streak and the activity map, the answer time and the words by row.
- **☁️ Works without an account:** progress is kept on the device. Signing in with Google or GitHub syncs it between devices.
- **⚡ Zero-Latency Input:** Driven by an immutable Non-deterministic Finite Automaton (NFA) engine and fine-grained Preact signals. Keystrokes of recall update without component tree re-renders.
- **🎯 Two-Tier Romaji Matching:**
  - **Strict IME Mode:** Strictly enforces official Microsoft IME / Google Japanese Input romaji keystrokes (e.g. `ti` → ち, `thi` → ティ, `who` → ウォ, `wo` → を).
  - **Learner Mode:** Accommodates intuitive learner habits (Hepburn, Kunrei, Nihon-shiki, vowel lengthening like `koohii`, and reading hints like `wa` for particle は in こんにちは).
- **🔤 Kana coverage:** gojūon, dakuten and handakuten, yōon, and extended katakana.
- **📚 Open content:** words come from JMdict (CC BY-SA 4.0, EDRDG), stroke order from KanjiVG (CC BY-SA 3.0, Ulrich Apel) and sentences from Tatoeba (CC BY 2.0 FR), all credited on `/about`, each sentence with its author. How they are built: [Content pipeline](#content-pipeline); the counts: [`build-report.json`](packages/content/build-report.json).
- **⌨️ Keyboard first, phones too:** typing works without clicking a field, and a phone keyboard types as well. A non-Latin keyboard layout counts no mistakes: a notice asks to switch it, as it does for an active Japanese IME ([Frontend](docs/spec/frontend.md)).
- **🎨 Design system:** a muted dark palette with one eye-blue accent, and a cat ([design](docs/design/README.md)).
- **🌐 English and Russian** interface.
- **♿ Accessible:** native dialogs that restore focus, live regions for screen readers, `prefers-reduced-motion` respected.

---

## 🗂️ Repository Layout

A pnpm workspace ([ADR 027](docs/adr/027-pnpm-workspace-layout-for-the-monorepo.md)); packages are consumed as TypeScript source, with no build step.

| Path                | Package             | Contents                                                                                                                                                                                            |
| ------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/`         | `@nekotype/web`     | The Preact single-page app (Feature-Sliced Design), its tests, e2e tests, scripts, assets                                                                                                           |
| `apps/api/`         | `@nekotype/api`     | The Hono application behind `/api/*` (Pages Functions), its D1 migrations and its tests in the Workers runtime; `functions/` mounts it                                                              |
| `apps/bench/`       | `@nekotype/bench`   | The CPU and D1 measurement of the real `/api/sync` on a test Pages project (P5, P7); a tool run by hand, never deployed to production                                                               |
| `packages/engine/`  | `@nekotype/engine`  | The NFA romaji engine and the kana tables; imports nothing, runs in a browser or a Worker                                                                                                           |
| `packages/shared/`  | `@nekotype/shared`  | Types (`Clock`, `Rng`, `Scheduler`, the log events, …), type guards, the codec of log pages and the settings merge, shared by the client and the API                                                |
| `packages/model/`   | `@nekotype/model`   | The knowledge model of P7: FSRS-6, the kana items, the grade of each answer, the fold of the log, the planner, statistics, the forecast and the outline; pure, runs in a browser, a Worker and Node |
| `packages/content/` | `@nekotype/content` | The content pipeline (build tool, never bundled): pinned sources, parsers, the word, stroke and set steps; `generate` writes the content chunks                                                     |
| `packages/sim/`     | `@nekotype/sim`     | The learner simulation (a tool run by hand, never bundled): a reference learner and the production model through an adapter; `p9`, `p10`, `p11`, `p13` and `p15` print the acceptance tables        |

Root scripts run the package scripts with `pnpm -r`; run one package directly with `pnpm --filter @nekotype/web run <script>`.

### Content pipeline

Words are generated, never edited by hand. The input files are pinned in `packages/content/sources.json` and mirrored as assets of a GitHub release ([ADR 068](docs/adr/068-content-sources-mirrored-as-release-assets.md)). `pnpm --filter @nekotype/content run fetch` downloads them and checks the sha256. `pnpm --filter @nekotype/content run generate` builds the chunks into `apps/web/src/entities/prompt/content/` and the reports into the package; it is run by hand, never in CI, and its output is committed. Every run also copies the kana sounds of `packages/content/kana-sounds/mp3/` there, and stops on a missing or an extra one; `generate --sounds` does that alone. The set of words in kana and the sentences are written by hand in tables of the package; `generate --set` rebuilds their chunks without the downloaded files. The requirements and the files it writes: [packages/content/README.md](packages/content/README.md); the rules: [docs/spec/content.md](docs/spec/content.md).

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: `v24` or higher
- **pnpm**: `v10` or higher — the exact version is pinned in `packageManager` (`corepack enable` picks it up)

### Installation

```bash
git clone https://github.com/amp-r3/nekotype.git
cd nekotype
pnpm install
```

### Development Server

Start the local development server with Vite:

```bash
pnpm run dev
```

Open your browser to `http://localhost:5173`.

The learning screen needs nothing else. To work on the API (`/api/*`), run a second server next to the first; Vite proxies `/api` to it, so the browser stays on `http://localhost:5173`:

```bash
pnpm run dev:api   # applies the migrations to a local D1, then `wrangler pages dev` on http://localhost:8788
```

`pnpm run db:migrate:local` applies the migrations on their own; the local database is in `.wrangler/` and is safe to delete. Signing in and sending reports locally need secrets: [Local secrets](docs/guides/deployment.md#local-secrets).

### Automated Verification Suite

Run the full verification pipeline ([what each step checks](docs/architecture/quality-gates.md)):

```bash
pnpm run verify         # what CI runs on a pull request
pnpm run verify:quick   # the same without e2e (what the pre-push hook runs), in three lanes at once
pnpm run verify:static  # verify:quick without the unit tests
```

To run individual verification gates:

```bash
pnpm run typecheck    # tsc --noEmit (zero any, zero as T, zero !)
pnpm run lint         # eslint in every package, plus steiger ./src in apps/web
pnpm run format:check # prettier --check .
pnpm run docs:check   # links, indexes and limits of the documents (docs/README.md, "The check")
pnpm test             # vitest run in every package (engine with a coverage threshold)
pnpm run build        # vite production build into apps/web/dist
pnpm run budget       # check-budget.mjs (size budgets from the Vite manifest)
pnpm run e2e          # Playwright on the production bundle (Chromium; WebKit in mobile emulation runs the @mobile tests)
pnpm run e2e:latency  # the keystroke latency test (about 1 min)
```

The design system is built from the app, by hand ([Design workflow](docs/design/workflow.md#the-build-from-the-app)):

```bash
pnpm run design:build                                        # plays the app, keeps its screens in apps/web/dist-design/project and compares the two (about 1 min)
pnpm run design:workbench <session> "ScreenLesson: recall"   # puts states of that build on the page of a design session, .workbench/<session>/index.html
```

Fonts are subset by hand, not in CI: `pnpm --filter @nekotype/web run fonts` downloads the pinned sources into `apps/web/scripts/font-src/` (ignored by git), checks their SHA-256 and rewrites `glyphs.txt` and the `woff2` files in `apps/web/src/assets/fonts/` (ADR 034).

### End-to-End Testing (Playwright)

The pre-push hook does not run the browser tests: run them yourself when a change touches browser behaviour. They need Chromium and WebKit once; WebKit also needs its system libraries (`--with-deps`, which asks for `sudo` on Linux). Without them set `E2E_SKIP_WEBKIT=1` to run Chromium only; CI always runs both.

The latency test measures at 4× CPU throttling of the machine it runs on, so a slower or busy machine can fail its ceilings: the CI run is the gate ([Latency measurement](docs/spec/quality.md#latency-measurement)).

To install the browser binary and run the E2E suite:

```bash
pnpm --filter @nekotype/web exec playwright install --with-deps chromium webkit    # One-time install of the browsers
pnpm run e2e                        # Run the Playwright suites against the production bundle (vite build + vite preview), then the sync suite
pnpm run e2e:sync                   # Only the sync suite (e2e/sync/): `wrangler pages dev` with the real API, a local D1 and a fake OAuth provider on port 5274 (ADR 091)
(cd apps/web && pnpm exec playwright test -c playwright.sync.config.ts guest-sign-in)   # One sync file
```

### Git Hooks

`pnpm install --frozen-lockfile` runs the `prepare` script, which points Git at the versioned hooks in `.githooks/`. No extra dependencies are involved.

| Hook         | Runs                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `pre-commit` | No commit to `main`; `prettier --check` and ESLint on staged files                                       |
| `commit-msg` | Conventional Commits subject in English, no AI attribution; `Merge`, `Revert` and `fixup!` subjects pass |
| `pre-push`   | `pnpm run verify:quick`; only `prettier --check` and `docs:check` if the push changes only `.md` files   |

CI runs `verify`, with the browser tests, on every pull request, as far as the change can reach: [What CI runs](docs/architecture/quality-gates.md#what-ci-runs). In an emergency, `git commit --no-verify` / `git push --no-verify` skips the hooks.

---

## 📦 Performance Budgets

Nekotype adheres to strict first-load asset caps, checked by `pnpm run budget` (part of `verify`) from the Vite manifest: at most 160 KB for the whole first load, 35 KB of it JavaScript. The command prints the figures of the current build; every budget is in [Budgets and quality](docs/spec/quality.md#budgets).

---

## ☁️ Deployment

Nekotype is a static single-page app with an API behind `/api/*`, on the free tier of **Cloudflare Pages** (Pages Functions and a D1 database). Every pull request gets a preview URL; a push to `main` deploys to production after a smoke test on a preview. The pipeline, the one-time setup, the secrets and a manual deploy: [Deployment](docs/guides/deployment.md).

---

## 🏛️ Architecture & Documentation

- **[docs/README.md](docs/README.md):** Documentation index — the specification, the decisions, the architecture of the code, and where to find each topic.
- **[AGENTS.md](AGENTS.md):** Rules for AI coding agents (`CLAUDE.md` is a symlink to it).

---

## 📄 License

Nekotype is licensed in three parts; [NOTICE.md](NOTICE.md) maps every file to its terms.

- **Source code:** [GNU AGPL v3.0 only](LICENSE) (`AGPL-3.0-only`), with additional terms under section 7 (attribution, marking of modified versions, no trademark rights). If you run a modified version for users over a network, you must offer them its complete source code under the same licence.
- **Brand and mascot:** the name "Nekotype", the logos, favicon, banners and the cat (including its geometry in code) are © amp-r3, all rights reserved, and not covered by the AGPL. Forks and other public versions must replace them: see [BRAND.md](BRAND.md).
- **Fonts:** [SIL Open Font License 1.1](https://openfontlicense.org) (`OFL-1.1`):
  - Noto Sans JP: [OFL-NotoSansJP.txt](apps/web/src/assets/fonts/OFL-NotoSansJP.txt)
  - JetBrains Mono: [OFL-JetBrainsMono.txt](apps/web/src/assets/fonts/OFL-JetBrainsMono.txt)
  - Golos Text: [OFL-GolosText.txt](apps/web/src/assets/fonts/OFL-GolosText.txt)
