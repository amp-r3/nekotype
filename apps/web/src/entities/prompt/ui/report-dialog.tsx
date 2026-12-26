import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReportRequest } from '@nekotype/shared/types';
import { locale, t } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { useOnline } from '@/shared/lib';
import { Button, Dialog, Notice } from '@/shared/ui';
import { RadioGroup } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { sendReport } from '../api/reports';
import type { ReportSender } from '../api/reports';
import { shownMeaning } from '../lib/meaning';
import type { SetItem, Texts } from '../model/word-set';
import { loadTurnstile, siteKeyFor } from '../lib/turnstile';
import type { TurnstileLoader } from '../lib/turnstile';

/** The word or the sentence the dialog was opened for. */
export type ReportItem = {
  /** The `itemId` of the report: `w:<script>:<reading>`, or `s:<number in Tatoeba>`. */
  readonly id: string;
  readonly text: string;
} & (
  | {
      /** The dictionary's, English. */
      readonly meaning: string;
      readonly set: SetItem | null;
    }
  | { readonly translation: Texts }
);

export type ReportDialogProps = {
  readonly open: boolean;
  readonly item: ReportItem;
  /** `contentVersion` of the manifest. */
  readonly contentVersion: string;
  /** The caller gives the keyboard back to its field here; it may be called again as `open` falls. */
  readonly onClose: () => void;
  // Tests replace the two outside calls: the script of Cloudflare and the request.
  readonly load?: TurnstileLoader;
  readonly send?: ReportSender;
};

type Reason = ReportRequest['reason'];
type Phase = 'form' | 'sending' | 'sent';
type Failure = 'verify' | 'send' | null;

const REASONS: readonly { readonly value: Reason; readonly label: TranslationKey }[] = [
  { value: 'wrong_reading', label: 'session.report.reasonReading' },
  { value: 'wrong_translation', label: 'session.report.reasonTranslation' },
  { value: 'other', label: 'session.report.reasonOther' },
];

const COMMENT_MAX = 500;

/**
 * The report dialog of a word or a sentence (design decisions 115–116, 127, 167, 253; ADR 092). It is loaded by a
 * dynamic import of its own, and the Turnstile script is added to the page only while it is open.
 * The caller gives it a new `key` for every opening, so each one starts from an empty form.
 */
export function ReportDialog({
  open,
  item,
  contentVersion,
  onClose,
  load = loadTurnstile,
  send = sendReport,
}: ReportDialogProps): JSX.Element {
  const online = useOnline();
  const [reason, setReason] = useState<Reason | null>(null);
  const [comment, setComment] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('form');
  const [failure, setFailure] = useState<Failure>(null);
  const [scriptFailed, setScriptFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const widget = useRef<{ reset(): void } | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const ofSentence = 'translation' in item;
  const meaning = ofSentence
    ? { text: item.translation[locale.value], lang: locale.value }
    : shownMeaning(item, locale.value);
  const sent = phase === 'sent';
  const sending = phase === 'sending';

  // The widget lives while the form is shown and the network is there; offline the script could
  // not load anyway, and it is tried again when the connection returns.
  useEffect(() => {
    const slot = slotRef.current;
    if (!open || sent || !online || slot === null) return undefined;
    let cancelled = false;
    let remove: (() => void) | null = null;
    setScriptFailed(false);
    load().then(
      (api) => {
        if (cancelled) return;
        const id = api.render(slot, {
          sitekey: siteKeyFor(window.location.hostname),
          theme: 'dark',
          size: 'flexible',
          language: locale.value,
          callback: (value) => {
            setToken(value);
          },
          'error-callback': () => {
            setToken(null);
            setScriptFailed(true);
          },
          'expired-callback': () => {
            setToken(null);
          },
        });
        widget.current = {
          reset: () => {
            api.reset(id);
          },
        };
        remove = () => {
          api.remove(id);
        };
      },
      () => {
        if (!cancelled) setScriptFailed(true);
      },
    );
    return () => {
      cancelled = true;
      widget.current = null;
      remove?.();
      setToken(null);
    };
  }, [open, sent, online, attempt, load]);

  useEffect(() => {
    if (sent) closeRef.current?.focus();
  }, [sent]);

  const submit = async (): Promise<void> => {
    if (reason === null || token === null || phase !== 'form') return;
    const trimmed = comment.trim();
    setPhase('sending');
    setFailure(null);
    const outcome = await send({
      itemId: item.id,
      contentVersion,
      reason,
      ...(trimmed === '' ? {} : { comment: trimmed }),
      turnstileToken: token,
    });
    if (outcome === 'sent') {
      setPhase('sent');
      return;
    }
    // A token is used once, whatever the outcome: the widget asks again.
    setToken(null);
    widget.current?.reset();
    setFailure(outcome === 'turnstile' ? 'verify' : 'send');
    setPhase('form');
  };

  let note: JSX.Element | undefined;
  if (!online) {
    note = <Notice>{t('session.report.offline')}</Notice>;
  } else if (scriptFailed) {
    note = (
      <Notice
        tone="miss"
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setAttempt((n) => n + 1);
            }}
          >
            {t('session.report.retry')}
          </Button>
        }
      >
        {t('session.report.verifyNotLoaded')}
      </Notice>
    );
  } else if (failure === 'verify') {
    note = <Notice tone="miss">{t('session.report.verifyFailed')}</Notice>;
  } else if (failure === 'send') {
    note = <Notice tone="miss">{t('session.report.sendFailed')}</Notice>;
  } else {
    // The line is reserved even when it says nothing.
    note = <Notice reserve />;
  }

  const fieldsOff = !online || sending;

  return (
    <Dialog
      open={open}
      onClose={sending ? undefined : onClose}
      title={t(ofSentence ? 'session.report.titleSentence' : 'session.report.title')}
      closeLabel={t('session.report.close')}
      initialFocusRef={cancelRef}
      note={sent ? undefined : note}
      className="nk-dialog"
      actions={
        sent ? (
          <Button variant="secondary" buttonRef={closeRef} onClick={onClose}>
            {t('session.report.close')}
          </Button>
        ) : (
          <>
            <Button variant="text" buttonRef={cancelRef} disabled={sending} onClick={onClose}>
              {t('session.report.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={fieldsOff || reason === null || token === null || scriptFailed}
              onClick={() => {
                void submit();
              }}
            >
              {t(sending ? 'session.report.sending' : 'session.report.send')}
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <p className="text-fur text-ui-body m-0">{t('session.report.sent')}</p>
      ) : (
        <div className="nk-report text-ui-body">
          <div className="nk-report__word">
            <span lang="ja" className="nk-report__w text-jp-body font-jp">
              {item.text}
            </span>
            <span lang={meaning.lang} className="text-fur-dim">
              {meaning.text}
            </span>
          </div>
          <RadioGroup
            label={t('session.report.reason')}
            options={REASONS.map((r) => ({ value: r.value, label: t(r.label) }))}
            value={reason}
            onChange={(value) => {
              setReason(REASONS.find((r) => r.value === value)?.value ?? null);
            }}
            disabled={fieldsOff}
          />
          <Textarea
            label={t('session.report.comment')}
            value={comment}
            onInput={setComment}
            maxLength={COMMENT_MAX}
            disabled={fieldsOff}
          />
          {/* The Turnstile widget (`flexible`) keeps this place, loaded or not (decision 127). */}
          <div ref={slotRef} data-testid="report-widget" className="nk-turnstile" />
        </div>
      )}
    </Dialog>
  );
}
