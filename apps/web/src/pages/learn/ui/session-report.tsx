import type { JSX, RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Signal } from '@preact/signals';
import type { WordItem } from '@/entities/prompt';
import { t } from '@/shared/i18n';
import { useOnline } from '@/shared/lib';
import { Button } from '@/shared/ui';
import type { ReportDialog } from './report/report-dialog';

// `report a problem` of a word task (design decision 167). The dialog is a chunk of its own, asked
// for when the action is first pressed, with the content version of the report.

/** A press of the action: a new object each time, so each opening is a new form. */
export type ReportRequested = { readonly item: WordItem };

type Loaded = {
  readonly asked: ReportRequested;
  readonly n: number;
  readonly Dialog: typeof ReportDialog;
  readonly contentVersion: string;
};

export function ReportAction({ onOpen }: { readonly onOpen: () => void }): JSX.Element {
  const online = useOnline();
  return (
    <Button
      variant="text"
      size="sm"
      className="nk-task__report"
      disabled={!online}
      onClick={onOpen}
    >
      {t('session.report.open')}
    </Button>
  );
}

/**
 * The report dialog of the session, outside the task: a click in it is no click on the session. It
 * stays mounted once closed, and closing gives the focus back to the session's field.
 */
export function SessionReport({
  asked,
  inputRef,
}: {
  readonly asked: Signal<ReportRequested | null>;
  readonly inputRef: RefObject<HTMLInputElement | null>;
}): JSX.Element | null {
  const request = asked.value;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (request === null) return undefined;
    let current = true;
    Promise.all([
      import('./report/report-dialog'),
      import('@/entities/prompt').then((prompt) => prompt.loadContentVersion()),
    ]).then(
      ([module, contentVersion]) => {
        // The learner went on while it loaded: nothing opens over the next task.
        if (!current) return;
        setLoaded((before) => ({
          asked: request,
          n: (before?.n ?? 0) + 1,
          Dialog: module.ReportDialog,
          contentVersion,
        }));
      },
      () => {
        // Nothing is drawn; the next press tries again.
        if (current) asked.value = null;
      },
    );
    return () => {
      current = false;
    };
  }, [request, asked]);

  if (loaded === null) return null;
  return (
    <loaded.Dialog
      key={loaded.n}
      open={request === loaded.asked}
      item={loaded.asked.item}
      contentVersion={loaded.contentVersion}
      onClose={() => {
        asked.value = null;
        inputRef.current?.focus();
      }}
    />
  );
}
