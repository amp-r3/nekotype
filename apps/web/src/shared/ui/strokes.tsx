import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isObject } from '@nekotype/shared/runtime';
import { cx, useMediaQuery } from '../lib';
import { Button } from './button';
import { PlayIcon } from './icons';

/**
 * KanjiVG centre lines in a 109 × 109 box (CC BY-SA 3.0, Ulrich Apel). `s` is the path of
 * each stroke in writing order, `n` where its number stands, `small` a small kana, `kept` (origin
 * kanji only) the strokes the katakana kept.
 */
export type StrokeGlyph = {
  readonly s: readonly string[];
  readonly n?: readonly (readonly [x: number, y: number])[];
  readonly small?: boolean;
  readonly kept?: readonly number[];
};

/** A stroke chunk of the content pipeline (docs/spec/content.md "Strokes"), keyed by character. */
export type StrokeChunk = Readonly<Record<string, StrokeGlyph>>;

const isStrings = (value: unknown): boolean =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isPoint = (value: unknown): boolean =>
  Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number');

function isGlyph(value: unknown): value is StrokeGlyph {
  if (!isObject(value)) return false;
  const { s, n, small, kept } = value;
  return (
    isStrings(s) &&
    (n === undefined || (Array.isArray(n) && n.every(isPoint))) &&
    (small === undefined || typeof small === 'boolean') &&
    (kept === undefined || (Array.isArray(kept) && kept.every((item) => typeof item === 'number')))
  );
}

function isStrokeChunk(value: unknown): value is StrokeChunk {
  return isObject(value) && Object.values(value).every(isGlyph);
}

/** A loaded chunk as strokes; throws on another shape. */
export function readStrokeChunk(value: unknown): StrokeChunk {
  if (!isStrokeChunk(value)) throw new Error('A stroke chunk has another shape');
  return value;
}

/** The pen (design decision 174): units of the 109 box per ms, the shortest stroke and the lift between strokes, in ms. */
export const PEN = { speed: 0.16, min: 260, lift: 140 } as const;

// A small kana as it sits in writing: 70% from the bottom left (KanjiVG draws it full size).
const SMALL_SCALE = 0.7;
const SMALL_KANA = `translate(10 30) scale(${SMALL_SCALE})`;
const NARROW = '(max-width: 639px)';

export type StrokesProps = {
  readonly glyphs: readonly StrokeGlyph[];
  readonly numbers?: boolean;
  readonly boxed?: boolean;
  // 112px, 88px, and for an origin kanji 88px (56px below 640px).
  readonly size?: 'md' | 'sm' | 'origin';
  // Every stroke at once, nothing moves.
  readonly still?: boolean;
  // A new value draws the strokes again; above 0 the learner asked for it, so it draws under reduced
  // motion too (design decision 188).
  readonly run?: number;
  // The image's name; without one it is hidden from a screen reader.
  readonly label?: string;
};

/**
 * Kana or an origin kanji drawn stroke after stroke (design decisions 169, 174). The animation is
 * the stylesheet's (`strokes.css`, which the user of the component links); this sets when each
 * stroke starts and how long it takes. Under reduced motion the stylesheet shows everything at once,
 * unless the learner asked for the drawing: a `run` above 0 (design decision 188).
 */
