// The hand-written tables of the package: tab-separated, without quotes, the columns named in the
// first line.

/** One cell of a row, by the name of its column. */
export type Cell = (column: string) => string;

/** The rows of a table: the cell of a column by its name in the first line. */
export function readTable(file: string, text: string, columns: readonly string[]): Cell[] {
  const [head = '', ...rows] = text.replace(/\n+$/, '').split('\n');
  const names = head.split('\t');
  for (const column of columns) {
    if (!names.includes(column)) throw new Error(`${file} has no column ${column}`);
  }
  return rows.map((row, index) => {
    const cells = row.split('\t');
    if (cells.length !== names.length) {
      throw new Error(`${file}, line ${index + 2}: ${cells.length} cells of ${names.length}`);
    }
    return (column) => cells[names.indexOf(column)] ?? '';
  });
}
