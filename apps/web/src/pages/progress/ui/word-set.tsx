import './word-list.css';
import type { LogStats, ModelState, SetWord, WordClock, WordSet } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import type { ComponentChildren, JSX } from 'preact';
import { useId, useState } from 'preact/hooks';
import { locale, t, tParts } from '@/shared/i18n';
import { Parts } from '@/shared/ui';
import { CheckTicks } from '@/shared/ui/check-ticks';
import { Stat } from '@/shared/ui/stat';
import { WordTiles } from '@/shared/ui/word-tiles';
import { loadWordIndex, loadWordSet, wordTile } from '@/entities/prompt';
import type { IndexedWord } from '@/entities/prompt';
import { openWordCard } from '@/features/word-card';
import { wordStates } from '../lib/word-states';
import type { StateWord, WordStates } from '../lib/word-states';
import { rememberedSetFolds, rememberSetFold } from '../model/memory';
import type { SetRow } from '../model/memory';
import { DimWords } from './dim-words';

const TRACKS: readonly Track[] = ['hiragana', 'katakana'];
const MONO = 'text-mono-romaji text-fur font-mono';

/** A word of the set with what a tile and the card need: its item in the index of its track. */
type Word = IndexedWord & { readonly of: SetWord };

export type WordSetData = {
  readonly set: WordSet;
  /** The words of each track under their main spelling, in table order. */
  readonly words: Readonly<Record<Track, readonly Word[]>>;
};

/** The set and the words of both tracks; rejects when a chunk cannot be loaded. */
export async function loadWordSetData(): Promise<WordSetData> {
  const [{ set }, ...indexes] = await Promise.all([
    loadWordSet(),
    ...TRACKS.map((track) => loadWordIndex(track)),
  ]);
  const byText = new Map(indexes.flatMap((index) => index.words).map((word) => [word.text, word]));
  const words: Record<Track, Word[]> = { hiragana: [], katakana: [] };
  for (const of of set.words) {
    const word = byText.get(of.entry.text);
    if (word !== undefined) words[of.entry.track].push({ ...word, of });
  }
  return { set, words };
}

/** What a tile says under the meaning, when there is something to say (design decision 240). */
function noteOf({ state, due }: StateWord<Word>): ComponentChildren {
  if (state.phase === 'known') return t('stats.set.known');
  if (state.phase === 'learning') {
    const label = t('stats.set.checks', { count: state.right });
    return <CheckTicks done={state.right} label={label} />;
  }
  return due ? t('stats.set.due') : undefined;
}

function openWord(word: IndexedWord): void {
  openWordCard(word);
}

function Tiles({ words }: { readonly words: readonly (Word & { note?: ComponentChildren })[] }) {
  return (
    <WordTiles
      words={words.map((word) => wordTile(word, locale.value))}
      onOpen={openWord}
      column="page"
    />
  );
}

const withNotes = (words: readonly StateWord<Word>[]) =>
  words.map((placed) => ({ ...placed.word, note: noteOf(placed) }));

function Body({ row, states }: { readonly row: SetRow; readonly states: WordStates<Word> }) {
  if (row === 'learning') return <Tiles words={withNotes(states.learning)} />;
  if (row === 'learned') {
    return (
      <>
        {states.learned.length > 0 && <Tiles words={withNotes(states.learned)} />}
        {states.mastered.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-ui-caption text-fur-dim">{t('stats.set.mastered')}</p>
            <Tiles words={withNotes(states.mastered)} />
          </div>
        )}
      </>
    );
  }
  return (
    <>
      {states.readable.length > 0 && <Tiles words={states.readable} />}
      {states.unreadable.length > 0 && (
        <DimWords caption={t('stats.words.need')} words={states.unreadable} />
      )}
    </>
  );
}

function Row({
  row,
  count,
  mastered,
  open,
  onToggle,
  states,
}: {
  readonly row: SetRow;
  readonly count: number;
  readonly mastered: number;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly states: WordStates<Word>;
}): JSX.Element {
  const bodyId = useId();
  return (
    <div className="border-line border-b" data-testid="word-state" data-row={row}>
      <h3>
        <button
          type="button"
          className="nk-wl__btn nk-wl__btn--state"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={onToggle}
        >
          <span className="nk-wl__chev" aria-hidden="true" />
          <span className="text-ui-label text-fur">{t(`stats.set.${row}`)}</span>{' '}
          <span className="text-ui-label text-fur-dim">
            {mastered > 0 && (
              <Parts
                parts={tParts('stats.set.masteredCount', { count: mastered })}
                valueClass={MONO}
              />
            )}
          </span>{' '}
          <span className={MONO}>{count}</span>
        </button>
      </h3>
      {/* A folded row renders none of its words. */}
      {open && (
        <div id={bodyId} className="flex flex-col gap-4 pt-2 pb-6">
          <Body row={row} states={states} />
        </div>
      )}
    </div>
  );
}

/**
 * The words of the set of the shown track by state, with the number learned out of them and out of
 * both tracks (design decisions 238–240). `state` is the fold's live one, read at each render.
 */
export function WordSetSection({
  data,
  state,
  stats,
  clock,
  track,
}: {
  readonly data: WordSetData;
  readonly state: ModelState;
  readonly stats: LogStats;
  readonly clock: WordClock;
  readonly track: Track;
}): JSX.Element {
  const titleId = useId();
  const [folds, setFolds] = useState(rememberedSetFolds);
  const words = data.words[track];
  const states = wordStates(words, state, stats, clock);
  const learned = data.set.words.filter(({ key }) => state.words.get(key)?.phase === 'learned');
  const counts: readonly (readonly [SetRow, number])[] = [
    ['learning', states.learning.length],
    ['learned', states.learned.length + states.mastered.length],
    ['todo', states.readable.length + states.unreadable.length],
  ];

  return (
    <section
      className="flex min-w-0 flex-col gap-4"
      aria-labelledby={titleId}
      data-testid="word-set"
    >
      <h2 id={titleId} className="text-ui-heading text-fur">
        {t('stats.set.title')}
      </h2>
      <p className="text-ui-body text-fur-dim -mt-3">{t('stats.set.about')}</p>
      <div className="flex flex-wrap items-baseline-last gap-x-6 gap-y-1">
        <Stat
          label={t('stats.set.learnedTrack', { track: t(`learn.track.${track}`) })}
          value={states.learned.length + states.mastered.length}
          unit={t('stats.set.of', { total: words.length })}
          testId="stats-words-learned"
        />
        <p className="text-ui-label text-fur-dim">
          <Parts
            parts={tParts('stats.set.all', {
              learned: learned.length,
              total: data.set.words.length,
            })}
            valueClass="text-mono-romaji font-mono"
          />
        </p>
      </div>
      <div className="border-line border-t">
        {counts
          .filter(([, count]) => count > 0)
          .map(([row, count]) => {
            const open = folds.get(row) ?? row === 'learning';
            return (
              <Row
                key={row}
                row={row}
                count={count}
                mastered={row === 'learned' ? states.mastered.length : 0}
                open={open}
                states={states}
                onToggle={() => {
                  rememberSetFold(row, !open);
                  setFolds(rememberedSetFolds());
                }}
              />
            );
          })}
      </div>
    </section>
  );
}
