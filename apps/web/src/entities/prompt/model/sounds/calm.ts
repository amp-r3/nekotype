/** The addresses of the female voice by the paths of its files: a chunk of its own, without a sound. */
export const files = import.meta.glob<string>('../../content/sounds/calm/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
