// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRef, render } from 'preact';
import { act } from 'preact/test-utils';
import { Button } from './button';
import { Switch } from './switch';
import { Segmented } from './segmented';
import { Select } from './select';
import { Dialog } from './dialog';
import { Kbd } from './kbd';
import { Nav } from './nav';
import { startRouter } from '../lib/router/router';

let container: HTMLDivElement;

function mount(node: Parameters<typeof render>[0]): HTMLDivElement {
  container = document.createElement('div');
  document.body.append(container);
  render(node, container);
  return container;
}

afterEach(() => {
  render(null, container);
  container.remove();
});

describe('Switch', () => {
  it('names the switch by its label and describes it by the description', () => {
    mount(<Switch checked label="Show" description="Under the text" onChange={() => {}} />);
    const control = container.querySelector('[role="switch"]');
    expect(control?.getAttribute('aria-checked')).toBe('true');
    const labelId = control?.getAttribute('aria-labelledby') ?? '';
    const descriptionId = control?.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(labelId)?.textContent).toBe('Show');
    expect(document.getElementById(descriptionId)?.textContent).toBe('Under the text');
  });

  it('reports the opposite value on click and does nothing when disabled', () => {
    const onChange = vi.fn();
    mount(<Switch checked={false} label="Show" onChange={onChange} />);
    container.querySelector<HTMLButtonElement>('[role="switch"]')?.click();
    expect(onChange).toHaveBeenCalledWith(true);

    const disabled = vi.fn();
    render(null, container);
    render(<Switch checked label="Show" disabled onChange={disabled} />, container);
    container.querySelector<HTMLButtonElement>('[role="switch"]')?.click();
    expect(disabled).not.toHaveBeenCalled();
  });
});

describe('Button', () => {
  it('has a text variant', () => {
    mount(<Button variant="text">Cancel</Button>);
    expect(container.querySelector('button')?.className).toContain('bg-transparent');
  });

  // A transparent border colour in the same class list would win over these (Tailwind sorts the
  // utilities, not the class order).
  it.each([
    ['secondary', 'border-line-strong'],
    ['danger', 'border-miss'],
  ] as const)('draws the %s border in its own colour only', (variant, colour) => {
    mount(<Button variant={variant}>go</Button>);
    const classes = (container.querySelector('button')?.className ?? '').split(/\s+/);
    expect(classes).toContain(colour);
    expect(classes).not.toContain('border-transparent');
  });

  it('sets the interface font, not the one around it', () => {
    mount(<Button variant="text">leave</Button>);
    expect(container.querySelector('button')?.className.split(/\s+/)).toContain('font-ui');
  });
});

describe('Nav', () => {
  it('has no line under the bar', () => {
    mount(
      <Nav
        brand="logo"
        brandHref="/"
        items={[{ href: '/', label: 'learn' }]}
        currentPath="/"
        onNavigate={() => {}}
        ariaLabel="Main"
      />,
    );
    expect(container.querySelector('header')?.className).not.toContain('border-b');
  });
});

describe('Button', () => {
  it('draws the hint as a bare key', () => {
    mount(
      <Button variant="primary" hint="enter">
        next test
      </Button>,
    );
    const key = container.querySelector('kbd');
    expect(key?.textContent).toBe('enter');
    expect(key?.className).not.toContain('border');
  });

  it('hides the hint by the pointer, not by the width: a touch tablet has no keyboard either', () => {
    mount(<Button hint="enter">start</Button>);
    const classes = container.querySelector('kbd')?.className.split(' ');
    expect(classes).toContain('pointer-coarse:hidden');
    expect(classes).not.toContain('max-sm:hidden');
  });
});

describe('Kbd', () => {
  it('has a border unless it is bare', () => {
    mount(<Kbd>tab</Kbd>);
    expect(container.querySelector('kbd')?.className).toContain('border');
  });
});

describe('Segmented', () => {
  const options = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
    { value: 'c', label: 'C' },
  ] as const;

  function press(el: Element | null, key: string): void {
    el?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  it('is one Tab stop: only the selected option is tabbable', () => {
    mount(<Segmented options={options} value="b" onChange={() => {}} ariaLabel="group" />);
    const tabIndexes = [...container.querySelectorAll('[role="radio"]')].map((el) =>
      el.getAttribute('tabindex'),
    );
    expect(tabIndexes).toEqual(['-1', '0', '-1']);
  });

  it('moves the choice and the focus with the arrows, wrapping at the ends', () => {
    const onChange = vi.fn();
    mount(<Segmented options={options} value="a" onChange={onChange} ariaLabel="group" />);
    const items = container.querySelectorAll('[role="radio"]');
    press(items[0] ?? null, 'ArrowLeft');
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(items[2]);
    press(items[0] ?? null, 'ArrowRight');
    expect(onChange).toHaveBeenLastCalledWith('b');
    expect(document.activeElement).toBe(items[1]);
  });
});

