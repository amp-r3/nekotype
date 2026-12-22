// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef, render } from 'preact';
import { act } from 'preact/test-utils';
import { signal } from '@preact/signals';
import { loadContentVersion } from '@/entities/prompt';
import type * as Prompt from '@/entities/prompt';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { ReportAction, SessionReport } from './session-report';
import type { ReportRequested } from './session-report';

vi.mock('@/entities/prompt', async (importOriginal) => ({
  ...(await importOriginal<typeof Prompt>()),
  loadContentVersion: vi.fn(),
}));
vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

await loadDictionaryPart('session');

describe('report a problem when its dialog does not load', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    render(null, container);
    container.remove();
    vi.restoreAllMocks();
  });

  it('says so next to the action, and the next press tries again', async () => {
    // Turnstile's script is outside the test.
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
    vi.mocked(loadContentVersion).mockRejectedValueOnce(new Error('offline'));
    vi.mocked(loadContentVersion).mockResolvedValue('0123456789ab');
    const asked = signal<ReportRequested | null>(null);
    const failed = signal(false);
    const item = {
      id: 'w:hiragana:いか',
      text: 'いか',
      meaning: 'squid',
      short: 'squid',
      set: null,
    };
    await act(() => {
      render(
        <>
          <ReportAction
            failed={failed}
            onOpen={() => {
              asked.value = { item };
            }}
          />
          <SessionReport asked={asked} failed={failed} inputRef={createRef<HTMLInputElement>()} />
        </>,
        container,
      );
    });
    const press = () =>
      act(() => {
        container.querySelector<HTMLButtonElement>('.nk-task__report')?.click();
      });
    const notice = () => container.querySelector('.nk-task__report-failed [role="status"]');
    expect(notice()).toBeNull();

    await press();
    await vi.waitFor(() => {
      expect(notice()?.textContent).toBe(t('session.report.notLoaded'));
    });
    expect(asked.value).toBeNull();
    expect(container.querySelector('dialog')).toBeNull();

    await press();
    await vi.waitFor(() => {
      expect(container.querySelector('dialog')?.open).toBe(true);
    });
    expect(notice()).toBeNull();
  });
});
