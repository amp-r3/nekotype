import type { ComponentChildren } from 'preact';
import { t } from '@/shared/i18n';
import { displayRomaji } from '@/entities/learn';
import type { KanaPartsItem } from '@/shared/ui/kana-parts';
import { KanaParts } from '@/shared/ui/kana-parts';
import type { ListenAgainProps } from '@/shared/ui/listen-again';
import { Strokes } from '@/shared/ui/strokes';
import type { TaskView } from '../model/session';

// The stages of the kinds that show the parts of a kana (design decisions 169, 170): the
// introductions of a build and of a transfer, and a build being typed or answered.

type Introduction = Extract<TaskView, { kind: 'introduction' }>;
type Build = Extract<TaskView, { kind: 'build' }>;

/** The parts, each `+` another, as a build draws them. */
function joined(parts: readonly string[], tone: 'dim' | 'q'): KanaPartsItem[] {
  return parts.flatMap((kana, i): KanaPartsItem[] =>
    i === 0 ? [{ kana, tone }] : [{ op: '+' }, { kana, tone }],
  );
}

/** A build's introduction, `か + ゛ → が`, or a transfer's: the origin kanji, `→`, the hiragana, the katakana. */
export function introductionStage(task: Introduction, listen: ListenAgainProps): ComponentChildren {
  const { via } = task;
  if (via === null) return undefined;
  if (via.kind === 'build') {
    return (
      <KanaParts
        ghost={task.romaji}
        listen={listen}
        items={[...joined(via.parts, 'dim'), { op: '→' }, { kana: task.kana, tone: 'new' }]}
      />
    );
  }
  const { origin } = via;
  // Without the chunk, or for a kana with no origin of its own, the pair stands alone.
  const start: KanaPartsItem[] =
    origin === null
      ? []
      : [
          {
            node: (
              <>
                <Strokes glyphs={[origin.glyph]} size="origin" label={origin.kanji} />
                <span className="text-ui-caption">
                  {t('session.from', { kanji: origin.kanji })}
                </span>
              </>
            ),
          },
          { op: '→' },
        ];
  return (
    <KanaParts
      ghost={task.romaji}
      listen={listen}
      items={[...start, { kana: via.from, tone: 'dim' }, { kana: task.kana, tone: 'new' }]}
    />
  );
}

/** A build: the parts with the caret; once answered `→` the kana and its reading. */
export function buildStage(task: Build, built: boolean): ComponentChildren {
  if (!built) return <KanaParts typing items={joined(task.parts, 'q')} />;
  return (
    <KanaParts
      reading={displayRomaji(task.key)}
      items={[...joined(task.parts, 'dim'), { op: '→' }, { kana: task.kana, tone: 'new' }]}
    />
  );
}
