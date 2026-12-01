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
} as const;

/** A sheet cell's width (px) in a row `width` wide, `gap` between cells (CSS grid's auto-fill). */
export function sheetCell(width: number, gap: number = GAP): number {
  const min = STILL_BOX.sheet.minCell;
  const columns = Math.max(2, Math.floor((width + gap) / (min + gap)));
  return Math.max(0, Math.floor((width - gap * (columns - 1)) / columns));
}
