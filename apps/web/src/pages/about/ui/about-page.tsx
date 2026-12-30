import type { JSX } from 'preact';
import { t } from '@/shared/i18n';
import { SentenceCredits } from './sentence-credits';
import { SourcesSection } from './sources-section';
import { TermsSection } from './terms-section';
import { VoicesSection } from './voices-section';

// The section "Data on this device" (P14) is not rendered before its phase (ADR 066).
export function AboutPage(): JSX.Element {
  return (
    <section className="max-w-layout-max mx-auto flex w-full flex-col gap-12">
      <h1 className="text-ui-title text-fur">{t('page.about')}</h1>
      <SourcesSection />
      <VoicesSection />
      <TermsSection />
      <SentenceCredits />
    </section>
  );
}
