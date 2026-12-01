// The strings that P9 adds to a learning session: a chunk of their own, loaded with the session
// runtime (ADR 121). The `learn.session.*` strings stay in the core.
export const sessionEn = {
  'session.caption.newKana': 'new kana · {row}',
  'session.caption.which': 'which kana is it?',
  'session.youTyped': 'you typed',
  'session.round': 'round',
  'session.report.title': 'Report a problem with this word',
  'session.report.reason': 'What is wrong',
  'session.report.reasonReading': 'wrong reading',
  'session.report.reasonTranslation': 'wrong translation',
  'session.report.reasonOther': 'other',
  'session.report.comment': 'Comment (optional)',
  'session.report.cancel': 'cancel',
  'session.report.send': 'send',
  'session.report.sending': 'sending…',
  'session.report.sent': 'Report sent.',
  'session.report.close': 'close',
  'session.report.offline': 'offline. reporting is available online only.',
  'session.report.verifyFailed': 'verification failed. try again.',
  'session.report.sendFailed': 'failed to send. check the connection and try again.',
  'session.report.verifyNotLoaded': 'verification did not load.',
  'session.report.retry': 'retry',
} as const satisfies Record<string, string>;
