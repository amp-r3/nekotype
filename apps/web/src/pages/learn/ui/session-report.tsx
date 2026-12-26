import type { JSX, RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ReadonlySignal, Signal } from '@preact/signals';
import type { ReportDialog, ReportItem } from '@/entities/prompt';
import { t } from '@/shared/i18n';
import { useOnline } from '@/shared/lib';
import { Button, Notice } from '@/shared/ui';

// `report a problem` of a word task and of a sentence (design decisions 167, 253). The dialog is a
// chunk of its own, asked for when the action is first pressed, with the content version of the
// report.

/** A press of the action: a new object each time, so each opening is a new form. */
export type ReportRequested = { readonly item: ReportItem };

type Loaded = {
  readonly asked: ReportRequested;
  readonly n: number;
  readonly Dialog: typeof ReportDialog;
  readonly contentVersion: string;
};

/** The action, with a notice once the dialog did not load; the next press tries again. */
export function ReportAction({
  failed,
  onOpen,
}: {
  readonly failed: ReadonlySignal<boolean>;
  readonly onOpen: () => void;
}): JSX.Element {
  const online = useOnline();
  return (
    <>
      {failed.value && (
        <div className="nk-task__report-failed">
          <Notice tone="miss">{t('session.report.notLoaded')}</Notice>
        </div>
      )}
      <Button
        variant="text"
        size="sm"
        className="nk-task__report"
        disabled={!online}
        onClick={onOpen}
      >
        {t('session.report.open')}
      </Button>
    </>
  );
}

/**
 * The report dialog of the session, outside the task: a click in it is no click on the session. It
 * stays mounted once closed, and closing gives the focus back to the session's field.
 */
export function SessionReport({
  asked,
  failed,
  inputRef,
}: {
  readonly asked: Signal<ReportRequested | null>;
  /** The dialog did not load: `ReportAction` says so. */
  readonly failed: Signal<boolean>;
  readonly inputRef: RefObject<HTMLInputElement | null>;
}): JSX.Element | null {
  const request = asked.value;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (request === null) return undefined;
    let current = true;
    failed.value = false;
    import('@/entities/prompt')
      .then((prompt) => Promise.all([prompt.loadReportDialog(), prompt.loadContentVersion()]))
      .then(
        ([Dialog, contentVersion]) => {
          // The learner went on while it loaded: nothing opens over the next task.
          if (!current) return;
          setLoaded((before) => ({
            asked: request,
            n: (before?.n ?? 0) + 1,
            Dialog,
            contentVersion,
          }));
        },
        () => {
          if (!current) return;
          failed.value = true;
          asked.value = null;
        },
      );
    return () => {
      current = false;
    };
  }, [request, asked, failed]);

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
