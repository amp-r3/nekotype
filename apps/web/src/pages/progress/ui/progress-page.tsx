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
  localDay,
  retryLearn,
  takeWordListRequest,
  wordListRequest,
} from '@/entities/learn';
import { LearningSection } from './learning-section';
import { TrackSwitch } from './track-switch';
import { TestEntry } from './test-entry';
import { KanaTable } from '@/widgets/kana-table';
import type { WordListProps } from './word-list';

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

// Progress: the kana table of the shown track, its words, then the statistics (design decisions 130,
// 137, 146, 202).
export function ProgressPage(): JSX.Element {
  useEffect(() => {
    void initLearn();
  }, []);

  // `and N more` asks for the words of a track (P12 plan, D9): the page shows it and takes the
  // request, and the list's heading takes the focus once the words are there.
  const [asked] = useState(() => wordListRequest.peek());
  const [focusList, setFocusList] = useState(asked !== null);
  useEffect(() => {
    takeWordListRequest();
  }, []);
  const listFocused = useCallback(() => {
    setFocusList(false);
  }, []);
  const WordList = useWordList();

  // The switch only chooses what this page shows: it starts at the learning track of `/` and never
  // writes it (P8 plan, Q4).
  const [track, setTrack] = useState<LearnTrack>(asked ?? learnTrack.value);
  const status = learnStatus.value;
  const view = learnView.value;
  const has = view !== null && (view.stats.days.size > 0 || view.stats.started > 0);

  return (
    <section className="max-w-layout-max mx-auto flex w-full flex-col gap-8 sm:gap-12">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <h1 className="text-ui-title text-fur">{t('page.progress')}</h1>
        <TrackSwitch
          value={track}
          onChange={(next) => {
            setFocusList(false);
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
          {WordList !== null && (
            <WordList stats={view.stats} track={track} focus={focusList} onFocused={listFocused} />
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
        </>
      )}
    </section>
  );
}
