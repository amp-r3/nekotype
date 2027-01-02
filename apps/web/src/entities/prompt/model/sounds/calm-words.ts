/** The addresses of the words of the set in the female voice, as `calm.ts` has those of the kana. */
export const files = import.meta.glob<string>('../../content/word-sounds/calm/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
