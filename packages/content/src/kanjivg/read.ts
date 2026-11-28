import sax from 'sax';

/** A group of a KanjiVG file: a component it names and the strokes under it, in writing order. */
export interface KanjiVgGroup {
  /** `kvg:element`: the component, or the character itself for the root group. */
  element: string;
  /** `kvg:part`: set when the component is split into several groups (`日` of 由 in two parts). */
  part?: string;
  /** 0-based indexes of the group's strokes. */
  strokes: number[];
}

/** What the content build reads from one KanjiVG SVG file. */
export interface KanjiVgGlyph {
  /** The `d` of each stroke path, in writing order, as in the file. */
  strokes: string[];
  /** Where the number of each stroke stands, by stroke: `numbers[i]` belongs to stroke `i`. */
  numbers: [x: number, y: number][];
  /** Every group that names a component, in document order; the root group first. */
  groups: KanjiVgGroup[];
}

const TRANSLATE = /^matrix\(1 0 0 1 (-?[\d.]+) (-?[\d.]+)\)$/;

function attribute(node: sax.Tag | sax.QualifiedTag, name: string): string | undefined {
  const value = node.attributes[name];
  return typeof value === 'string' ? value : undefined;
}

/**
 * Reads a KanjiVG SVG (the `main` archive's format): the stroke paths of the `StrokePaths` group,
 * the groups with a `kvg:element` and the stroke numbers of the `StrokeNumbers` group.
 */
export function readKanjiVg(svg: string): KanjiVgGlyph {
  const parser = sax.parser(true, { trim: false });
  const strokes: string[] = [];
  const groups: KanjiVgGroup[] = [];
  const numbered = new Map<number, [number, number]>();
  // The open groups: the index in `groups` of a group that names a component, or null.
  const open: (number | null)[] = [];
  let section: 'paths' | 'numbers' | null = null;
  let text: { at: [number, number]; value: string } | null = null;

  parser.onopentag = (tag) => {
    const id = attribute(tag, 'id') ?? '';
    if (tag.name === 'g') {
      if (id.startsWith('kvg:StrokePaths_')) section = 'paths';
      else if (id.startsWith('kvg:StrokeNumbers_')) section = 'numbers';
      const element = section === 'paths' ? attribute(tag, 'kvg:element') : undefined;
      if (element === undefined) {
        open.push(null);
        return;
      }
      const part = attribute(tag, 'kvg:part');
      groups.push(part === undefined ? { element, strokes: [] } : { element, part, strokes: [] });
      open.push(groups.length - 1);
      return;
    }
    if (tag.name === 'path' && section === 'paths') {
      const d = attribute(tag, 'd');
      if (d === undefined) throw new Error(`path ${id} has no d`);
      const index = strokes.length;
      strokes.push(d);
      for (const g of open) if (g !== null) groups[g]?.strokes.push(index);
      return;
    }
    if (tag.name === 'text' && section === 'numbers') {
      const match = TRANSLATE.exec(attribute(tag, 'transform') ?? '');
      if (match === null) throw new Error('a stroke number without a translate transform');
      text = { at: [Number(match[1]), Number(match[2])], value: '' };
    }
  };
  parser.ontext = (value) => {
    if (text !== null) text.value += value;
  };
  parser.onclosetag = (name) => {
    if (name === 'g') {
      open.pop();
      if (open.length === 0) section = null;
    } else if (name === 'text' && text !== null) {
      numbered.set(Number(text.value.trim()), text.at);
      text = null;
    }
  };
  parser.write(svg).close();

  const numbers = strokes.map((_, i) => {
    const at = numbered.get(i + 1);
    if (at === undefined) throw new Error(`stroke ${i + 1} has no number`);
    return at;
  });
  if (numbered.size !== strokes.length) {
    throw new Error(`${numbered.size} stroke numbers for ${strokes.length} strokes`);
  }
  return { strokes, numbers, groups };
}
