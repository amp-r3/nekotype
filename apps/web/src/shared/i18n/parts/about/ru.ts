import type { aboutEn } from './en';

export const aboutRu = {
  'about.sources.title': 'Источники',
  'about.sources.jmdict': 'слова и их значения',
  'about.sources.lists': 'Списки слов JLPT N5 и N4',
  'about.sources.listsBy': 'слова для изучения',
  'about.sources.listsLicence': 'CC BY, версия не указана',
  'about.sources.mapping': 'статья словаря для каждого слова из списков',
  'about.sources.kanjivg': 'порядок черт и иероглифы-предки',
  'about.terms.title': 'Nekotype',
  'about.terms.code': 'код',
  'about.terms.codeHolder': 'Copyright (C) 2026 amp-r3 · исходный код:',
  'about.terms.name': 'название, логотипы и кошка',
  'about.terms.reserved': 'все права защищены',
  'about.terms.fonts': 'шрифты',
} as const satisfies Record<keyof typeof aboutEn, string>;
