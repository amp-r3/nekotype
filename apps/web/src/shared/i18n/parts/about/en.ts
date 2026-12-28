// The strings of the about screen (`/about`): a chunk of their own, loaded with the screen.
// Licence names, usernames and URLs are data and stay out of the dictionary.
export const aboutEn = {
  'about.sources.title': 'Sources',
  'about.sources.jmdict': 'words and their meanings',
  'about.sources.lists': 'JLPT N5 and N4 word lists',
  'about.sources.listsBy': 'the words to learn',
  'about.sources.listsLicence': 'CC BY, version not stated',
  'about.sources.mapping': 'the dictionary entry of each word in the lists',
  'about.sources.kanjivg': 'stroke order and origin kanji',
  'about.sources.tatoebaAuthors': 'the authors in the list below',
  'about.sources.tatoeba':
    'we added the spaces between words; a translation without a name is ours',
  'about.terms.title': 'Nekotype',
  'about.terms.code': 'code',
  'about.terms.codeHolder': 'Copyright (C) 2026 amp-r3 · source code:',
  'about.terms.name': 'name, logos and cat',
  'about.terms.reserved': 'all rights reserved',
  'about.terms.fonts': 'fonts',
  'about.credits.title': 'Sentences and their authors',
  'about.credits.show': 'show the list',
  'about.credits.author': 'author',
  'about.credits.english': 'English',
  'about.credits.russian': 'Russian',
  'about.credits.link': 'sentence {id} at Tatoeba',
  'about.credits.range': '{from}–{to} of {total}',
  'about.credits.previous': 'previous',
  'about.credits.next': 'next',
} as const satisfies Record<string, string>;
