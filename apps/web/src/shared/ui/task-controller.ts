// The DOM writer of one task of a learning session (docs/spec/frontend.md, "Hot path"; design
// system KanaTask). It changes classes, text and transforms only. Positions are measured when the
// layout can have changed: on creation, on a resize of the stage and when the fonts are in; never
// on a keystroke.
//
// The elements, as `KanaTask` renders them (found by `data-task-*` attributes):
//   root     `data-kind`; gets `is-blurred`, `is-input-blurred`, `is-done` and, while the caret is put
//            in place after a measurement, `is-snap`
//   stage    observed for size changes
//   kana     the kana (introduction, recall); `is-correct` / `is-miss` after the answer
//            (the line is built anew when the answer is compared: nothing is typed by then)
//   caret    absolute; its child `data-task-flash` is shown for a rejected key
//   buffer   recall, a stream, a build: the romaji typed beyond the caret, in its child `data-task-typed`,
//            then the keys rejected since the last accepted one in `data-task-missed` (decision 205)
//   letters  introduction: one element per letter of the ghost hint; the one due gets `is-miss` while
//            a rejected key stands
//   tokens   word: one element per token of a stream (`KanaWord`). The caret and the buffer stand in
//            token 0, and `setToken` moves them by transform; the tokens before it get `is-typed`
//
// `KanaWord` and `KanaParts` draw the stage of a `word`. Without tokens (a build, whose caret and
// buffer stand in its first kana) the controller leaves the caret where the markup put it, as it does
// for a `break`, which has nothing to type.

export type TaskKind = 'introduction' | 'recall' | 'recognition' | 'word' | 'break';

export type TaskController = {
  readonly kind: TaskKind;
  /** Recall, a stream, a build: the romaji typed so far, under the kana. */
  readonly setBuffer: (text: string) => void;
  /** Introduction: the number of letters of the hint typed. */
  readonly type: (count: number) => void;
  /**
   * The keys rejected since the last accepted one ('' clears them): after the buffer in `miss`, and
   * in an introduction the letter due in `miss` (design decision 205).
   */
  readonly setMissed: (keys: string) => void;
  /**
   * A word or a run: the caret and the buffer stand under token `index`, and the tokens before it
   * are typed. The number of tokens as `index` puts the caret after the last one.
   */
  readonly setToken: (index: number) => void;
  /** A key was rejected: the caret flashes. */
  readonly reject: () => void;
  /** The answer is complete. */
  readonly finish: (result: 'correct' | 'miss') => void;
  /** The task starts over (the tab was hidden). */
  readonly reset: () => void;
  readonly setWindowFocus: (on: boolean) => void;
  readonly setInputFocus: (on: boolean) => void;
  /** The layout may have changed: measure again. */
  readonly measure: () => void;
  readonly destroy: () => void;
};

const DEFAULT_REJECT_MS = 120;

const KINDS: readonly TaskKind[] = ['introduction', 'recall', 'recognition', 'word', 'break'];

function kindOf(root: HTMLElement): TaskKind {
  const name = root.getAttribute('data-kind');
  return KINDS.find((kind) => kind === name) ?? 'recall';
}

function cssMilliseconds(element: Element, name: string): number {
  const raw = getComputedStyle(element).getPropertyValue(name).trim();
  const value = Number.parseFloat(raw);
  if (Number.isNaN(value)) return DEFAULT_REJECT_MS;
  return raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : DEFAULT_REJECT_MS;
}

function reducedMotionQuery(): () => boolean {
  try {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    return () => query.matches;
  } catch {
    return () => false;
  }
}

