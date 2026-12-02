// The strings of the about screen (`/about`): a chunk of their own, loaded with the screen.
// Licence names, usernames and URLs are data and stay out of the dictionary.
export const aboutEn = {
  'about.sources.title': 'Sources',
  'about.sources.jmdict': 'words and their meanings',
  'about.sources.kanjivg': 'stroke order and origin kanji',
  'about.terms.title': 'Nekotype',
  'about.terms.code': 'code',
  'about.terms.codeHolder': 'Copyright (C) 2026 amp-r3 · source code:',
  'about.terms.name': 'name, logos and cat',
  'about.terms.reserved': 'all rights reserved',
  'about.terms.fonts': 'fonts',
} as const satisfies Record<string, string>;
