// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { currentPath, navigate, openLayer, startRouter, isPlainLeftClick } from './router';

describe('router: History API without dependencies', () => {
  let stop: () => void;

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    stop = startRouter();
  });

  afterEach(() => {
    stop();
  });

  it('starts at the current location', () => {
    stop();
    window.history.replaceState(null, '', '/progress');
    stop = startRouter();
    expect(currentPath.value).toBe('/progress');
  });

  it('navigate shows the path and adds a history entry', () => {
    const before = window.history.length;
    navigate('/learn');
    expect(currentPath.value).toBe('/learn');
    expect(window.location.pathname).toBe('/learn');
    expect(window.history.length).toBe(before + 1);
  });

  it('navigating to the path already shown adds nothing', () => {
    navigate('/learn');
    const length = window.history.length;
    navigate('/learn');
    expect(window.history.length).toBe(length);
  });

  it('replace swaps the entry instead of adding one', () => {
    navigate('/learn');
    const length = window.history.length;
    navigate('/about', { replace: true });
    expect(window.history.length).toBe(length);
    expect(currentPath.value).toBe('/about');
  });

  it('a trailing slash is the same path', () => {
    navigate('/settings/');
    expect(currentPath.value).toBe('/settings');
    navigate('//');
    expect(currentPath.value).toBe('/');
  });

  it('follows popstate (the back button)', () => {
    navigate('/learn');
    window.history.replaceState(null, '', '/progress');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(currentPath.value).toBe('/progress');
  });

  it('replaces a retired path with its target, on start and on popstate', () => {
    stop();
    window.history.replaceState(null, '', '/old/');
    const length = window.history.length;
    stop = startRouter({ '/old': '/new' });
    expect(currentPath.value).toBe('/new');
    expect(window.location.pathname).toBe('/new');
    expect(window.history.length).toBe(length);

    window.history.replaceState(null, '', '/old');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(currentPath.value).toBe('/new');
    expect(window.location.pathname).toBe('/new');
  });

  it('stops following after the returned function is called', () => {
    stop();
    window.history.replaceState(null, '', '/about');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(currentPath.value).not.toBe('/about');
    stop = startRouter();
  });

  it('lets the browser handle modified and non-left clicks', () => {
    const base = {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
    };
    expect(isPlainLeftClick(base)).toBe(true);
    expect(isPlainLeftClick({ ...base, ctrlKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, metaKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, shiftKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, altKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, button: 1 })).toBe(false);
    expect(isPlainLeftClick({ ...base, defaultPrevented: true })).toBe(false);
  });
});

