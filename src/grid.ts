export type Grid = { columns: number; rows: number };

export function calculateGrid(count: number, columns?: number, rows?: number): Grid {
  if (!Number.isInteger(count) || count < 1) throw new Error('The album has no supported assets');
  if (columns && rows) {
    if (columns * rows < count) throw new Error(`A ${columns} × ${rows} grid cannot fit ${count} assets`);
    return { columns, rows };
  }
  if (columns) return { columns, rows: Math.ceil(count / columns) };
  if (rows) return { columns: Math.ceil(count / rows), rows };
  const autoColumns = Math.ceil(Math.sqrt(count));
  return { columns: autoColumns, rows: Math.ceil(count / autoColumns) };
}
