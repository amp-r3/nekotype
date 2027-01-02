/** The addresses of the sentences in the male voice, as `male.ts` has those of the kana. */
export const files = import.meta.glob<string>('../../content/sentence-sounds/male/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
