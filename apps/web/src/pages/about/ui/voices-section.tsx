import type { JSX } from 'preact';
import { t } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { LINK } from './link-class';
import { Row } from './row';

type Model = {
  // Data, not translated: the model and its licence.
  readonly name: string;
  readonly href: string;
  readonly licence: string;
  readonly did: TranslationKey;
};

const MODELS: readonly Model[] = [
  {
    name: 'Irodori-TTS',
    href: 'https://huggingface.co/Aratako/Irodori-TTS-v4-Small',
    licence: 'MIT',
    did: 'about.voices.design',
  },
  {
    name: 'Qwen3-TTS',
    href: 'https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base',
    licence: 'Apache-2.0',
    did: 'about.voices.reading',
  },
];

const CC0 = 'CC0 1.0';

/** Where the voices come from and whose the sounds are (ADR 140; P10 plan, D16). */
export function VoicesSection(): JSX.Element {
  return (
    <section aria-labelledby="about-voices" className="flex max-w-[720px] flex-col gap-4">
      <h2 id="about-voices" className="text-ui-heading text-fur">
        {t('about.voices.title')}
      </h2>
      <p className="text-ui-body text-fur-dim max-w-[62ch]">{t('about.voices.text')}</p>
      <ul className="flex flex-col">
        {MODELS.map((model) => (
          <Row
            key={model.name}
            name={
              <a
                className={`${LINK} text-ui-label`}
                href={model.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {model.name}
              </a>
            }
            aside={<span className="text-ui-label text-fur-dim">{model.licence}</span>}
          >
            {t(model.did)}
          </Row>
        ))}
        <Row
          name={<span className="text-ui-label text-fur">{t('about.voices.sounds')}</span>}
          aside={
            <a
              className={`${LINK} text-ui-label`}
              href="https://creativecommons.org/publicdomain/zero/1.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {CC0}
            </a>
          }
        >
          {t('about.voices.free')}
        </Row>
      </ul>
    </section>
  );
}
