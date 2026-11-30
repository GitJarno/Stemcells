/**
 * A picture in a chat keeps one box from its first frame: the box comes from where the picture
 * stands, never from the picture, whose size arrives late (with its URL, or once it loads), so
 * nothing in the chat moves when a picture comes in. Plain numbers, so the phone draws the same.
 */

/** A picture in a reply's words is a frame; a picture a tool read or made is a tile. */
export type StillBoxKind = "frame" | "tile";

export const STILL_BOX = {
  /** 16:9 across the column, at most this wide (px), the whole picture inside, never enlarged. */
  frame: { maxWidth: 480, aspectRatio: 16 / 9 },
  /** A square at most this wide (px), the picture cropped to fill it; a tap opens it whole. */
  tile: { size: 160 },
} as const;
