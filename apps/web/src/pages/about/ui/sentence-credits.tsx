import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Sentence } from '@/entities/prompt';
import { t } from '@/shared/i18n';
import { Button, Notice } from '@/shared/ui';
import { LINK } from './link-class';

/** ADR 066: the same at every width, so a turned phone keeps the reader's page. */
const PAGE_SIZE = 25;

type State = 'closed' | 'loading' | 'failed' | readonly Sentence[];

function Credit({ label, name }: { readonly label: string; readonly name: string }): JSX.Element {
  return (
    <span>
      {label} <span className="text-fur">{name}</span>
    </span>
  );
}

function Entry({ sentence }: { readonly sentence: Sentence }): JSX.Element {
  const { id, text, author, translators } = sentence;
  return (
    <li data-testid="credit-row" className="border-line flex flex-col gap-1 border-t py-3">
      <div className="flex items-baseline justify-between gap-x-6">
        <span lang="ja" className="font-jp text-jp-body text-fur">
          {text}
        </span>
        <a
          className={`${LINK} text-mono-small font-mono`}
          href={`https://tatoeba.org/sentences/show/${String(id)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {id}
        </a>
      </div>
      <div className="text-ui-caption text-fur-dim flex flex-wrap gap-x-4">
        <Credit label={t('about.credits.author')} name={author} />
        {translators.en !== undefined && (
          <Credit label={t('about.credits.english')} name={translators.en} />
        )}
        {translators.ru !== undefined && (
          <Credit label={t('about.credits.russian')} name={translators.ru} />
        )}
      </div>
    </li>
  );
}

/** The pager stands over the list, so its buttons stay in place while the page changes. */
function Pages({ sentences }: { readonly sentences: readonly Sentence[] }): JSX.Element {
  const [page, setPage] = useState(0);
  const from = page * PAGE_SIZE;
  const shown = sentences.slice(from, from + PAGE_SIZE);
  const to = from + shown.length;
  const range = useRef<HTMLSpanElement>(null);
  const last = Math.ceil(sentences.length / PAGE_SIZE) - 1;
  const atEnd = useRef(false);

  // The button that led to an end is disabled and would drop the focus: the range takes it, once it
  // names the new page. Not the other button, where the next `enter` would turn back.
  useEffect(() => {
    if (atEnd.current) range.current?.focus();
  }, [page]);

  const turn = (next: number): void => {
    atEnd.current = next === 0 || next === last;
    setPage(next);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span ref={range} tabIndex={-1} className="text-ui-label text-fur-dim rounded-xs">
          {t('about.credits.range', { from: from + 1, to, total: sentences.length })}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={page === 0}
            onClick={() => {
              turn(page - 1);
            }}
          >
            {t('about.credits.previous')}
          </Button>
          <Button
            size="sm"
            disabled={to >= sentences.length}
            onClick={() => {
              turn(page + 1);
            }}
          >
            {t('about.credits.next')}
          </Button>
        </div>
      </div>
      <ul className="flex flex-col">
        {shown.map((sentence) => (
          <Entry key={sentence.id} sentence={sentence} />
        ))}
      </ul>
    </>
  );
}

/**
 * The credit of every sentence of Tatoeba that is shipped (A19, design decision 254). The list is
 * a chunk of its own, asked for when it is opened. So is the slice that reads it: its chunk imports
 * the model, which a route must not import statically.
 */
export function SentenceCredits(): JSX.Element {
  const [state, setState] = useState<State>('closed');
  const heading = useRef<HTMLHeadingElement>(null);

  const open = (): void => {
    // The button pressed, `show the list` or `retry`, goes away: the heading keeps the focus.
    heading.current?.focus();
    setState('loading');
    import('@/entities/prompt')
      .then((prompt) => prompt.loadSentences())
      .then(
        (sentences) => {
          setState([...sentences].sort((a, b) => a.id - b.id));
        },
        () => {
          setState('failed');
        },
      );
  };

  return (
    <section aria-labelledby="about-credits" className="flex max-w-[720px] flex-col gap-4">
      <h2
        id="about-credits"
        ref={heading}
        tabIndex={-1}
        className="text-ui-heading text-fur self-start rounded-xs"
      >
        {t('about.credits.title')}
      </h2>
      {state === 'closed' && (
        <Button size="sm" className="self-start" onClick={open}>
          {t('about.credits.show')}
        </Button>
      )}
      {state === 'loading' && <Notice loading>{t('route.loading')}</Notice>}
      {state === 'failed' && (
        <Notice
          tone="miss"
          action={
            <Button size="sm" onClick={open}>
              {t('route.retry')}
            </Button>
          }
        >
          {t('route.loadError')}
        </Notice>
      )}
      {typeof state === 'object' && <Pages sentences={state} />}
    </section>
  );
}
