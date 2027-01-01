import { learnStrictness, learnTrack, learnVoice, setSoundOn, soundOn } from '@/entities/settings';
import {
  endSession,
  insights,
  introduce,
  learnReady,
  learnVersion,
  learnView,
  liveModelState,
  logStats,
  reasonAt,
  recordAnswer,
  recordMeaning,
  recordTokens,
  requestInsights,
  startSession,
  startWords,
  wordClock,
} from '@/entities/learn';
// Not by `import()`: the bundler would then merge the chunks of the home and of the report dialog.
import { loadSounds } from '@/entities/prompt';
import type { Sentence, WordItem } from '@/entities/prompt';
import { wordEntry } from '@nekotype/model/session';
import type { WordEntry } from '@nekotype/model/session';
import type { WordSet } from '@nekotype/model';
import type { AudioProvider, Track } from '@nekotype/shared/types';
import { defaultClock, defaultRng, defaultScheduler } from '@/shared/lib';
import { openAudio } from '@/shared/lib/audio';
import { SESSION_FEATURES } from '../lib/constants';
import { createLearnSession } from '../model/session';
import { createSummaryModel } from '../model/summary';
import { createWordsNow } from '../model/words-now';
import type { SummaryModel } from '../model/summary';
import type { LearnSession, SentenceKit, WordKit } from '../model/session';
import { forecastBeforeOf } from '../lib/summary';
import { askForSoundsWhenReady, askWhenTurnedOn, saveData } from '../lib/ask-for-sounds';
import { silentAudio, voiceAudio } from '../lib/audio';
import { heldNow } from '../lib/held-words';
import { prefetchWordsWhenReady } from '../lib/prefetch-words';
import { loadStylesheet } from '@/shared/ui/stylesheet';
import strokeStyles from '@/shared/ui/strokes.css?url';
import type { StrokeChunk } from '@/shared/ui/strokes';
import type * as SentencesUi from './session-sentences';
import type * as TestResult from './session-test-result';
import type * as Words from './session-words';
import { loadSentencesUi } from './sentences-loader';
import sessionStyles from './session.css?url';

export { SessionScreen } from './session-screen';
// The end of a session is reached only through a session, so its screen travels with this chunk;
// so does the end of a reading session.
export { SummaryScreen } from './summary-screen';
export { ReadingEndScreen } from './session-reading';

/**
 * The screen a placement test ends on, a chunk of its own, which `loadTestRuntime` has in hand before
 * a test starts. It is imported here and not in the loader, so that what the two share stays in this
 * chunk.
 */
export function loadTestResult(): Promise<typeof TestResult> {
  return import('./session-test-result');
}

/** What only a word session needs (P13 plan, D11), a chunk of its own for the same reason. */
export async function loadWords(): Promise<typeof Words> {
  words = await import('./session-words');
  return words;
}

let words: typeof Words | null = null;

/**
 * The screen a word session ends on, of the chunk `session-words`; null before `openWords` or the
 * prefetch has brought it, so never at the end of a word session.
 */
export function wordsEndScreen(): typeof Words.WordsEndScreen | null {
  return words?.WordsEndScreen ?? null;
}

/**
 * The styles of the session's tasks and of the strokes a transfer draws; the loader waits for them
 * before the session is shown.
 */
export async function loadSessionStyles(): Promise<void> {
  await Promise.all([loadStylesheet(sessionStyles), loadStylesheet(strokeStyles)]);
}

let watchingWords = false;

/**
 * Fetches the word chunks of the tracks with an introduced kana ahead of time when the learn store is
 * ready (P9 plan, D20). It comes with the session runtime, so none of it is in the first load; a
 * second call does nothing.
 */
export function prefetchWords(): void {
  if (watchingWords) return;
  watchingWords = true;
  prefetchWordsWhenReady({
    ready: learnReady,
    view: learnView,
    // The content slice is a chunk of its own, which the kana details share.
    prefetch: (track) => import('@/entities/prompt').then((prompt) => prompt.prefetchWords(track)),
  });
}

let watchingSwitch = false;

/**
 * Asks for the sounds the next session can play, in the voice of the settings: after the runtime, at
 * the start of a session, which can come before the idle time, and, from the first of those calls,
 * whenever the switch is turned on.
 */
