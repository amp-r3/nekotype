// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { PEN, StrokeOrder, Strokes, type StrokeGlyph } from './strokes';

// The length of a path is the number its data names: happy-dom has no geometry.
const stroke = (length: number): string => `M0,0h${length}`;

const NU: StrokeGlyph = {
  s: [stroke(64), stroke(288)],
  n: [
    [10, 20],
    [30, 40],
  ],
};
// き and a small ゃ.
const YOON: readonly StrokeGlyph[] = [
  { s: [stroke(64)], n: [[1, 2]] },
  { s: [stroke(160)], n: [[3, 4]], small: true },
];

describe('strokes', () => {
  const container = document.createElement('div');

  beforeEach(() => {
    document.body.append(container);
    vi.spyOn(SVGPathElement.prototype, 'getTotalLength').mockImplementation(function (
      this: SVGPathElement,
    ) {
      return Number(this.getAttribute('d')?.split('h')[1]);
    });
  });

  afterEach(() => {
    render(null, container);
    container.remove();
    vi.restoreAllMocks();
  });

  const mount = async (node: Parameters<typeof render>[0]): Promise<void> => {
    await act(() => {
      render(node, container);
    });
  };
  const paths = (): SVGPathElement[] => [
    ...container.querySelectorAll<SVGPathElement>('.nk-strokes__s'),
  ];
  const timing = (): string[] =>
    paths().map((path) => `${path.style.animationDelay} ${path.style.animationDuration}`);
  const delays = (): string[] =>
    [...container.querySelectorAll<SVGTextElement>('.nk-strokes__n')].map(
      (mark) => mark.style.animationDelay,
    );
  const button = (): HTMLButtonElement => {
    const found = container.querySelector('button');
    if (found === null) throw new Error('no button');
    return found;
  };

  it('draws the strokes in order at one pen speed, each number with its stroke', async () => {
    await mount(<StrokeOrder glyphs={[NU]} label="stroke order: ぬ" drawLabel="draw" />);
    const image = container.querySelector('[role="img"]');
    expect(image?.getAttribute('aria-label')).toBe('stroke order: ぬ');
    expect(paths().map((path) => path.getAttribute('d'))).toEqual(NU.s);
    expect(paths()[0]?.getAttribute('pathLength')).toBe('1');
    expect([...container.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['1', '2']);
    expect(container.querySelector('text')?.getAttribute('x')).toBe('10');
    // 64 units at 0.16 a ms are 400 ms; the second stroke starts after the lift and takes 1800 ms.
    expect(PEN).toEqual({ speed: 0.16, min: 260, lift: 140 });
    expect(timing()).toEqual(['0ms 400ms', '540ms 1800ms']);
    expect(delays()).toEqual(['0ms', '540ms']);
  });

  it('gives no stroke less than the pen’s shortest time', async () => {
    await mount(<Strokes glyphs={[{ s: [stroke(4), stroke(64)] }]} />);
    expect(timing()).toEqual(['0ms 260ms', '400ms 400ms']);
  });

  it('boxes the glyphs of a yōon, draws them in turn and scales the small kana', async () => {
    await mount(<StrokeOrder glyphs={YOON} drawLabel="draw" />);
    expect(container.querySelectorAll('.nk-strokes.is-boxed.is-md svg')).toHaveLength(2);
    const groups = [...container.querySelectorAll('g')];
    expect(groups.map((g) => g.getAttribute('transform'))).toEqual([
      null,
      'translate(10 30) scale(0.7)',
    ]);
    // The small kana's stroke is 70% as long: 160 × 0.7 / 0.16.
    expect(timing()).toEqual(['0ms 400ms', '540ms 700ms']);
  });

  it('draw draws again, and says it was asked for', async () => {
    await mount(<StrokeOrder glyphs={[NU]} drawLabel="draw" />);
    const before = paths()[0];
    expect(button().textContent).toBe('draw');
    // Opening draws by itself, so under reduced motion the stylesheet keeps it still.
    expect(container.querySelector('.nk-strokes.is-asked')).toBeNull();
    await act(() => {
      button().click();
    });
    // New elements, so the stylesheet's animations start over, under reduced motion too (decision 188).
    expect(paths()[0]).not.toBe(before);
    expect(container.querySelector('.nk-strokes.is-asked')).not.toBeNull();
    expect(timing()).toEqual(['0ms 400ms', '540ms 1800ms']);
  });

  it('keeps the place and disables draw without data', async () => {
    await mount(<StrokeOrder glyphs={null} drawLabel="draw" />);
    expect(container.querySelectorAll('.nk-strokes.is-boxed.is-empty.is-md svg')).toHaveLength(1);
    expect(paths()).toHaveLength(0);
    expect(button().disabled).toBe(true);
  });

  it('puts `listen` before `draw` and keeps both and the drawing through a change of layout', async () => {
    const extra = <button type="button">listen</button>;
    const show = (aside: string | null, pair: boolean): Promise<void> =>
      mount(
        <StrokeOrder glyphs={[NU]} drawLabel="draw" aside={aside} listen={extra} pair={pair} />,
      );
    await show(null, false);
    const buttons = [...container.querySelectorAll('button')];
    const drawn = paths()[0];
    expect(buttons.map((each) => each.textContent)).toEqual(['listen', 'draw']);
    for (const [pair, classes] of [
      [false, 'nk-stroke-order is-aside'],
      [true, 'nk-stroke-order is-aside is-stacked'],
    ] as const) {
      await show('hint', pair);
      expect(container.firstElementChild?.className).toBe(classes);
      expect([...container.querySelectorAll('button')]).toEqual(buttons);
      expect(paths()[0]).toBe(drawn);
    }
  });

  it('keeps two places without data for a kana of two characters', async () => {
    await mount(<StrokeOrder glyphs={null} drawLabel="draw" pair />);
    expect(container.querySelectorAll('.nk-strokes.is-empty svg')).toHaveLength(2);
  });

  it('sets no timing when still', async () => {
    await mount(<StrokeOrder glyphs={[NU]} still drawLabel="draw" />);
    expect(container.querySelector('.nk-strokes.is-still')).not.toBeNull();
    expect(timing()).toEqual([' ', ' ']);
  });

  it('draws an origin kanji without a box or numbers, the kept strokes apart, and once', async () => {
    const origin: StrokeGlyph = { s: [stroke(64), stroke(64), stroke(64)], kept: [0, 1] };
    await mount(<Strokes glyphs={[origin]} size="origin" />);
    expect(container.querySelector('.nk-strokes')?.className).toBe('nk-strokes is-origin');
    expect(container.querySelectorAll('text')).toHaveLength(0);
    expect(paths().map((path) => path.classList.contains('is-kept'))).toEqual([true, true, false]);
    expect(container.querySelector('.nk-strokes')?.getAttribute('aria-hidden')).toBe('true');
    const drawn = paths()[0];
    await mount(<Strokes glyphs={[origin]} size="origin" />);
    // A render with the same run keeps the elements: nothing starts over.
    expect(paths()[0]).toBe(drawn);
  });

  it('draws the kept strokes of an origin in eye over its fur-dim', () => {
    const css = readFileSync(join(process.cwd(), 'src/shared/ui/strokes.css'), 'utf-8');
    // The kept rule must be more specific than `.nk-strokes.is-origin .nk-strokes__s` (decision 169).
    expect(css).toMatch(/\.nk-strokes\.is-origin \.nk-strokes__s\s*\{\s*stroke: var\(--fur-dim\);/);
    expect(css).toMatch(
      /\.nk-strokes\.is-origin \.nk-strokes__s\.is-kept\s*\{\s*stroke: var\(--eye\);/,
    );
  });

  it('shows every stroke at once under reduced motion, unless draw asked for the drawing', () => {
    const css = readFileSync(join(process.cwd(), 'src/shared/ui/strokes.css'), 'utf-8');
    const from = css.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(from).toBeGreaterThan(-1);
    const reduced = css.slice(from, css.indexOf('@media (max-width', from));
    expect(reduced).toMatch(
      /\.nk-strokes:not\(\.is-asked\) \.nk-strokes__s\s*\{\s*animation: none;\s*stroke-dashoffset: 0;/,
    );
    expect(reduced).toMatch(
      /\.nk-strokes:not\(\.is-asked\) \.nk-strokes__n\s*\{\s*animation: none;\s*opacity: 1;/,
    );
  });
});
