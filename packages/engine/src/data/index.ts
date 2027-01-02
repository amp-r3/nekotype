// Re-exports only: the tables built from the rows are in `tables.ts`, so a bundler that keeps the
// modules a page reaches through this file does not keep the ones it only passes on.
export { basicRows } from './basic';
export { dakutenRows } from './dakuten';
export { yoonRows } from './yoon';
export { extendedRows } from './extended';
export { standaloneRows } from './standalone';
export { allKanaRows, engineTable } from './tables';
export { kanaOf, kanaRows } from './tracks';
export type { TrackRow } from './tracks';
export { similarKana, similarPairs } from './similar';
export { soundName, soundOf, heardAs } from './sounds';
export { readingTokens } from './reading';
export type { ReadingToken } from './reading';
export { SKIP_CHARACTERS, SOKUON_PREFIXES } from './tokens';
export { kanaOrigins, originOf } from './origins';
export type { KanaOrigin } from './origins';
