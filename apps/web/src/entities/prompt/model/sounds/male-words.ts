/** The addresses of the words of the set in the male voice, as `male.ts` has those of the kana. */
export const files = import.meta.glob<string>('../../content/word-sounds/male/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
