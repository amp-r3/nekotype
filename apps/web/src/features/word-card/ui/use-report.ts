import { useEffect, useState } from 'preact/hooks';
import { loadContentVersion, loadReportDialog } from '@/entities/prompt';
import type { ReportDialog } from '@/entities/prompt';

type Loaded = {
  readonly asked: object;
  readonly n: number;
  readonly Dialog: typeof ReportDialog;
  readonly contentVersion: string;
};

export type CardReport = {
  /** The dialog and the content version it sends, once they are in. */
  readonly loaded: Loaded | null;
  readonly open: boolean;
  /** The dialog did not load; the next request tries again. */
  readonly failed: boolean;
  readonly request: () => void;
  readonly close: () => void;
};

/**
 * The report dialog of an open card (design decision 167), asked for at the first press. A card that
 * closes takes it along, and a dialog that arrives after that does not open.
 */
export function useReport(cardOpen: boolean): CardReport {
  // A new object for each press, so each opening is a new form.
  const [asked, setAsked] = useState<object | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (asked === null || !cardOpen) return undefined;
    let current = true;
    setFailed(false);
    Promise.all([loadReportDialog(), loadContentVersion()]).then(
      ([Dialog, contentVersion]) => {
        if (!current) return;
        setLoaded((before) => ({ asked, n: (before?.n ?? 0) + 1, Dialog, contentVersion }));
      },
      () => {
        if (!current) return;
        setFailed(true);
        setAsked(null);
      },
    );
    return () => {
      current = false;
    };
  }, [asked, cardOpen]);

  return {
    loaded,
    open: cardOpen && asked !== null && asked === loaded?.asked,
    failed,
    request: () => {
      setAsked({});
    },
    close: () => {
      setAsked(null);
    },
  };
}
