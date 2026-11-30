// The strings that P9 adds to a learning session: a chunk of their own, loaded with the session
// runtime (ADR 121). The `learn.session.*` strings stay in the core.
export const sessionEn = {
  'session.caption.newKana': 'new kana · {row}',
  'session.caption.which': 'which kana is it?',
  'session.youTyped': 'you typed',
  'session.round': 'round',
} as const satisfies Record<string, string>;
