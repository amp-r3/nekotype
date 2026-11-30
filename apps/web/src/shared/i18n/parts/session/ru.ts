import type { sessionEn } from './en';

export const sessionRu = {
  'session.caption.newKana': 'новая кана · {row}',
  'session.caption.which': 'какая это кана?',
  'session.youTyped': 'вы ввели',
  'session.round': 'повтор',
} as const satisfies Record<keyof typeof sessionEn, string>;