export function Strokes({
  glyphs,
  numbers = false,
  boxed = false,
  size,
  still = false,
  run = 0,
  label,
}: StrokesProps): JSX.Element {
  const box = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (still) return;
    let at = 0;
    box.current?.querySelectorAll('svg').forEach((svg, glyph) => {
      const scale = glyphs[glyph]?.small === true ? SMALL_SCALE : 1;
      const marks = svg.querySelectorAll<SVGTextElement>('.nk-strokes__n');
      svg.querySelectorAll<SVGPathElement>('.nk-strokes__s').forEach((path, stroke) => {
        const ms = Math.max(PEN.min, Math.round((path.getTotalLength() * scale) / PEN.speed));
        path.style.animationDelay = `${at}ms`;
        path.style.animationDuration = `${ms}ms`;
        const mark = marks[stroke];
        if (mark !== undefined) mark.style.animationDelay = `${at}ms`;
        at += ms + PEN.lift;
      });
    });
  }, [glyphs, run, still]);

  return (
    <span
      ref={box}
      className={cx(
        'nk-strokes',
        boxed && 'is-boxed',
        size !== undefined && `is-${size}`,
        still && 'is-still',
        run > 0 && 'is-asked',
      )}
      {...(label !== undefined
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true as const })}
    >
      {glyphs.map((glyph, at) => (
        // A new `run` is a new element, so its animations start over.
        <svg key={`${at}-${run}`} viewBox="0 0 109 109" aria-hidden="true">
          <g {...(glyph.small === true ? { transform: SMALL_KANA } : {})}>
            {glyph.s.map((d, stroke) => (
              <path
                key={stroke}
                d={d}
                pathLength={1}
                className={cx('nk-strokes__s', glyph.kept?.includes(stroke) === true && 'is-kept')}
              />
            ))}
            {numbers &&
              glyph.n?.map(([x, y], stroke) => (
                <text key={`n${stroke}`} x={x} y={y} className="nk-strokes__n">
                  {stroke + 1}
                </text>
              ))}
          </g>
        </svg>
      ))}
    </span>
  );
}

export type StrokeOrderProps = {
  // Null while the data loads and after a failure: the place keeps its size and holds nothing.
  readonly glyphs: readonly StrokeGlyph[] | null;
  readonly label?: string;
  readonly drawLabel: string;
  readonly still?: boolean;
  // What stands right of the boxes; `draw` then stands under it (design decision 186).
  readonly aside?: ComponentChildren;
  // The button that stands before `draw`: `listen` of the kana details (P10 plan, D14).
  readonly listen?: ComponentChildren;
  // Two boxes, also while `glyphs` is null: a kana of two characters.
  readonly pair?: boolean;
};

/**
 * The stroke order of a kana in its details (design decisions 174, 188): each glyph boxed and numbered,
 * drawn on appearing and again by `draw`; under reduced motion it appears still and only `draw` draws it.
 * With `aside` the buttons stand under it; where there is no room for them, below 640px and beside
 * two boxes, they stand in a row under the boxes and the aside.
 */
export function StrokeOrder({
  glyphs,
  label,
  drawLabel,
  still = false,
  aside,
  listen,
  pair = false,
}: StrokeOrderProps): JSX.Element {
  const [run, setRun] = useState(0);
  const narrow = useMediaQuery(NARROW);
  const size = narrow ? 'sm' : 'md';
  const beside = aside !== undefined && aside !== null;
  const stacked = beside && (narrow || pair);
  const buttons = (
    <div className="nk-stroke-order__buttons">
      {listen}
      <Button
        size="sm"
        disabled={glyphs === null}
        onClick={() => {
          setRun((value) => value + 1);
        }}
      >
        <PlayIcon />
        {drawLabel}
      </Button>
    </div>
  );
  const boxes = (
    <>
      {glyphs === null ? (
        <span className={`nk-strokes is-boxed is-empty is-${size}`} aria-hidden="true">
          <svg viewBox="0 0 109 109" />
        </span>
      ) : (
        <Strokes
          glyphs={glyphs}
          numbers
          boxed
          size={size}
          run={run}
          still={still}
          {...(label !== undefined ? { label } : {})}
        />
      )}
      {beside && (
        <div className="nk-stroke-order__aside">
          <div className="nk-stroke-order__text">{aside}</div>
          {!stacked && buttons}
        </div>
      )}
    </>
  );

  return (
    <div className={beside && !stacked ? 'nk-stroke-order is-aside' : 'nk-stroke-order'}>
      {stacked ? <div className="nk-stroke-order__row">{boxes}</div> : boxes}
      {(!beside || stacked) && buttons}
    </div>
  );
}
