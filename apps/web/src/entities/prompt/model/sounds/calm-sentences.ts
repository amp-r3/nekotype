/** The addresses of the sentences in the female voice, as `calm.ts` has those of the kana. */
export const files = import.meta.glob<string>('../../content/sentence-sounds/calm/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
