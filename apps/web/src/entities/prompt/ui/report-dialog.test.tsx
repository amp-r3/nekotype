// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { ReportRequest } from '@nekotype/shared/types';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { ReportDialog } from './report-dialog';
import type { ReportItem } from './report-dialog';
import { sendReport } from '../api/reports';
import type { ReportSender, ReportOutcome } from '../api/reports';
import { loadTurnstile, siteKeyFor } from '../lib/turnstile';
import type { TurnstileApi, TurnstileLoader, TurnstileOptions } from '../lib/turnstile';

await loadDictionaryPart('session');

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
};

const WORD = { id: 'w:hiragana:ねこ', text: 'ねこ', meaning: 'cat', set: null };
const SENTENCE = {
  id: 's:3491573',
  text: 'ここは どこ？',
  translation: { en: 'Where am I?', ru: 'Где я?' },
};

// The report dialog of a word or a sentence (design decisions 115–116, 127, 167, 253).
describe('ReportDialog', () => {
  let container: HTMLDivElement;
  let field: HTMLInputElement;
  let options: TurnstileOptions | null;
  let loads: number;
  let removed: number;
  let resets: number;
  let sent: ReportRequest[];
  let outcome: ReportOutcome;
  let loadFails: boolean;
  let closed: number;
  let sendGate: Promise<void> | null;
  let item: ReportItem;

  const api: TurnstileApi = {
    render: (_container, given) => {
      options = given;
      return 'widget-1';
    },
    reset: () => {
      resets += 1;
    },
    remove: () => {
      removed += 1;
    },
  };
  const load: TurnstileLoader = () => {
    loads += 1;
    return loadFails ? Promise.reject(new Error('offline script')) : Promise.resolve(api);
  };
  const send: ReportSender = async (request) => {
    sent.push(request);
    if (sendGate !== null) await sendGate;
    return outcome;
  };

  // The dialog as its caller holds it: `onClose` takes `open` away.
  function Caller(props: { load: TurnstileLoader; send: ReportSender }): JSX.Element {
    const [open, setOpen] = useState(true);
    return (
      <ReportDialog
        open={open}
        item={item}
        contentVersion="v-1"
        onClose={() => {
          closed += 1;
          setOpen(false);
        }}
        load={props.load}
        send={props.send}
      />
    );
  }

  const open = async (sender: ReportSender = send, loader: TurnstileLoader = load) => {
    await act(() => {
      render(<Caller load={loader} send={sender} />, container);
    });
    await settle();
  };

  const dialog = (): HTMLDialogElement | null => container.querySelector('dialog');
  const button = (text: string): HTMLButtonElement | undefined =>
    [...container.querySelectorAll('button')].find(
      (b) => b.textContent === text && b.getAttribute('aria-label') === null,
    );
  const radio = (label: string): HTMLInputElement | undefined =>
    [...container.querySelectorAll('input')].find((r) => r.labels?.[0]?.textContent === label);
  const comment = (): HTMLTextAreaElement | null => container.querySelector('textarea');
  const press = async (element: HTMLElement | null | undefined): Promise<void> => {
    await act(() => {
      element?.click();
    });
    await settle();
  };
  const pass = async (token = 'tok'): Promise<void> => {
    await act(() => {
      options?.callback(token);
    });
  };
  const fill = async (): Promise<void> => {
    await press(radio('wrong translation'));
    await pass();
  };

  beforeEach(() => {
    // happy-dom has no showModal.
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
    options = null;
    loads = 0;
    removed = 0;
    resets = 0;
    sent = [];
    outcome = 'sent';
    loadFails = false;
    closed = 0;
    sendGate = null;
    item = WORD;
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    field = document.createElement('input');
    container = document.createElement('div');
    document.body.append(field, container);
    field.focus();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    render(null, container);
    container.remove();
    field.remove();
    await setLocale('en');
  });

  it('shows the word and its meaning, with no reason chosen and `cancel` focused', async () => {
    await open();
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Report a problem with this word');
    expect(dialog()?.querySelector('[lang="ja"]')?.textContent).toBe('ねこ');
    expect(dialog()?.querySelector('[lang="en"]')?.textContent).toBe('cat');
    expect(dialog()?.querySelector('legend')?.textContent).toBe('What is wrong');
    expect(
      ['wrong reading', 'wrong translation', 'other'].map((label) => radio(label)?.checked),
    ).toEqual([false, false, false]);
    expect(comment()?.labels[0]?.textContent).toBe('Comment (optional)');
    expect(comment()?.maxLength).toBe(500);
    expect(document.activeElement).toBe(button('cancel'));
  });

  it('speaks Russian', async () => {
    await setLocale('ru');
    await open();
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Ошибка в слове');
    expect(radio('неверный перевод')).toBeDefined();
    expect(button('отправить')).toBeDefined();
    expect(options?.language).toBe('ru');
  });

  it('names a sentence with its translation in the language of the interface (decision 253)', async () => {
    item = SENTENCE;
    await open();
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Report a problem with this sentence');
    expect(dialog()?.querySelector('[lang="ja"]')?.textContent).toBe('ここは どこ？');
    expect(dialog()?.querySelector('[lang="en"]')?.textContent).toBe('Where am I?');
    await fill();
    await press(button('send'));
    expect(sent.map(({ itemId }) => itemId)).toEqual(['s:3491573']);

    render(null, container);
    await setLocale('ru');
    await open();
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Ошибка в предложении');
    expect(dialog()?.querySelector('.nk-report__word [lang="ru"]')?.textContent).toBe('Где я?');
  });

  it('enables `send` only with both a reason and a passed check', async () => {
    await open();
    await pass();
    expect(button('send')?.disabled).toBe(true);
    await press(radio('other'));
    expect(button('send')?.disabled).toBe(false);
    await act(() => {
      options?.['expired-callback']();
    });
    expect(button('send')?.disabled).toBe(true);
  });

  it('does not enable `send` with a reason alone', async () => {
    await open();
    await press(radio('other'));
    expect(button('send')?.disabled).toBe(true);
  });

  it('posts the word, the content version, the reason, the trimmed comment and the token', async () => {
    const requests: { path: string; body: unknown }[] = [];
    await open((request) =>
      sendReport(request, (path, init) => {
        requests.push({ path, body: typeof init.body === 'string' ? JSON.parse(init.body) : null });
        return Promise.resolve(new Response(null, { status: 204 }));
      }),
    );
    await act(() => {
      const area = comment();
      if (area === null) return;
      area.value = '  it is a dog  ';
      area.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await fill();
    await press(button('send'));
    expect(requests).toEqual([
      {
        path: '/api/reports',
        body: {
          itemId: 'w:hiragana:ねこ',
          contentVersion: 'v-1',
          reason: 'wrong_translation',
          comment: 'it is a dog',
          turnstileToken: 'tok',
        },
      },
    ]);
    expect(dialog()?.textContent).toContain('Report sent.');
  });

  it('leaves an empty comment out', async () => {
    await open();
    await fill();
    await press(button('send'));
    expect(sent).toEqual([
      {
        itemId: 'w:hiragana:ねこ',
        contentVersion: 'v-1',
        reason: 'wrong_translation',
        turnstileToken: 'tok',
      },
    ]);
  });

  it('cannot be closed while sending', async () => {
    let release: () => void = () => undefined;
    sendGate = new Promise((resolve) => {
      release = resolve;
    });
    await open();
    await fill();
    await press(button('send'));
    expect(button('sending…')?.disabled).toBe(true);
    expect(button('cancel')?.disabled).toBe(true);
    expect(container.querySelector('fieldset')?.disabled).toBe(true);
    expect(comment()?.disabled).toBe(true);
    expect(dialog()?.querySelector('[aria-label="close"]')).toBeNull();
    const escape = new Event('cancel', { cancelable: true });
    dialog()?.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    release();
    await settle();
    expect(dialog()?.textContent).toContain('Report sent.');
  });

  it('after sending offers only `close`, focused, which closes and gives the focus back', async () => {
    await open();
    await fill();
    await press(button('send'));
    expect(button('cancel')).toBeUndefined();
    expect(button('send')).toBeUndefined();
    expect(document.activeElement).toBe(button('close'));
    await press(button('close'));
    expect(closed).toBeGreaterThan(0);
    expect(dialog()?.open).toBe(false);
    expect(document.activeElement).toBe(field);
  });

  it.each([
    ['cancel', () => button('cancel')],
    ['✕', () => dialog()?.querySelector<HTMLElement>('[aria-label="close"]')],
  ])('closes on %s, removes the widget and gives the focus back', async (_name, control) => {
    await open();
    await press(control());
    expect(closed).toBeGreaterThan(0);
    expect(removed).toBe(1);
    expect(dialog()?.open).toBe(false);
    expect(document.activeElement).toBe(field);
  });

  it('after a failed check resets the widget and waits for a new token', async () => {
    outcome = 'turnstile';
    await open();
    await fill();
    await press(button('send'));
    expect(dialog()?.textContent).toContain('verification failed. try again.');
    expect(resets).toBe(1);
    expect(button('send')?.disabled).toBe(true);
    await pass('second');
    outcome = 'sent';
    await press(button('send'));
    expect(sent.map((r) => r.turnstileToken)).toEqual(['tok', 'second']);
  });

  it('says that sending failed on any other answer', async () => {
    outcome = 'failed';
    await open();
    await fill();
    await press(button('send'));
    expect(dialog()?.textContent).toContain('failed to send. check the connection and try again.');
    expect(resets).toBe(1);
    expect(radio('wrong translation')?.checked).toBe(true);
  });

  it('offers a retry when the script does not load', async () => {
    loadFails = true;
    await open();
    expect(dialog()?.textContent).toContain('verification did not load.');
    await press(radio('other'));
    expect(button('send')?.disabled).toBe(true);
    loadFails = false;
    await press(button('retry'));
    expect(loads).toBe(2);
    expect(dialog()?.textContent).not.toContain('verification did not load.');
  });

  it('disables the fields and `send` offline, and says why', async () => {
    await open();
    await fill();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    await settle();
    expect(dialog()?.textContent).toContain('offline. reporting is available online only.');
    expect(container.querySelector('fieldset')?.disabled).toBe(true);
    expect(comment()?.disabled).toBe(true);
    expect(button('send')?.disabled).toBe(true);
    expect(button('cancel')?.disabled).toBe(false);
  });

  it("asks for Turnstile's script only once the dialog is open", async () => {
    const added: string[] = [];
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      if (node instanceof HTMLScriptElement) added.push(node.src);
      return node;
    });
    await act(() => {
      render(
        <ReportDialog
          open={false}
          item={WORD}
          contentVersion="v-1"
          onClose={() => {}}
          load={loadTurnstile}
          send={send}
        />,
        container,
      );
    });
    await settle();
    expect(added).toEqual([]);
    await open(send, loadTurnstile);
    expect(added).toEqual([
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    ]);
  });
});

describe('siteKeyFor', () => {
  it('chooses by host', () => {
    expect(siteKeyFor('nekotype.pages.dev')).toBe('0x4AAAAAAGIZ6j5k_9gy6m6Z');
    expect(siteKeyFor('p9-09-report-dialog.nekotype.pages.dev')).toBe('0x4AAAAAAGIaKDNtOwbAu8TP');
    expect(siteKeyFor('localhost')).toBe('1x00000000000000000000AA');
    expect(siteKeyFor('evilnekotype.pages.dev')).toBe('1x00000000000000000000AA');
  });
});