export function askForSounds(): void {
  if (!watchingSwitch) {
    watchingSwitch = true;
    askWhenTurnedOn(soundOn, askForSounds);
  }
  askForSoundsWhenReady({
    ready: learnReady,
    view: learnView,
    track: learnTrack,
    voice: learnVoice,
    soundOn,
    now: () => defaultClock.now(),
    saveData,
    loadSounds,
  });
}

/**
 * The items of the word chunk of `track`; a chunk that fails to load gives a session without words,
 * never a blocked start (P9 plan, D20). The content slice is a chunk of its own.
 */
function loadWordItems(track: Track): Promise<readonly WordItem[]> {
  return import('@/entities/prompt')
    .then((prompt) => prompt.loadWordItems(track))
    .catch((): readonly WordItem[] => []);
}

/** The set of words; null when it fails to load: nothing is then held back (P13 plan, D9). */
function loadSet(): Promise<WordSet | null> {
  return import('@/entities/prompt')
    .then((prompt) => prompt.loadWordSet())
    .then(
      (loaded) => loaded.set,
      () => null,
    );
}

/**
 * Opens a learning session of `track` on the session plan of the model (P9 plan, D21), once the
 * track's word chunk is in: each item is read with `wordEntry` here, once, and one that is no word
 * of the track is dropped (D20). The words it leaves to the word session are worked out now, once.
 */
export async function openSession(track: Track): Promise<LearnSession> {
  askForSounds();
  const [items, origins, set] = await Promise.all([
    loadWordItems(track),
    loadOrigins(track),
    loadSet(),
  ]);
  return sessionOf(track, items, origins, heldNow(set));
}

/**
 * The origin kanji of a katakana track's transfers (D27); none for hiragana, and none when the chunk
 * fails to load: a transfer then shows the pair alone.
 */
function loadOrigins(track: Track): Promise<Origins> {
  if (track !== 'katakana') return Promise.resolve(NO_ORIGINS);
  return Promise.all([
    import('@/entities/prompt').then((prompt) => prompt.loadOrigins()),
    import('../lib/origins'),
  ]).then(
    ([origins, { originOf }]) => ({ origins, originOf }),
    () => NO_ORIGINS,
  );
}

type Origins = {
  readonly origins: StrokeChunk;
  readonly originOf: (kana: string) => string | null;
};
const NO_ORIGINS: Origins = { origins: {}, originOf: () => null };

/**
 * The session core for a placement test of `track` (P11 plan, D6): no words and no origins, which a
 * test does not ask for, and no sound. The page calls `startTest` on it.
 */
export function openTest(track: Track): LearnSession {
  return coreOf(track, [], new Map(), NO_ORIGINS, new Set(), silentAudio);
}

/** A reading session to start: the page calls `session.startReading(words, sentences)`. */
export type Reading = {
  readonly session: LearnSession;
  readonly words: readonly WordEntry[];
  /** The kit of its sentences; null with none to read. */
  readonly sentences: SentenceKit | null;
};

/**
 * What the sentences of a reading need, their code with its strings and their data (P15 plan, D11);
 * null when one of them does not load: the reading then has words alone, and the next asks again.
 */
function loadReadingSentences(): Promise<
  readonly [ui: typeof SentencesUi, sentences: readonly Sentence[]] | null
> {
  return Promise.all([
    loadSentencesUi(),
    import('@/entities/prompt').then((prompt) => prompt.loadSentences()),
  ]).catch(() => null);
}

/** Fetches it ahead of time, once the home offers a reading; a failure is ignored. */
export async function prefetchReading(): Promise<void> {
  await loadReadingSentences();
}

/**
 * The session core for a reading session (P12 plan, D10) on the words of both tracks the learner can
 * read now, without those of the word session (P13 plan, D9), and on the open sentences not read yet
 * (P15 plan, D11). A track whose words do not load is left out; null when there is no word to read.
 */
export async function openReading(): Promise<Reading | null> {
  const view = learnView.peek();
  if (view === null) return null;
  askForSounds();
  const tracks = (['hiragana', 'katakana'] as const).filter((track) => view.introduced[track] > 0);
  const [found, set, ofSentences] = await Promise.all([
    import('@/entities/prompt')
      .then((prompt) =>
        Promise.all(
          tracks.map((track) =>
            prompt.loadWordIndex(track).then(
              (index) => prompt.readableWords(index, view.stats),
              () => [],
            ),
          ),
        ),
      )
      .catch(() => []),
    loadSet(),
    loadReadingSentences(),
  ]);
  const held = heldNow(set);
  const readable = found.flat().filter((word) => !held.has(word.text));
  if (readable.length === 0) return null;
  const words = readable.map((word) => word.entry);
  // A word is of one script, so its text names it in both tracks.
  const items = new Map(readable.map((word) => [word.text, word]));
  // Picked last: a reading that does not start must not start the list of those read over.
  let sentences: SentenceKit | null = null;
  if (ofSentences !== null) {
    const [ui, rows] = ofSentences;
    sentences = ui.openSentenceKit(rows, liveModelState(), defaultClock.now());
  }
  return { session: coreOf(learnTrack.peek(), words, items), words, sentences };
}