export function createTaskController(root: HTMLElement): TaskController {
  const kind = kindOf(root);
  const stage = root.querySelector<HTMLElement>('[data-task-stage]');
  const kana = root.querySelector<HTMLElement>('[data-task-kana]');
  const caret = root.querySelector<HTMLElement>('[data-task-caret]');
  const flash = root.querySelector<HTMLElement>('[data-task-flash]');
  const buffer = root.querySelector<HTMLElement>('[data-task-buffer]');
  const typedText = buffer?.querySelector<HTMLElement>('[data-task-typed]') ?? buffer;
  const missedText = buffer?.querySelector<HTMLElement>('[data-task-missed]') ?? null;
  const letters = Array.from(root.querySelectorAll<HTMLElement>('[data-task-letter]'));
  // A rule's example has tokens too, but it is an introduction: its caret belongs to the hint.
  const tokens =
    kind === 'word' ? Array.from(root.querySelectorAll<HTMLElement>('[data-task-token]')) : [];
  const reducedMotion = reducedMotionQuery();

  // Caret positions: before each letter of the hint, then after the last one.
  let stops: number[] = [];
  let kanaWidth = 0;
  // Where each token of a stream begins, from token 0, then the end of the last one. A run wraps.
  let tokenStops: { readonly x: number; readonly y: number }[] = [];
  let current = 0;
  let typed = 0;
  let missed = '';
  let done = false;
  let frame = 0;

  function placeToken(): void {
    const stop = tokenStops[current];
    if (stop === undefined) return;
    const y = `${String(stop.y)}px`;
    if (caret !== null) caret.style.transform = `translate3d(${String(stop.x - 1)}px,${y},0)`;
    if (buffer !== null) buffer.style.transform = `translate3d(${String(stop.x)}px,${y},0)`;
  }

  function moveToToken(index: number): void {
    if (tokens.length === 0) return;
    current = Math.min(Math.max(index, 0), tokens.length);
    tokens.forEach((token, i) => {
      token.classList.toggle('is-typed', i < current);
    });
    placeToken();
  }

  function measureTokens(): void {
    const first = tokens[0];
    const last = tokens[tokens.length - 1];
    if (first === undefined || last === undefined) return;
    const at = (token: HTMLElement, width: number): { x: number; y: number } => ({
      x: token.offsetLeft - first.offsetLeft + width,
      y: token.offsetTop - first.offsetTop,
    });
    tokenStops = [...tokens.map((token) => at(token, 0)), at(last, last.offsetWidth)];
    placeToken();
  }

  function showMissed(): void {
    if (missedText !== null && missedText.textContent !== missed) missedText.textContent = missed;
    letters.forEach((letter, i) => {
      letter.classList.toggle('is-miss', missed !== '' && i === typed);
    });
  }

  function writeBuffer(text: string): void {
    if (typedText !== null && typedText.textContent !== text) typedText.textContent = text;
  }

  function place(): void {
    if (caret === null || (kind !== 'introduction' && kind !== 'recall')) return;
    const x = kind === 'introduction' ? (stops[typed] ?? 0) : done ? kanaWidth : 0;
    caret.style.transform = `translate3d(${String(x - 1)}px,0,0)`;
  }

  function measure(): void {
    root.classList.add('is-snap');
    if (letters.length > 0) {
      stops = letters.map((letter) => letter.offsetLeft);
      const last = letters[letters.length - 1];
      if (last !== undefined) stops.push(last.offsetLeft + last.offsetWidth);
    }
    if (kana !== null) kanaWidth = kana.offsetWidth;
    place();
    measureTokens();
    // The caret jumps to its place; the next keystroke glides again.
    if (typeof requestAnimationFrame === 'function') {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          root.classList.remove('is-snap');
        });
      });
    } else {
      root.classList.remove('is-snap');
    }
  }

  let observer: ResizeObserver | undefined;
  if (stage !== null && typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(measure);
    observer.observe(stage);
  }
  let alive = true;
  if (typeof document !== 'undefined' && 'fonts' in document) {
    void document.fonts.ready.then(() => {
      if (alive) measure();
    });
  }
  measure();

  return {
    kind,
    setBuffer: writeBuffer,
    type(count) {
      typed = count;
      letters.forEach((letter, i) => {
        letter.classList.toggle('is-typed', i < count);
      });
      showMissed();
      place();
    },
    setMissed(keys) {
      missed = keys;
      showMissed();
    },
    setToken: moveToToken,
    reject() {
      if (flash === null || typeof flash.animate !== 'function') return;
      // A flash still running starts over (two rejected keys in a row): cancelled, it would reject
      // its `finished` promise for nothing.
      const running = flash.getAnimations()[0];
      if (running !== undefined) {
        running.currentTime = 0;
        running.play();
        return;
      }
      flash.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: cssMilliseconds(root, '--dur-reject'),
        easing: reducedMotion() ? 'step-end' : 'cubic-bezier(0.4, 0, 1, 1)',
      });
    },
    finish(result) {
      done = true;
      writeBuffer('');
      missed = '';
      showMissed();
      if (kana !== null) {
        kana.classList.toggle('is-correct', result === 'correct');
        kana.classList.toggle('is-miss', result === 'miss');
      }
      if (kind === 'introduction') typed = letters.length;
      letters.forEach((letter) => {
        letter.classList.add('is-typed');
      });
      root.classList.add('is-done');
      place();
    },
    reset() {
      done = false;
      typed = 0;
      writeBuffer('');
      missed = '';
      showMissed();
      if (kana !== null) kana.classList.remove('is-correct', 'is-miss');
      letters.forEach((letter) => {
        letter.classList.remove('is-typed');
      });
      root.classList.remove('is-done');
      place();
      moveToToken(0);
    },
    setWindowFocus(on) {
      root.classList.toggle('is-blurred', !on);
    },
    setInputFocus(on) {
      root.classList.toggle('is-input-blurred', !on);
    },
    measure,
    destroy() {
      alive = false;
      observer?.disconnect();
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    },
  };
}
