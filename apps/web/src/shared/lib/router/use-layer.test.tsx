// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { JSX } from 'preact';
import { render } from 'preact';
import { startRouter } from './router';
import { useLayer } from './use-layer';

function Screen({ open }: { readonly open: boolean }): JSX.Element {
  useLayer(open, () => undefined);
  return <p>{open ? 'session' : 'home'}</p>;
}

describe('useLayer', () => {
  let container: HTMLDivElement;
  let stop: () => void;

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    stop = startRouter();
    container = document.createElement('div');
  });

  afterEach(() => {
    render(null, container);
    stop();
  });

  // No `act`: it would also run the effects that wait for the paint.
  it('holds its entry as soon as the screen is in the document', () => {
    render(<Screen open={false} />, container);
    expect(window.history.state).toBeNull();

    render(<Screen open />, container);
    expect(container.textContent).toBe('session');
    expect(window.history.state).toEqual({ at: 1, layer: true });
  });
});