/** A word session to start: the page calls `session.startWords(kit)`. */
export type WordSession = { readonly session: LearnSession; readonly kit: WordKit };

/**
 * The session core for a word session (P13 plan, D11), once its chunk, the set and the word chunks
 * are in: those of the tracks with a kana introduced, as no other word can be asked. A word of the
 * set is reported by its item there. Null when one of them fails to load.
 */
export async function openWords(): Promise<WordSession | null> {
  const view = learnView.peek();
  if (view === null) return null;
  askForSounds();
  const track = learnTrack.peek();
  const tracks = (['hiragana', 'katakana'] as const).filter((each) => view.introduced[each] > 0);
  // The slice by `then`, as everywhere here: the bundler sees which exports are used, and the rest
  // stays out of the chunk that the home loads too.
  const loading = Promise.all([
    loadWords(),
    import('@/entities/prompt').then((prompt) => prompt.loadWordSet()),
    import('@/entities/prompt').then((prompt) =>
      Promise.all(tracks.map((each) => prompt.loadWordItems(each))),
    ),
  ]);
  const loaded = await loading.catch(() => null);
  if (loaded === null) return null;
  const [{ createWordKit }, set, items] = loaded;
  const byText = new Map(items.flat().map((item) => [item.text, item]));
  const { tz } = wordClock(defaultClock.now());
  return {
    session: coreOf(track, [], byText),
    kit: createWordKit({ loaded: set, track, rng: defaultRng, tz }),
  };
}

/**
 * A learning session of `track` with the items of its word chunk, its origin kanji and the words it
 * leaves to the word session.
 */
export function sessionOf(
  track: Track,
  items: readonly WordItem[],
  origins: Origins = NO_ORIGINS,
  held?: ReadonlySet<string>,
): LearnSession {
  const words: WordEntry[] = [];
  const byText = new Map<string, WordItem>();
  for (const item of items) {
    const entry = wordEntry(item.text);
    if (entry === null || entry.track !== track) continue;
    words.push(entry);
    byText.set(item.text, item);
  }
  return coreOf(track, words, byText, origins, held);
}

/** The session core on the app's store, clock and settings; it keeps the voice it is opened with. */
function coreOf(
  track: Track,
  words: readonly WordEntry[],
  items: ReadonlyMap<string, WordItem>,
  origins: Origins = NO_ORIGINS,
  held: ReadonlySet<string> = new Set(),
  audio: AudioProvider = voiceAudio(learnVoice.peek()),
): LearnSession {
  return createLearnSession({
    track,
    words,
    held,
    items,
    ...origins,
    features: SESSION_FEATURES,
    forecastBefore: () => forecastBeforeOf(insights.value, learnVersion.value, track),
    store: {
      view: learnView,
      liveModelState,
      stats: logStats,
      startSession,
      startWords,
      endSession,
      introduce,
      recordAnswer,
      recordTokens,
      recordMeaning,
    },
    clock: defaultClock,
    scheduler: defaultScheduler,
    rng: defaultRng,
    audio,
    soundOn,
    setSound: (on) => {
      setSoundOn(on);
      if (on) openAudio();
    },
    strictness: () => learnStrictness.value,
  });
}

/** The page model of the summary of `session`: the forecast change, the actions and the words. */
export function openSummaryModel(session: LearnSession): SummaryModel {
  return createSummaryModel({
    track: session.track,
    before: session.forecastBefore,
    version: learnVersion,
    insights,
    requestInsights,
    reasonAt,
    clock: defaultClock,
    // As the home counts them, so the numbers equal the tasks of the word session.
    words: createWordsNow({
      load: () =>
        import('@/entities/prompt')
          .then((prompt) => prompt.loadWordSet())
          .then((loaded) => loaded.set),
      view: learnView,
      track: learnTrack,
      ready: learnReady,
      state: liveModelState,
      clock: () => wordClock(defaultClock.now()),
    }),
  });
}
