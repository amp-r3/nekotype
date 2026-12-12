import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { WORDS_START } from '@nekotype/model';
import type { LearnView } from '@nekotype/model';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { readableWords } from '@/entities/prompt';
import { useWordIndex } from '../../use-word-index';

// `read words` (P12 plan, D10; design decision 198). The home mounts it only with nothing to do, so
// only then is the index of each track with a kana introduced loaded. It is offered from
// `WORDS_START` readable words of both tracks; until the words are in, nothing stands in its place.
export function ReadOffer({
  view,
  onRead,
}: {
  readonly view: LearnView;
  readonly onRead: () => void;
}): JSX.Element | null {
  const hiragana = useWordIndex(view.introduced.hiragana > 0 ? 'hiragana' : null);
  const katakana = useWordIndex(view.introduced.katakana > 0 ? 'katakana' : null);
  const count = useMemo(
    () =>
      [hiragana, katakana].reduce(
        (sum, index) => sum + (index === null ? 0 : readableWords(index, view.stats).length),
        0,
      ),
    [hiragana, katakana, view],
  );
  if (count < WORDS_START) return null;
  return (
    <Button variant="secondary" size="lg" onClick={onRead}>
      {t('home.read')}
    </Button>
  );
}
