import type { GridLayoutItem } from './model';

/**
 * The empty spaces of a Dashboard in Libera (roadmap 32b, docs/design/modifica/dashboard-modifica.html):
 * a space where there is no card but a card further down, in the same columns, that could rise into it.
 * The space after the last card of a column is not one: nothing would close it.
 */
export type GridLayoutGap = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};

const overlaps = (a: GridLayoutItem, b: GridLayoutItem) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function occupancy(items: readonly GridLayoutItem[], cols: number, rows: number) {
  const cells = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
  for (const item of items) {
    for (let row = Math.max(0, item.y); row < Math.min(rows, item.y + item.h); row += 1) {
      for (let col = Math.max(0, item.x); col < Math.min(cols, item.x + item.w); col += 1) cells[row][col] = true;
    }
  }
  return cells;
}

/**
 * The cards below the space rise into it, by its height at most, and the cards below them follow:
 * nothing moves sideways, nothing passes over another card, and the other spaces stay.
 */
export function closeLayoutGap(items: readonly GridLayoutItem[], gap: Pick<GridLayoutGap, 'x' | 'y' | 'w' | 'h'>): GridLayoutItem[] {
  const result = items.map((item) => ({ ...item }));
  let left = gap.x;
  let right = gap.x + gap.w;
  const below = result.filter((item) => item.y >= gap.y).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const item of below) {
    if (item.x >= right || item.x + item.w <= left) continue;
    const others = result.filter((other) => other !== item);
    let y = item.y;
    const highest = Math.max(0, item.y - gap.h);
    while (y > highest && !others.some((other) => overlaps({ ...item, y: y - 1 }, other))) y -= 1;
    if (y !== item.y) {
      item.y = y;
      left = Math.min(left, item.x);
      right = Math.max(right, item.x + item.w);
    }
  }
  return result;
}

/**
 * The spaces to show in Modifica, as rectangles of cells. `shown` is what is drawn now (a light that is on
 * is wider on screen): a space is one only where it is empty both in the layout and on screen.
 */
export function findLayoutGaps(items: readonly GridLayoutItem[], cols: number, shown: readonly GridLayoutItem[] = items): GridLayoutGap[] {
  const rows = items.reduce((max, item) => Math.max(max, item.y + item.h), 0);
  if (rows === 0 || cols <= 0) return [];
  const taken = occupancy(items, cols, rows);
  const drawn = occupancy(shown, cols, rows);
  // A cell is a space when a card lies somewhere below it in its column.
  const isSpace = taken.map(() => new Array<boolean>(cols).fill(false));
  for (let col = 0; col < cols; col += 1) {
    let cardBelow = false;
    for (let row = rows - 1; row >= 0; row -= 1) {
      if (taken[row][col]) cardBelow = true;
      else isSpace[row][col] = cardBelow && !drawn[row][col];
    }
  }
  const used = taken.map(() => new Array<boolean>(cols).fill(false));
  const free = (row: number, col: number) => isSpace[row][col] && !used[row][col];
  const gaps: GridLayoutGap[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!free(row, col)) continue;
      let w = 1;
      while (col + w < cols && free(row, col + w)) w += 1;
      let h = 1;
      while (row + h < rows && Array.from({ length: w }, (_, i) => free(row + h, col + i)).every(Boolean)) h += 1;
      for (let r = row; r < row + h; r += 1) for (let c = col; c < col + w; c += 1) used[r][c] = true;
      const gap = { id: `gap:${col}:${row}`, x: col, y: row, w, h };
      // Only a space that its × can close: a card below it has to be able to rise.
      const closed = closeLayoutGap(items, gap);
      if (closed.some((item, index) => item.y !== items[index].y)) gaps.push(gap);
    }
  }
  return gaps;
}
