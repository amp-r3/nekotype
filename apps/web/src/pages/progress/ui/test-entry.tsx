import type { JSX } from 'preact';
import type { LearnView } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { navigate } from '@/shared/lib';
import { headOfRow, keysOfTrack, requestPlacement } from '@/entities/learn';
import type { RowId } from '@/entities/learn';

/** The test runs where sessions run: the request waits for `/` (P11 plan, D7). */
function start(track: Track, from?: RowId): void {
  requestPlacement(track, from);
  navigate('/');
}

/** `the h row`, `the vowels`: the row the last test stopped at. */
function stoppedAt(row: RowId): string {
  const head = headOfRow(row);
  return head === '' ? t('stats.test.atVowels') : t('stats.test.atRow', { head });
}

// The entry to the placement test under the table of the shown track (design decision 180): the
// test while a kana is not introduced, and after a test that stopped early the rows it did not
// check, with `continue` leading. Nothing once every kana of the track is introduced.
export function TestEntry({
  view,
  track,
}: {
  readonly view: LearnView;
  readonly track: Track;
}): JSX.Element | null {
  if (view.introduced[track] >= keysOfTrack(track).length) return null;
  const from = view.continueFrom[track];
  const last = view.stats.testedTo[track];
  const stopped = from !== null && last !== null;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
      data-testid="test-entry"
    >
      <p className="text-ui-body text-fur-dim max-w-[60ch]">
        {stopped
          ? t('stats.test.stopped', { at: stoppedAt(last), head: headOfRow(from) })
          : t('stats.test.about')}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {stopped && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              start(track, from);
            }}
          >
            {t('stats.test.continue', { head: headOfRow(from) })}
          </Button>
        )}
        <Button
          variant={stopped ? 'text' : 'secondary'}
          size="sm"
          onClick={() => {
            start(track);
          }}
        >
          {t('stats.test.take')}
        </Button>
      </div>
    </div>
  );
}
