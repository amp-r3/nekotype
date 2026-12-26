// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t, loadDictionaryPart } from '@/shared/i18n';
import { AboutPage } from './about-page';

await loadDictionaryPart('about');

describe('about page', () => {
  const container = document.createElement('div');

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('shows the sources before the Nekotype section', async () => {
    document.body.append(container);
    await act(() => {
      render(<AboutPage />, container);
    });
    const headings = [...container.querySelectorAll('h2')].map((h) => h.textContent);
    expect(headings).toEqual([
      t('about.sources.title'),
      t('about.terms.title'),
      t('about.credits.title'),
    ]);
    // JMdict for the words, the lists of the set and their mapping (243), KanjiVG for the strokes, Tatoeba for the
    // sentences (254).
    const rows = [...container.querySelectorAll('#about-sources ~ ul > li')].map((row) => [
      row.querySelector('span')?.textContent,
      row.querySelector('a')?.textContent,
      row.querySelector('a')?.getAttribute('href'),
      row.querySelector('div:last-child')?.textContent,
    ]);
    expect(rows).toEqual([
      [
        'JMdict',
        'CC BY-SA 4.0',
        'https://creativecommons.org/licenses/by-sa/4.0/',
        `Electronic Dictionary Research and Development Group (EDRDG) · ${t('about.sources.jmdict')}`,
      ],
      [
        t('about.sources.lists'),
        // A licence without a version has no link.
        undefined,
        undefined,
        `Jonathan Waller · ${t('about.sources.listsBy')}`,
      ],
      [
        'yomitan-jlpt-vocab',
        'CC BY-SA 4.0',
        'https://creativecommons.org/licenses/by-sa/4.0/',
        `stephenmk · ${t('about.sources.mapping')}`,
      ],
      [
        'KanjiVG',
        'CC BY-SA 3.0',
        'https://creativecommons.org/licenses/by-sa/3.0/',
        `Ulrich Apel · ${t('about.sources.kanjivg')}`,
      ],
      [
        'Tatoeba',
        'CC BY 2.0 FR',
        'https://creativecommons.org/licenses/by/2.0/fr/',
        `${t('about.sources.tatoebaAuthors')} · ${t('about.sources.tatoeba')}`,
      ],
    ]);
    expect(container.textContent).toContain('AGPL-3.0-only');
    expect(container.textContent).toContain('OFL-1.1');
    expect(container.querySelector('nav')).toBeNull();
    expect(container.querySelector('[data-testid="credit-row"]')).toBeNull();
  });
});
