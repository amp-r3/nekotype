import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { WORDS_START } from '@nekotype/model';
import type { LearnView } from '@nekotype/model';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { readableWords } from '@/entities/prompt';
import { heldNow } from '../../../lib/held-words';
import { loadSessionRuntime } from '../../../session-loader';
import { useWordIndex, useWordSet } from '../../use-word-index';

// `read` (P12 plan, D10; design decisions 198, 255). The home mounts it only with nothing to do, so
// only then is the index of each track with a kana introduced loaded. It is offered from
// `WORDS_START` readable words of both tracks, without those the reading leaves to the word session
// (P13 plan, D9); until the words are in, nothing stands in its place. Once it stands, what the
// sentences of the reading need is fetched, so that the button opens at once (P15 plan, D15).
export function ReadOffer({
  view,
  onRead,
}: {
  readonly view: LearnView;
  readonly onRead: () => void;
}): JSX.Element | null {
  const hiragana = useWordIndex(view.introduced.hiragana > 0 ? 'hiragana' : null);
  const katakana = useWordIndex(view.introduced.katakana > 0 ? 'katakana' : null);
  const set = useWordSet();
  const count = useMemo(() => {
    if (set === undefined) return 0;
    const held = heldNow(set);
    return [hiragana, katakana]
      .flatMap((index) => (index === null ? [] : readableWords(index, view.stats)))
      .filter((word) => !held.has(word.text)).length;
  }, [hiragana, katakana, set, view]);
  const offered = count >= WORDS_START;
  useEffect(() => {
    if (offered) void loadSessionRuntime().then((runtime) => runtime?.prefetchReading());
  }, [offered]);
  if (!offered) return null;
  return (
    <Button variant="secondary" size="lg" onClick={onRead}>
      {t('home.read')}
    </Button>
  );
}
