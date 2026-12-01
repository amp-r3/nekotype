import type { sessionEn } from './en';

export const sessionRu = {
  'session.caption.newKana': 'новая кана · {row}',
  'session.caption.which': 'какая это кана?',
  'session.youTyped': 'вы ввели',
  'session.round': 'повтор',
  'session.report.title': 'Ошибка в слове',
  'session.report.reason': 'Что не так',
  'session.report.reasonReading': 'неверное чтение',
  'session.report.reasonTranslation': 'неверный перевод',
  'session.report.reasonOther': 'другое',
  'session.report.comment': 'Комментарий (необязательно)',
  'session.report.cancel': 'отмена',
  'session.report.send': 'отправить',
  'session.report.sending': 'отправка…',
  'session.report.sent': 'Сообщение отправлено.',
  'session.report.close': 'закрыть',
  'session.report.offline': 'нет сети. отправка только онлайн.',
  'session.report.verifyFailed': 'проверка не пройдена. попробуйте ещё раз.',
  'session.report.sendFailed': 'не удалось отправить. проверьте соединение.',
  'session.report.verifyNotLoaded': 'проверка не загрузилась.',
  'session.report.retry': 'ещё раз',
} as const satisfies Record<keyof typeof sessionEn, string>;