// The browser moves to another entry: its state and address, then `popstate`.
function popTo(state: unknown, path: string): void {
  window.history.replaceState(state, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

describe('router: layers that "Back" closes (P16 plan, D12)', () => {
  let stop: () => void;
  let go: ReturnType<typeof vi.spyOn>;
  let back: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    stop = startRouter();
    go = vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
    back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
  });

  afterEach(() => {
    stop();
    vi.restoreAllMocks();
  });

  it('navigate numbers the entries it writes', () => {
    navigate('/progress');
    expect(window.history.state).toEqual({ at: 1, layer: false });
    navigate('/profile');
    expect(window.history.state).toEqual({ at: 2, layer: false });
    navigate('/about', { replace: true });
    expect(window.history.state).toEqual({ at: 2, layer: false });
  });

  it('a layer pushes one entry at the same address; a second layer pushes none', () => {
    const length = window.history.length;
    const close = openLayer(() => undefined);
    expect(window.history.length).toBe(length + 1);
    expect(window.history.state).toEqual({ at: 1, layer: true });
    expect(window.location.pathname).toBe('/');
    expect(window.history.scrollRestoration).toBe('manual');
    const closeSecond = openLayer(() => undefined);
    expect(window.history.length).toBe(length + 1);
    closeSecond();
    close();
  });

  it('a closed layer leaves its entry spent, and the next layer takes it over', () => {
    const length = window.history.length;
    openLayer(() => undefined)();
    expect(window.history.state).toEqual({ at: 1, layer: true });
    openLayer(() => undefined);
    expect(window.history.length).toBe(length + 1);
  });

  it('navigate to the path shown closes the top layer only; without a layer it does nothing', () => {
    const length = window.history.length;
    navigate('/');
    expect(window.history.length).toBe(length);
    const under = vi.fn();
    const top = vi.fn();
    openLayer(under);
    openLayer(top);
    navigate('/');
    expect(top).toHaveBeenCalledTimes(1);
    expect(under).not.toHaveBeenCalled();
    expect(currentPath.value).toBe('/');
  });

  it("navigate from a layer's entry replaces it with the route's", () => {
    openLayer(() => undefined);
    const length = window.history.length;
    navigate('/progress');
    expect(window.history.length).toBe(length);
    expect(window.history.state).toEqual({ at: 1, layer: false });
    expect(window.history.scrollRestoration).toBe('auto');
    expect(currentPath.value).toBe('/progress');
  });

  it('"Back" over an open layer closes it and returns to its entry', () => {
    const onBack = vi.fn();
    openLayer(onBack);
    popTo({ at: 0, layer: false }, '/');
    expect(go).toHaveBeenCalledWith(1);
    expect(onBack).toHaveBeenCalledTimes(1);
    // The return lands on the layer's entry: nothing more happens.
    popTo({ at: 1, layer: true }, '/');
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
    expect(currentPath.value).toBe('/');
  });

  it('a jump of several entries over an open layer is undone by its length and closes one layer', () => {
    navigate('/progress');
    navigate('/profile');
    navigate('/');
    const under = vi.fn();
    const top = vi.fn();
    openLayer(under);
    openLayer(top);
    expect(window.history.state).toEqual({ at: 4, layer: true });
    popTo({ at: 1, layer: false }, '/progress');
    expect(go).toHaveBeenCalledWith(3);
    expect(top).toHaveBeenCalledTimes(1);
    expect(under).not.toHaveBeenCalled();
    // The shown path never followed the jump.
    expect(currentPath.value).toBe('/');
    popTo({ at: 4, layer: true }, '/');
    expect(currentPath.value).toBe('/');
  });

  it('"Back" from a spent entry goes on to the entry before the one under it', () => {
    navigate('/progress');
    openLayer(() => undefined)();
    popTo({ at: 1, layer: false }, '/progress');
    expect(back).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
    popTo({ at: 0, layer: false }, '/');
    expect(back).toHaveBeenCalledTimes(1);
    expect(currentPath.value).toBe('/');
  });

  it('a jump past a spent entry is followed as it is', () => {
    navigate('/progress');
    navigate('/profile');
    openLayer(() => undefined)();
    popTo({ at: 0, layer: false }, '/');
    expect(back).not.toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
    expect(currentPath.value).toBe('/');
  });

  it("after a reload on a layer's entry, the entry is spent", () => {
    stop();
    window.history.replaceState({ at: 3, layer: true }, '', '/');
    stop = startRouter();
    expect(window.history.scrollRestoration).toBe('manual');
    popTo({ at: 2, layer: false }, '/');
    expect(back).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
  });

  it('after a reload on a layer\'s entry, a new layer takes it over and "Back" closes it', () => {
    stop();
    window.history.replaceState({ at: 3, layer: true }, '', '/');
    stop = startRouter();
    const length = window.history.length;
    const onBack = vi.fn();
    openLayer(onBack);
    expect(window.history.length).toBe(length);
    popTo({ at: 2, layer: false }, '/');
    expect(go).toHaveBeenCalledWith(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('forward and back between route entries follow the location', () => {
    navigate('/progress');
    popTo({ at: 0, layer: false }, '/');
    expect(currentPath.value).toBe('/');
    popTo({ at: 1, layer: false }, '/progress');
    expect(currentPath.value).toBe('/progress');
    expect(go).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
  });

  it('a state the router did not write reads as a route entry numbered 0', () => {
    stop();
    window.history.replaceState({ other: true }, '', '/');
    stop = startRouter();
    navigate('/progress');
    expect(window.history.state).toEqual({ at: 1, layer: false });
  });

  it('a redirect keeps the state of the entry', () => {
    stop();
    window.history.replaceState({ at: 2, layer: false }, '', '/old');
    stop = startRouter({ '/old': '/new' });
    expect(window.history.state).toEqual({ at: 2, layer: false });
    expect(currentPath.value).toBe('/new');
  });
});
