import type { LearnKanaKey } from '@nekotype/shared/types';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { openAudio } from '@/shared/lib/audio';
import { Button } from '@/shared/ui';
import { SoundIcon } from '@/shared/ui/icons';
import { loadSounds } from '@/entities/prompt';
import type { Sounds } from '@/entities/prompt';
import { learnVoice } from '@/entities/settings';

export type KanaListenProps = {
  readonly kanaKey: LearnKanaKey;
  readonly open: boolean;
};

/**
 * `listen` of the kana details (learning-sound.md, "The kana details"): the sound loads when the
 * dialog opens, and the button is disabled until it is in; after a failure the next opening asks
 * again. It plays also while the switch of the sound is off, because the learner asks for it.
 */
export function KanaListen({ kanaKey, open }: KanaListenProps): JSX.Element {
  // The voice the dialog was opened with is in here, so a press plays at once.
  const [sounds, setSounds] = useState<Sounds | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    let asked: Sounds | null = null;
    void loadSounds(learnVoice.peek()).then(
      async (loaded) => {
        asked = loaded;
        await loaded.load([kanaKey]);
        if (current) setSounds(loaded.has(kanaKey) ? loaded : null);
      },
      () => undefined,
    );
    return () => {
      current = false;
      asked?.stop();
      setSounds(null);
    };
  }, [open, kanaKey]);

  return (
    <Button
      size="sm"
      disabled={sounds === null}
      onClick={() => {
        openAudio();
        // The audio may start to run a moment after the press.
        sounds?.play(kanaKey, () => true);
      }}
    >
      <SoundIcon />
      {t('details.listen')}
    </Button>
  );
}
