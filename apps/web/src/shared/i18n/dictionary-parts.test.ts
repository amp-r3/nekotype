import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { progressEn } from './parts/progress/en';
import { homeEn } from './parts/home/en';
import { sessionEn } from './parts/session/en';
import { detailsEn } from './parts/details/en';
import { profileEn } from './parts/profile/en';
import { aboutEn } from './parts/about/en';
import { mnemonicsEn } from './parts/mnemonics/en';
import { sentencesEn } from './parts/sentences/en';
import { en } from './en';

// A part of the dictionary is loaded with its route (`app/routes.tsx`), so only that screen may use
// its keys: anywhere else they would show as raw keys until the screen had been opened once.
const SRC = join(import.meta.dirname, '..', '..');

const PARTS: readonly (readonly [string, Record<string, string>, RegExp])[] = [
  // The kana table is a widget of "Progress" and of the test's result, whose runtime loads the part
  // before the test starts (`loadTestRuntime`).
  ['progress', progressEn, /^(pages\/progress|widgets\/kana-table)\//],
  // The summary panel loads this part with its chunk (`summary-loader.ts`) and shares the kana
  // buttons with the home's panels, and the panels' word buttons are the summary's too. The
  // outline's line (`home-copy.ts`) is drawn before the part may be in: it asks `hasString` and
  // leaves the words out until then (P9 plan, D18). `words-copy.ts` is imported by the panels and
  // the summary's screen, which draws `learn words` only once the panel, and so this part, is in.
  [
    'home',
    homeEn,
    /^pages\/learn\/(lib\/(home|words)-copy|ui\/(home\/panels\/|summary-(panel|forecast|screen)|kana-buttons|word-buttons))/,
  ],
  // Loaded with the session runtime (`session-loader.ts`); a pull request that gives the session a
  // file of another name adds it here. The report dialog keeps `session.report.*` and loads the part
  // itself (`loadReportDialog`), so it opens from any screen.
  [
    'session',
    sessionEn,
    /^(pages\/learn\/ui\/(session-|summary-(screen|panel))|entities\/prompt\/ui\/report-dialog)/,
  ],
  ['details', detailsEn, /^features\/(kana-details|word-card)\//],
  // The "another account" dialog loads the settings part before it shows (design decision 118).
  ['profile', profileEn, /^(pages\/profile|features\/sync\/ui)\//],
  ['about', aboutEn, /^pages\/about\//],
  // Optional: `mnemonicOf` reads it and gives null until it is in (P11 plan, D8).
  ['mnemonics', mnemonicsEn, /^entities\/learn\/lib\/mnemonic(-part)?\.ts$/],
  // Loaded with the chunk that draws the sentences (`loadSentencesUi`).
  ['sentences', sentencesEn, /^pages\/learn\/ui\/session-sentences\.tsx$/],
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const files = sources(SRC)
  .map((path) => ({ path: relative(SRC, path), text: readFileSync(path, 'utf-8') }))
  .filter((file) => !file.path.startsWith('shared/i18n/'));

describe('dictionary parts: a key of a screen part is used only by that screen', () => {
  it.each(PARTS)('%s', (_name, part, owner) => {
    const strays = Object.keys(part).flatMap((key) => {
      // Plural keys are passed without the form (`stats.learn.days`).
      const base = key.replace(/\.(one|few|many|other)$/, '');
      return files
        .filter((file) => file.text.includes(`'${key}'`) || file.text.includes(`'${base}'`))
        .filter((file) => !owner.test(file.path))
        .map((file) => `${key} in ${file.path}`);
    });
    expect(strays).toEqual([]);
  });

  // The core is in the initial chunk, so a string that one part's screens alone use belongs there.
  it('a key of the core is used outside the screens of any one part', () => {
    // In the initial chunk though it owns keys of `home`: its own strings are the core's.
    const inInitialChunk = 'pages/learn/lib/home-copy.ts';
    const strays = Object.keys(en).flatMap((key) => {
      const base = key.replace(/\.(one|few|many|other)$/, '');
      const users = files.filter(
        ({ text }) =>
          text.includes(`'${key}'`) ||
          text.includes(`'${base}'`) ||
          [...text.matchAll(/`([a-zA-Z][\w.]*\.)\$\{/g)].some((match) =>
            key.startsWith(match[1] ?? ''),
          ),
      );
      const part = PARTS.find(
        ([, , owner]) =>
          users.length > 0 &&
          users.every(({ path }) => path !== inInitialChunk && owner.test(path)),
      );
      return part === undefined ? [] : [`${key} belongs to ${part[0]}`];
    });
    expect(strays).toEqual([]);
  });

  it('reads the sources of every screen', () => {
    expect(files.some((file) => file.path === 'pages/progress/ui/progress-page.tsx')).toBe(true);
    expect(files.some((file) => file.path === 'pages/learn/ui/learn-page.tsx')).toBe(true);
  });

  it('a dynamic key is built only from core prefixes or inside its screen', () => {
    const dynamic = files.flatMap((file) =>
      [...file.text.matchAll(/\bt(?:Parts|Plural|PluralParts)?\(`([a-zA-Z]+)\./g)].map((match) => ({
        path: file.path,
        prefix: match[1] ?? '',
      })),
    );
    const strays = dynamic.filter(({ path, prefix }) =>
      PARTS.some(
        ([, part, owner]) =>
          Object.keys(part).some((key) => key.startsWith(`${prefix}.`)) && !owner.test(path),
      ),
    );
    expect(strays).toEqual([]);
  });
});
