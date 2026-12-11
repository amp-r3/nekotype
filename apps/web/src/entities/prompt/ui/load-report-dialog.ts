import { loadDictionaryPart } from '@/shared/i18n';
import { loadStylesheet } from '@/shared/ui/stylesheet';
import type { ReportDialog } from './report-dialog';
import reportStyles from './report-dialog.css?url';

/**
 * The report dialog with what it needs on any screen: its own chunk, the dictionary part `session`,
 * which holds `session.report.*`, and its styles. It rejects when one of them cannot be loaded.
 */
export async function loadReportDialog(): Promise<typeof ReportDialog> {
  const [module] = await Promise.all([
    import('./report-dialog'),
    loadDictionaryPart('session'),
    loadStylesheet(reportStyles),
  ]);
  return module.ReportDialog;
}
