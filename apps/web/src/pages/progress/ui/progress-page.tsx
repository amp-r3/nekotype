import './stats.css';
import type { ComponentType, JSX } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { Button, Notice } from '@/shared/ui';
import { EmptyState } from '@/shared/ui/empty-state';
import { defaultClock, navigate } from '@/shared/lib';
import { learnTrack } from '@/entities/settings';
import type { LearnTrack } from '@/entities/settings';
import {
  initLearn,
  learnStatus,
  learnView,
  liveModelState,
  localDay,
  retryLearn,
  takeWordListRequest,
  wordClock,
  wordListRequest,
} from '@/entities/learn';
import { LearningSection } from './learning-section';
import { TrackSwitch } from './track-switch';
import { TestEntry } from './test-entry';
import { KanaTable } from '@/widgets/kana-table';
import type { WordListProps } from './word-list';
import type * as WordSetChunk from './word-set';
import { rememberedTrack, rememberTrack } from '../model/memory';

/**
 * The words by row are a chunk of their own: the model they read is not for a route chunk. A failed
 * load leaves the list out until the next visit.
 */
function useWordList(): ComponentType<WordListProps> | null {
  const [list, setList] = useState<{ readonly List: ComponentType<WordListProps> } | null>(null);
  useEffect(() => {
    void import('./word-list').then(
      ({ WordList }) => {
        setList({ List: WordList });
      },
      () => undefined,
    );
  }, []);
  return list?.List ?? null;
}

type WordSetSection =
  | {
      readonly Section: typeof WordSetChunk.WordSetSection;
      readonly data: WordSetChunk.WordSetData;
    }
  | 'failed'
  | null;

/**
 * The words in kana: a chunk with the set and the words of both tracks, so that a change of the track
 * waits for nothing. A failed load leaves the section out until the next visit.
 */
function useWordSet(): WordSetSection {
  const [section, setSection] = useState<WordSetSection>(null);
  useEffect(() => {
    void import('./word-set')
      .then(async ({ WordSetSection, loadWordSetData }) => {
        setSection({ Section: WordSetSection, data: await loadWordSetData() });
      })
      .catch(() => {
        setSection('failed');
      });
  }, []);
  return section;
}

// Progress: the kana table of the shown track, the words in kana, the statistics, then the words by
// row (design decisions 130, 137, 146, 202, 216, 239).
export function ProgressPage(): JSX.Element {
  useEffect(() => {
    void initLearn();
  }, []);

  // `and N more` asks for the words of a track (P12 plan, D9): the page shows it and takes the
  // request, and the list's heading takes the focus once the words are there.
  const [asked] = useState(() => wordListRequest.peek());
  const [focusList, setFocusList] = useState(asked !== null);
  useEffect(() => {
    if (asked !== null) rememberTrack(learnTrack.value, asked);
    takeWordListRequest();
  }, [asked]);
  const listFocused = useCallback(() => {
    setFocusList(false);
  }, []);
  const WordList = useWordList();
  const wordSet = useWordSet();

  // The switch only chooses what this page shows and never writes the learning track of `/` (P8
  // plan, Q4). The page starts at the track it was left on, while `/` has the same track, else at
  // that one.
  const [track, setTrack] = useState<LearnTrack>(
    () => asked ?? rememberedTrack(learnTrack.value) ?? learnTrack.value,
  );
  const status = learnStatus.value;
  const view = learnView.value;
  const has = view !== null && (view.stats.days.size > 0 || view.stats.started > 0);
  const answered = view !== null && view.stats.days.size > 0;
  // What follows the table waits for the section above it, so that nothing jumps.
  const settled = !answered || wordSet !== null;
  const state = liveModelState();

  return (
    <section className="max-w-layout-max mx-auto flex w-full flex-col gap-8 sm:gap-12">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <h1 className="text-ui-title text-fur">{t('page.progress')}</h1>
        <TrackSwitch
          value={track}
          onChange={(next) => {
            setFocusList(false);
            rememberTrack(learnTrack.value, next);
            setTrack(next);
          }}
        />
      </div>
      {status === 'loading' && <Notice loading>{t('route.loading')}</Notice>}
      {status === 'error' && (
        <Notice
          tone="miss"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void retryLearn();
              }}
            >
              {t('learn.retry')}
            </Button>
          }
        >
          {t('learn.loadError')}
        </Notice>
      )}
      {status === 'ready' && view !== null && (
        <>
          <div className="flex flex-col gap-8">
            <KanaTable view={view} track={track} now={defaultClock.now()} />
            <TestEntry view={view} track={track} />
          </div>
          {settled && (
            <>
              {answered && wordSet !== null && wordSet !== 'failed' && state !== null && (
                <wordSet.Section
                  data={wordSet.data}
                  state={state}
                  stats={view.stats}
                  clock={wordClock(defaultClock.now())}
                  track={track}
                />
              )}
              {has ? (
                <LearningSection view={view} today={localDay(defaultClock.now())} track={track} />
              ) : (
                <EmptyState
                  title={t('stats.empty.title')}
                  text={t('stats.empty.text')}
                  action={
                    <Button
                      variant="primary"
                      onClick={() => {
                        navigate('/');
                      }}
                    >
                      {t('stats.empty.action')}
                    </Button>
                  }
                />
              )}
              {WordList !== null && (
                <WordList
                  stats={view.stats}
                  track={track}
                  focus={focusList}
                  onFocused={listFocused}
                />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
