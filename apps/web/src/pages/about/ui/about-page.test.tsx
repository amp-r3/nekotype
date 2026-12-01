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

  it('shows the sources before the Nekotype section, with no phrase credits', async () => {
    document.body.append(container);
    await act(() => {
      render(<AboutPage />, container);
    });
    const headings = [...container.querySelectorAll('h2')].map((h) => h.textContent);
    expect(headings).toEqual([t('about.sources.title'), t('about.terms.title')]);
    // KanjiVG is credited where its data is shown; JMdict comes with the words (decision 175).
    expect(container.textContent).toContain(`Ulrich Apel · ${t('about.sources.kanjivg')}`);
    const licence = [...container.querySelectorAll('a')].find(
      (a) => a.textContent === 'CC BY-SA 3.0',
    );
    expect(licence?.getAttribute('href')).toBe('https://creativecommons.org/licenses/by-sa/3.0/');
    expect(container.textContent).not.toContain('JMdict');
    expect(container.textContent).toContain('AGPL-3.0-only');
    expect(container.textContent).toContain('OFL-1.1');
    expect(container.querySelector('nav')).toBeNull();
    expect(container.querySelector('[data-testid="credit-row"]')).toBeNull();
  });
});
