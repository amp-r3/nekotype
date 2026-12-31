import type { JSX } from 'preact';
import { t } from '@/shared/i18n';
import { SoundIcon, SoundOffIcon } from '@/shared/ui/icons';
import { soundOn } from '@/entities/settings';

/**
 * The switch of the sound in the session line (learning-sound.md, "The controls in a session"): a
 * speaker without a word. Its state in words shows under the pointer and with the focus of the
 * keyboard; a screen reader hears the switch itself.
 */
export function SoundSwitch({ onToggle }: { readonly onToggle: () => void }): JSX.Element {
  const on = soundOn.value;
  const Sign = on ? SoundIcon : SoundOffIcon;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={t('session.sound')}
      className="nk-sound"
      onClick={onToggle}
    >
      <Sign size={20} />
      <span className="nk-sound__tip text-ui-caption" aria-hidden="true">
        {t(on ? 'session.sound.on' : 'session.sound.off')}
      </span>
    </button>
  );
}
