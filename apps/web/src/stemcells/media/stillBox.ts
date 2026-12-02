/**
 * A picture in a chat keeps one box from its first frame: the box comes from where the picture
 * stands, never from the picture, whose size arrives late (with its URL, or once it loads), so
 * nothing in the chat moves when a picture comes in. Plain numbers, so the phone draws the same.
 */

/** A picture in a reply's words is a frame; a picture a tool read or made is a tile. */
export type StillBoxKind = "frame" | "tile";

const TILE = 160;
const GAP = 8;

export const STILL_BOX = {
  /** 16:9 across the column, at most this wide (px), the whole picture inside, never enlarged. */
  frame: { maxWidth: 480, aspectRatio: 16 / 9 },
  /** A square at most this wide (px), the picture cropped to fill it; a tap opens it whole. */
  tile: { size: TILE },
  /**
   * Pictures viewed together are a sheet of equal tiles filling the row: as many as fit at
   * `minCell` or wider, at least two. `minCell` keeps a cell at most a lone tile's size.
   */
  sheet: { gap: GAP, minCell: (2 * TILE - GAP) / 3 },
  /**
   * A message's own pictures and videos are one set of equal squares (`mediaSet`): as many to a
   * row as fit at `minCell` or wider (two at least), never more than it holds, at most `maxCell`.
   */
  set: { gap: GAP, minCell: 128, maxCell: 192 },
} as const;

/** A sheet cell's width (px) in a row `width` wide, `gap` between cells (CSS grid's auto-fill). */
export function sheetCell(width: number, gap: number = GAP): number {
  const min = STILL_BOX.sheet.minCell;
  const columns = Math.max(2, Math.floor((width + gap) / (min + gap)));
  return Math.max(0, Math.floor((width - gap * (columns - 1)) / columns));
}

/**
 * A message's set of `count` pictures and videos in a row `width` wide: its columns and its
 * square cell (px). Rows are balanced, so four make two by two and five three and two.
 */
export function mediaSet(width: number, count: number, gap: number = GAP) {
  const { minCell, maxCell } = STILL_BOX.set;
  if (count <= 0 || width <= 0) return { columns: 0, cell: 0 };
  // Two a row at least, however narrow, so a narrow column never stacks tall squares.
  const fit = Math.max(Math.min(2, count), Math.floor((width + gap) / (minCell + gap)));
  const columns = Math.ceil(count / Math.ceil(count / Math.min(fit, count)));
  const cell = Math.floor((width - gap * (columns - 1)) / columns);
  return { columns, cell: Math.max(0, Math.min(maxCell, cell)) };
}
