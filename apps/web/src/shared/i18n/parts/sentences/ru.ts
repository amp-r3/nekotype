import type { sentencesEn } from './en';

export const sentencesRu: Readonly<Record<keyof typeof sentencesEn, string>> = {
  'sentence.caption': 'предложение',
  'sentence.ask.type': 'наберите ромадзи предложения {text}',
  'sentence.recall': 'вспомните, что это значит',
  'sentence.show': 'показать перевод',
  'sentence.unclear': 'неясно',
  'sentence.clear': 'ясно',
  'sentence.form': '{form} от {word}: {kind}',
  'sentence.form.not': 'отрицание',
  'sentence.form.past': 'прошедшее время',
  'sentence.form.polite': 'вежливая форма',
  'sentence.form.polite-past': 'вежливое прошедшее',
  'sentence.form.polite-not': 'вежливое отрицание',
  'sentence.form.polite-now': 'вежливое «сейчас»',
  'sentence.form.want': '«хочу»',
  'sentence.form.lets': '«давай»',
  'sentence.form.ask': 'просьба',
  'sentence.form.polite-ask': 'вежливая просьба',
  'sentence.form.ask-not': '«не надо»',
  'sentence.form.order': 'строгая просьба',
};
