<p align="center">
  <img src="docs/design/readme-banner.svg" alt="Nekotype" width="340" height="104" />
</p>

# Nekotype (ねこタイプ)

Learn Japanese kana from zero: short daily sessions, reviews that come before you forget, and answers typed on the keyboard. Free, in English and Russian, no account needed.

**Try it: <https://nekotype.pages.dev>**

[![Deploy](https://github.com/amp-r3/nekotype/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/amp-r3/nekotype/actions/workflows/deploy.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)

<p align="center">
  <img src="docs/design/readme-session.png" alt="A learning session: the new kana あ, its romaji and a mnemonic for its shape" width="49%" />
  <img src="docs/design/readme-progress.png" alt="The progress screen: the hiragana table with the kana already learned" width="49%" />
</p>

## Features

- **A plan that adapts.** A knowledge model (FSRS-6) builds each session from what you remember: new kana, kana still being learned, and reviews.
- **Varied tasks.** Type the romaji, pick the kana, tell similar ones apart, build one from its parts, find the error.
- **Sound.** Hear each kana in one of two voices and recognise it by ear.
- **Mnemonics and stroke order** for the shape of a kana.
- **Words and sentences.** Learn frequent words written in kana, then read short real sentences made only of words you know.
- **Start where you are.** A placement test marks the kana you already know.
- **Romaji your way.** Hepburn, Kunrei and Nihon-shiki spellings are accepted; a strict mode takes only what a Japanese IME does.
- **Your progress stays on your device.** Signing in with Google or GitHub syncs it between devices.

Nekotype is in development: [what is built and what comes next](docs/spec/phases.md).

## Development

You need Node.js 24 or higher and pnpm 10 or higher.

```bash
git clone https://github.com/amp-r3/nekotype.git
cd nekotype
pnpm install
pnpm run dev   # http://localhost:5173
```

The app is built with Preact and signals, the API with Hono on Cloudflare Pages Functions and D1. The romaji engine and the knowledge model are packages of their own, and [size and latency budgets](docs/spec/quality.md#budgets) are checked in CI.

- [Development](docs/guides/development.md): the API, the checks, the browser tests, the git hooks
- [Architecture](docs/architecture/README.md): how the code is structured
- [Documentation](docs/README.md): the specification, the decisions and everything else

Found a bug or a wrong reading? [Open an issue](https://github.com/amp-r3/nekotype/issues).

## Credits and license

Words come from [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) (CC BY-SA 4.0, EDRDG), stroke order from [KanjiVG](https://kanjivg.tagaini.net/) (CC BY-SA 3.0, Ulrich Apel) and sentences from [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR, its contributors).

The source code is under the [GNU AGPL v3.0 only](LICENSE), with additional terms. The name "Nekotype", the logo and the cat are all rights reserved: a fork must [replace them](BRAND.md). The fonts and the kana sounds have licences of their own: [NOTICE.md](NOTICE.md) maps every file to its terms.