describe('Segmented options with content', () => {
  it('shows the content, keeps the label as the name, and the arrows still move between options', () => {
    const onChange = vi.fn();
    mount(
      <Segmented
        tall
        options={[
          { value: 'a', label: 'basic: 3 of 46 kana open', content: <span>あ</span> },
          { value: 'b', label: 'voiced: 0 of 25 kana open', content: <span>が</span> },
        ]}
        value="a"
        onChange={onChange}
        ariaLabel="blocks"
      />,
    );
    const items = container.querySelectorAll('[role="radio"]');
    expect(items[0]?.textContent).toBe('あ');
    expect(items[0]?.getAttribute('aria-label')).toBe('basic: 3 of 46 kana open');
    expect(items[0]?.className).toContain('min-h-control-sm');
    items[0]?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(onChange).toHaveBeenCalledWith('b');
    expect(document.activeElement).toBe(items[1]);
  });

  it('leaves a plain option without an aria-label', () => {
    mount(<Segmented options={[{ value: 'a', label: 'A' }]} value="a" onChange={() => {}} />);
    expect(container.querySelector('[role="radio"]')?.hasAttribute('aria-label')).toBe(false);
  });
});

describe('Segmented size lg', () => {
  it('uses the heading text and a wider gap', () => {
    mount(
      <Segmented
        size="lg"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        value="a"
        onChange={() => {}}
        ariaLabel="group"
      />,
    );
    expect(container.querySelector('[role="radiogroup"]')?.className).toContain('gap-4');
    expect(container.querySelector('[role="radio"]')?.className).toContain('text-ui-heading');
  });
});

describe('Select', () => {
  const options = [{ value: 'a', label: 'A' }];

  it('binds a visible label to the field', () => {
    mount(<Select options={options} value="a" onChange={() => {}} label="mode" />);
    const label = container.querySelector('label');
    const select = container.querySelector('select');
    expect(label?.textContent).toBe('mode');
    expect(label?.htmlFor).toBe(select?.id);
    expect(select?.id).not.toBe('');
    expect(select?.hasAttribute('aria-label')).toBe(false);
  });

  it('names the field by aria-label when there is no visible label', () => {
    mount(<Select options={options} value="a" onChange={() => {}} ariaLabel="mode" />);
    expect(container.querySelector('label')).toBeNull();
    expect(container.querySelector('select')?.getAttribute('aria-label')).toBe('mode');
  });
});

