// The strings of the sentences of a reading (P15): a chunk of their own, loaded with the code that
// draws them (`loadSentencesUi`).
export const sentencesEn = {
  // The screen before the first sentence (design decision 258).
  'sentence.intro.title': 'now for sentences',
  'sentence.intro.made': 'They are made of words you have learned.',
  'sentence.intro.do': 'Type the line, recall what it means and compare with the translation.',
  'sentence.intro.back': 'If the translation is not clear, the sentence comes back at the end.',
  // The three steps (design decisions 247, 259, 261–263).
  'sentence.caption': 'sentence',
  'sentence.ask.type': 'type the romaji of the sentence {text}',
  'sentence.recall.title': 'what does it mean?',
  'sentence.recall.text': 'recall it and check the translation',
  'sentence.show': 'show the translation',
  'sentence.question': 'is it clear now?',
  // The answers, each with what follows it: `again` the first time, `unclear` in the round.
  'sentence.again': 'once more',
  'sentence.again.then': 'at the end',
  'sentence.unclear': 'not yet',
  'sentence.unclear.then': 'will be marked',
  'sentence.clear': 'got it',
  'sentence.clear.then': 'go on',
  // The notes under the translation, each beside its kana: a changed form of a word, by its
  // dictionary form and the kind, and how a particle is read, `typed` where the mode takes other keys.
  'sentence.form': 'from {word}: {kind}',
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
  'sentence.particle.here': 'a particle: read {said}',
  'sentence.particle.typed': 'a particle: read {said}, typed {typed}',
  // The screen before a round that brings sentences back (250), and the end (251, 265).
  'sentence.round.title': 'once more',
  'sentence.round.back': 'sentences that come back: {count}',
  'sentence.round.line': 'each comes back once, then the end',
  'sentence.count.one': '{count} sentence',
  'sentence.count.few': '{count} sentences',
  'sentence.count.many': '{count} sentences',
  'sentence.count.other': '{count} sentences',
  'sentence.list': 'Sentences',
  'sentence.missed': 'not clear yet',
  'sentence.missed.text': 'worth reading once more with the translation',
  'sentence.known': 'clear',
} as const;
