/** The addresses of the male voice by the paths of its files: a chunk of its own, without a sound. */
export const files = import.meta.glob<string>('../../content/sounds/male/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