describe('Switch label', () => {
  it('toggles when the label is clicked', () => {
    const onChange = vi.fn();
    mount(<Switch checked={false} label="Show" onChange={onChange} />);
    container.querySelector('label')?.click();
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('Dialog', () => {
  it('gives the initial focus to the safe action', async () => {
    const cancel = createRef<HTMLButtonElement>();
    await act(() => {
      mount(
        <Dialog open onClose={() => {}} title="Reset?" closeLabel="close" initialFocusRef={cancel}>
          <button type="button" ref={cancel}>
            cancel
          </button>
        </Dialog>,
      );
    });
    expect(document.activeElement).toBe(cancel.current);
  });
});

describe('Dialog whose request runs', () => {
  it('asks the browser to close it for nothing, and only while the request runs', () => {
    const dialog = (onClose?: () => void) => (
      <Dialog open title="report" closeLabel="close" onClose={onClose}>
        text
      </Dialog>
    );
    const closedBy = (onClose?: () => void): string | null | undefined => {
      void act(() => {
        render(dialog(onClose), container);
      });
      return container.querySelector('dialog')?.getAttribute('closedby');
    };
    mount(null);
    expect(closedBy(() => undefined)).toBeNull();
    expect(closedBy()).toBe('none');
    expect(closedBy(() => undefined)).toBeNull();
  });
});

describe('Dialog whose request has just ended', () => {
  it('lets Esc close it as soon as it can be closed, before the effects of the render run', () => {
    const dialog = (onClose?: () => void) => (
      <Dialog open title="report" closeLabel="close" onClose={onClose}>
        text
      </Dialog>
    );
    /** Whether `Esc` closes it: the browser closes a dialog whose `cancel` is not prevented. */
    const escCloses = (): boolean =>
      container
        .querySelector('dialog')
        ?.dispatchEvent(new Event('cancel', { cancelable: true })) === true;

    // A request runs: nothing closes the dialog.
    void act(() => {
      mount(dialog());
    });
    expect(escCloses()).toBe(false);
    // It ends: no `act`, so only what runs with the render has run.
    render(
      dialog(() => undefined),
      container,
    );
    expect(escCloses()).toBe(true);
  });
});

describe('Dialog beside another', () => {
  const two = (first: boolean, second: boolean) => (
    <>
      <Dialog open={second} onClose={() => {}} title="second" closeLabel="close">
        <button type="button">in the second</button>
      </Dialog>
      <Dialog open={first} onClose={() => {}} title="first" closeLabel="close">
        <button type="button">in the first</button>
      </Dialog>
    </>
  );

  it('is named by its own title', () => {
    mount(two(false, false));
    const names = [...container.querySelectorAll('dialog')].map(
      (dialog) =>
        document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent,
    );
    expect(names).toEqual(['second', 'first']);
  });

  it('that it replaces hands the focus of the first opener on, whatever their order', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    mount(two(false, false));
    opener.focus();
    await act(() => {
      render(two(true, false), container);
    });
    container.querySelectorAll('button')[3]?.focus();
    // In one render, the dialog that stands earlier in the page opens as the later one closes.
    await act(() => {
      render(two(false, true), container);
    });
    expect([...container.querySelectorAll('dialog')].map((dialog) => dialog.open)).toEqual([
      true,
      false,
    ]);
    await act(() => {
      render(two(false, false), container);
    });
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('Dialog closing', () => {
  /** An owner that keeps `open` in its state, as the features do: `onClose` closes it. */
  function setup(): {
    readonly onClose: ReturnType<typeof vi.fn>;
    readonly setOpen: (open: boolean) => void;
    readonly dialog: () => HTMLDialogElement;
    readonly opener: HTMLButtonElement;
  } {
    const opener = document.createElement('button');
    document.body.append(opener);
    let open = false;
    const onClose = vi.fn(() => {
      setOpen(false);
    });
    const setOpen = (next: boolean): void => {
      open = next;
      void act(() => {
        render(
          <Dialog open={open} onClose={onClose} title="details" closeLabel="close">
            text
          </Dialog>,
          container,
        );
      });
    };
    mount(null);
    opener.focus();
    setOpen(true);
    const dialog = (): HTMLDialogElement => {
      const element = container.querySelector('dialog');
      if (element === null) throw new Error('no dialog');
      return element;
    };
    return { onClose, setOpen, dialog, opener };
  }

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('ignores a close event that arrives once it has been reopened', () => {
    const { onClose, setOpen, dialog } = setup();
    const element = dialog();
    // The browser dispatches `close` as a task of its own: hold it back until the dialog is reopened.
    const close = element.close.bind(element);
    element.close = () => {
      element.removeAttribute('open');
    };
    setOpen(false);
    setOpen(true);
    element.close = close;
    element.dispatchEvent(new Event('close'));
    expect(onClose).not.toHaveBeenCalled();
    expect(element.open).toBe(true);
  });

  it('reports Esc once and returns the focus', () => {
    const { onClose, dialog, opener } = setup();
    // The browser closes a dialog whose `cancel` is not prevented, then dispatches `close`.
    void act(() => {
      dialog().close();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('reports ✕ once and returns the focus', () => {
    const { onClose, dialog, opener } = setup();
    void act(() => {
      dialog().querySelector<HTMLButtonElement>('button[aria-label="close"]')?.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('reports a click on the backdrop once and returns the focus', () => {
    const { onClose, dialog, opener } = setup();
    void act(() => {
      dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});

describe('Dialog and "Back" (P16 plan, D12)', () => {
  let stop: () => void;

  afterEach(() => {
    stop();
    vi.restoreAllMocks();
  });

  /** "Back" from the dialog's entry: the router undoes the move and closes the top layer. */
  function back(): void {
    const state: unknown = window.history.state;
    window.history.replaceState({ at: 0, layer: false }, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.history.replaceState(state, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }

  const go = vi.fn();

  function start(): void {
    window.history.replaceState(null, '', '/');
    stop = startRouter();
    go.mockClear();
    vi.spyOn(window.history, 'go').mockImplementation(go);
  }

  it('closes the dialog as Esc does', async () => {
    start();
    let open = true;
    const onClose = vi.fn(() => {
      open = false;
    });
    await act(() => {
      mount(
        <Dialog open={open} onClose={onClose} title="details" closeLabel="close">
          text
        </Dialog>,
      );
    });
    expect(window.history.state).toEqual({ at: 1, layer: true });
    await act(() => {
      back();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(open).toBe(false);
  });

  it('does nothing while a request runs, and stays on its entry', async () => {
    start();
    await act(() => {
      mount(
        <Dialog open title="report" closeLabel="close">
          text
        </Dialog>,
      );
    });
    await act(() => {
      back();
    });
    expect(container.querySelector('dialog')?.open).toBe(true);
    expect(window.history.state).toEqual({ at: 1, layer: true });
    expect(go).toHaveBeenCalledWith(1);
  });
});
