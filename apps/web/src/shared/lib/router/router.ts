import type { ReadonlySignal } from '@preact/signals';
import { signal } from '@preact/signals';
import { isObject } from '@nekotype/shared/runtime';

// Dependency-free client router on the History API. It knows paths only: no query, hash or
// parameters, because the application has five fixed screens.

function normalize(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

function locationPath(): string {
  return typeof window === 'undefined' ? '/' : normalize(window.location.pathname);
}

const _path = signal<string>(locationPath());

/** The path on display, without a trailing slash. */
export const currentPath: ReadonlySignal<string> = _path;

// Every entry the router writes holds its number and whether a layer holds it (P16 plan, D12): the
// numbers say how far a jump went, so a jump of several entries is answered by its length. Any
// other state (an entry the router did not write) reads as a route entry numbered 0.
type Entry = { readonly at: number; readonly layer: boolean };

function readEntry(state: unknown): Entry {
  if (!isObject(state)) return { at: 0, layer: false };
  const { at, layer } = state;
  if (typeof at !== 'number' || !Number.isInteger(at) || typeof layer !== 'boolean') {
    return { at: 0, layer: false };
  }
  return { at, layer };
}

// The entry the router stands on. While a jump back over a layer is undone it stays the entry the
// jump left.
let current: Entry = { at: 0, layer: false };
// What "Back" closes, the top last: a dialog, a session, an end screen.
let layers: (() => void)[] = [];
// The number of the entry that a jump back over an open layer returns to, while the return runs.
let returningTo: number | null = null;

function stand(entry: Entry): void {
  current = entry;
  // A layer's entry keeps the scroll as it is; a route entry has its own restored, so the home keeps
  // its scroll, except one a layer was opened over (`openLayer`).
  window.history.scrollRestoration = entry.layer ? 'manual' : 'auto';
}

/**
 * Shows another path. It adds a history entry, or replaces the current one when a layer holds it
 * (the layer goes with its screen) or `replace` is asked. The path already shown closes the top
 * layer as "Back" does: the link `learn` and the logo lead from an end screen to the home.
 */
export function navigate(to: string, options: { readonly replace?: boolean } = {}): void {
  const next = normalize(to);
  if (next === _path.value) {
    layers.at(-1)?.();
    return;
  }
  if (current.layer || options.replace === true) {
    const entry = { at: current.at, layer: false };
    window.history.replaceState(entry, '', next);
    stand(entry);
  } else {
    const entry = { at: current.at + 1, layer: false };
    window.history.pushState(entry, '', next);
    stand(entry);
  }
  _path.value = next;
}

/**
 * Puts `onBack` on top of what "Back" closes (P16 plan, D12). At most one entry stands over the
 * route's, however many layers are open: one is pushed, at the same address, only when the current
 * entry is not a layer's. The returned function takes `onBack` off; the entry stays, spent, and the
 * next layer takes it over.
 */
export function openLayer(onBack: () => void): () => void {
  const layer = (): void => {
    onBack();
  };
  layers.push(layer);
  if (!current.layer) {
    // The route entry under the layer restores no scroll either: "Back" lands on it before it
    // returns, and the page under the layer would jump to where the route was left.
    window.history.scrollRestoration = 'manual';
    const entry = { at: current.at + 1, layer: true };
    window.history.pushState(entry, '');
    stand(entry);
  }
  return () => {
    layers = layers.filter((open) => open !== layer);
  };
}

/** Where an address that is no longer a screen leads, by path (`app/route-paths.ts`). */
export type Redirects = Readonly<Record<string, string>>;

// The location, with a redirected path already replaced in the history: the browser's address and
// the shown path agree, and the back button does not return to the old address. The entry keeps
// its state.
function resolvedPath(redirects: Redirects): string {
  const path = locationPath();
  const target = redirects[path];
  if (target === undefined) return path;
  window.history.replaceState(window.history.state, '', target);
  return normalize(target);
}

/**
 * Follows the back and forward buttons, and replaces the paths of `redirects` with their targets,
 * on start and on every `popstate`: the dev server, `vite preview` and a stale copy of `index.html`
 * at the edge answer a retired path with the application. "Back" over an open layer closes the
 * layer and leaves the page where it is (`openLayer`). Returns the function that stops it.
 */
export function startRouter(redirects: Redirects = {}): () => void {
  const onPopState = (): void => {
    const from = current;
    const to = readEntry(window.history.state);
    if (returningTo !== null) {
      const awaited = returningTo;
      returningTo = null;
      // The return of a jump undone: the screen never left this entry.
      if (to.at === awaited) {
        stand(to);
        return;
      }
    }
    const top = layers.at(-1);
    if (from.layer && to.at < from.at && top !== undefined) {
      // However far the jump went, it closes one layer and returns to the layer's entry.
      returningTo = from.at;
      window.history.go(from.at - to.at);
      top();
      return;
    }
    stand(to);
    _path.value = resolvedPath(redirects);
    // A spent entry shows what the entry before it shows: one press goes past it.
    if (from.layer && to.at === from.at - 1) window.history.back();
  };
  layers = [];
  returningTo = null;
  // After a reload the entry is read again: a layer's entry is spent, nothing is open yet.
  stand(readEntry(window.history.state));
  _path.value = resolvedPath(redirects);
  window.addEventListener('popstate', onPopState);
  return () => {
    window.removeEventListener('popstate', onPopState);
  };
}

/** A plain left click: the browser's own handling (new tab, download) must stay untouched. */
export function isPlainLeftClick(
  event: Pick<
    MouseEvent,
    'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'defaultPrevented'
  >,
): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

const _immersive = signal(false);

/**
 * True while a screen takes the whole window, a learning session for one: the navigation and the
 * footer are not drawn.
 */
export const immersive: ReadonlySignal<boolean> = _immersive;

export function setImmersive(on: boolean): void {
  _immersive.value = on;
}
