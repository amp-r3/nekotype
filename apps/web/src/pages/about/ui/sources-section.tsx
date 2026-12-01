import type { JSX } from 'preact';
import { t } from '@/shared/i18n';
import { LINK } from './link-class';

// Data, not translated: the source, its licence and its author.
const KANJIVG = 'KanjiVG';
const CC_BY_SA_3 = 'CC BY-SA 3.0';
const KANJIVG_AUTHOR = 'Ulrich Apel';

/**
 * The sources of the shipped data (design decision 175): a row comes with the first screen that
 * shows its data. KanjiVG came with the stroke order; JMdict comes with the words.
 */
export function SourcesSection(): JSX.Element {
  return (
    <section aria-labelledby="about-sources" className="flex max-w-[720px] flex-col gap-4">
      <h2 id="about-sources" className="text-ui-heading text-fur">
        {t('about.sources.title')}
      </h2>
      <ul className="flex flex-col">
        <li className="border-line flex flex-col gap-1 border-t py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <span className="text-ui-label text-fur">{KANJIVG}</span>
            <a
              className={`${LINK} text-ui-label`}
              href="https://creativecommons.org/licenses/by-sa/3.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {CC_BY_SA_3}
            </a>
          </div>
          <div className="text-ui-caption text-fur-dim">
            {KANJIVG_AUTHOR} · {t('about.sources.kanjivg')}
          </div>
        </li>
      </ul>
    </section>
  );
}
