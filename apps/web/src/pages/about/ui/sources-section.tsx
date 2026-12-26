import type { JSX } from 'preact';
import { t } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { LINK } from './link-class';

type Source = {
  // Data, not translated but for the lists: the source, its licence and its author.
  readonly name: string;
  readonly licence: string;
  /** Null for a licence without a version, which has no text to link. */
  readonly href: string | null;
  readonly author: string;
  /** What the application shows of it. */
  readonly what: TranslationKey;
};

function sources(): readonly Source[] {
  return [
    {
      name: 'JMdict',
      licence: 'CC BY-SA 4.0',
      href: 'https://creativecommons.org/licenses/by-sa/4.0/',
      author: 'Electronic Dictionary Research and Development Group (EDRDG)',
      what: 'about.sources.jmdict',
    },
    {
      name: t('about.sources.lists'),
      licence: t('about.sources.listsLicence'),
      href: null,
      author: 'Jonathan Waller',
      what: 'about.sources.listsBy',
    },
    {
      name: 'yomitan-jlpt-vocab',
      licence: 'CC BY-SA 4.0',
      href: 'https://creativecommons.org/licenses/by-sa/4.0/',
      author: 'stephenmk',
      what: 'about.sources.mapping',
    },
    {
      name: 'KanjiVG',
      licence: 'CC BY-SA 3.0',
      href: 'https://creativecommons.org/licenses/by-sa/3.0/',
      author: 'Ulrich Apel',
      what: 'about.sources.kanjivg',
    },
    {
      name: 'Tatoeba',
      licence: 'CC BY 2.0 FR',
      href: 'https://creativecommons.org/licenses/by/2.0/fr/',
      author: t('about.sources.tatoebaAuthors'),
      what: 'about.sources.tatoeba',
    },
  ];
}

/**
 * The sources of the shipped data (design decision 175): a row comes with the first screen that
 * shows its data. KanjiVG came with the stroke order, JMdict with the words. Tatoeba's credit per sentence is
 * `SentenceCredits`, out before the first sentence is shown (design decision 254).
 */
export function SourcesSection(): JSX.Element {
  return (
    <section aria-labelledby="about-sources" className="flex max-w-[720px] flex-col gap-4">
      <h2 id="about-sources" className="text-ui-heading text-fur">
        {t('about.sources.title')}
      </h2>
      <ul className="flex flex-col">
        {sources().map((source) => (
          <li key={source.name} className="border-line flex flex-col gap-1 border-t py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6">
              <span className="text-ui-label text-fur">{source.name}</span>
              {source.href === null ? (
                <span className="text-ui-label text-fur-dim">{source.licence}</span>
              ) : (
                <a
                  className={`${LINK} text-ui-label`}
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {source.licence}
                </a>
              )}
            </div>
            <div className="text-ui-caption text-fur-dim">
              {source.author} · {t(source.what)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
