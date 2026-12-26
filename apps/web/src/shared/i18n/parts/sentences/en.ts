// The strings of the sentences of a reading (P15): a chunk of their own, loaded with the code that
// draws them (`loadSentencesUi`).
export const sentencesEn = {
  // The three steps (design decisions 247–249).
  'sentence.caption': 'sentence',
  'sentence.ask.type': 'type the romaji of the sentence {text}',
  'sentence.recall': 'recall what it means',
  'sentence.show': 'show the translation',
  'sentence.unclear': 'not yet',
  'sentence.clear': 'got it',
  // A line under the translation: a changed form of a word, its dictionary form and the kind.
  'sentence.form': '{form} from {word}: {kind}',
  'sentence.form.not': 'negative',
  'sentence.form.past': 'past',
  'sentence.form.polite': 'polite',
  'sentence.form.polite-past': 'polite past',
  'sentence.form.polite-not': 'polite negative',
  'sentence.form.polite-now': 'polite "-ing"',
  'sentence.form.want': '"want to"',
  'sentence.form.lets': '"let\'s"',
  'sentence.form.ask': 'request',
  'sentence.form.polite-ask': 'polite request',
  'sentence.form.ask-not': '"don\'t"',
  'sentence.form.order': 'firm request',
  // The screen before a round that brings sentences back (250), and the end (251).
  'sentence.round.title': 'once more',
  'sentence.round.back': 'sentences that come back: {count}',
  'sentence.round.line': 'each comes back once, then the end',
  'sentence.count.one': '{count} sentence',
  'sentence.count.few': '{count} sentences',
  'sentence.count.many': '{count} sentences',
  'sentence.count.other': '{count} sentences',
  'sentence.list': 'Sentences',
  'sentence.missed': 'not clear yet',
} as const;
