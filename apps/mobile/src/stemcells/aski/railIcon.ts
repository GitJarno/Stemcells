// Aski's face for a native bar button, which draws an image and no view (`railItem.ts`): the
// canon's lobes with the eyes cut out, as a PNG's alpha for the bar to tint like its own glyphs,
// and a dot at its shoulder when Aski has answered. Pure.

import { pngOf, pngUri } from "../cell/png";
import { BLOCK_WIDTH, EYES, LOBES } from "./kit";

/** The figure's height in the bar, points: beside New Cell's glyph it reads as its kin. */
export const RAIL_FIGURE = 24;
/**
 * The answered dot's radius and the clear ring round it, of the figure's height, and the margin
 * the image keeps on every side, both faces alike, so the dot stands clear of the eyes and the
 * figure stays put as it comes and goes.
 */
const DOT = { radius: 0.11, ring: 0.06, margin: 0.12 } as const;
/** Samples a side in each pixel: the lobes' edges come out in 16 steps of alpha. */
const SAMPLES = 4;
const LEVELS = "123456789abcdefg";
const PALETTE: Readonly<Record<string, string>> = Object.fromEntries(
  [...LEVELS].map((level, at) => [
    level,
    `#ffffff${Math.round((255 * (at + 1)) / LEVELS.length)
      .toString(16)
      .padStart(2, "0")}`,
  ]),
);

const left = Math.min(...LOBES.map((lobe) => lobe.x - lobe.r));
const right = Math.max(...LOBES.map((lobe) => lobe.x + lobe.r));
const top = Math.min(...LOBES.map((lobe) => lobe.y - lobe.r));
const bottom = Math.max(...LOBES.map((lobe) => lobe.y + lobe.r));

const inBody = (x: number, y: number): boolean =>
  LOBES.some((lobe) => (x - lobe.x) ** 2 + (y - lobe.y) ** 2 <= lobe.r ** 2);
const inEye = (x: number, y: number): boolean =>
  EYES.centers.some(
    ([cx, cy]) =>
      Math.abs(x - cx) <= (BLOCK_WIDTH * EYES.height) / 2 && Math.abs(y - cy) <= EYES.height / 2,
  );

/**
 * Aski `height` pixels tall, in its margin, as rows of alpha levels (`.` clear), with the answered
 * dot or without.
 */
export function askiRows(height: number, dot: boolean): string[] {
  const unit = (bottom - top) / height;
  const margin = Math.round(DOT.margin * height);
  const width = Math.ceil((right - left) / unit) + 2 * margin;
  const radius = DOT.radius * height;
  const ring = radius + DOT.ring * height;
  const rows: string[] = [];
  for (let py = 0; py < height + 2 * margin; py++) {
    let row = "";
    for (let px = 0; px < width; px++) {
      let inked = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = px + (sx + 0.5) / SAMPLES;
          const y = py + (sy + 0.5) / SAMPLES;
          const fromDot = dot ? Math.hypot(x - (width - radius), y - radius) : Infinity;
          if (fromDot <= radius) inked++;
          else if (fromDot > ring) {
            const cx = left + (x - margin) * unit;
            const cy = top + (y - margin) * unit;
            if (inBody(cx, cy) && !inEye(cx, cy)) inked++;
          }
        }
      }
      const level = Math.round((inked * LEVELS.length) / SAMPLES ** 2);
      row += level === 0 ? "." : LEVELS[level - 1]!;
    }
    rows.push(row);
  }
  return rows;
}

export interface RailImage {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

const faces = new Map<string, RailImage>();

/** Aski's face for the bar on a screen of `pixelRatio` pixels to the point, drawn once each way. */
export function askiFace(dot: boolean, pixelRatio: number): RailImage {
  const scale = Math.max(1, Math.round(pixelRatio));
  const key = `${dot}:${scale}`;
  let face = faces.get(key);
  if (face === undefined) {
    const rows = askiRows(RAIL_FIGURE * scale, dot);
    face = {
      uri: pngUri(pngOf(rows, PALETTE, 1)),
      width: (rows[0]?.length ?? 0) / scale,
      height: rows.length / scale,
      scale,
    };
    faces.set(key, face);
  }
  return face;
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** A PNG data URI's width and height in pixels, read from its header; null if it isn't one. */
export function pngSize(uri: string): { readonly width: number; readonly height: number } | null {
  const data = uri.slice(uri.indexOf(",") + 1, uri.indexOf(",") + 33);
  if (!uri.startsWith("data:image/png;base64,") || data.length < 32) return null;
  const bytes: number[] = [];
  for (let at = 0; at < 32; at += 4) {
    const n = [0, 1, 2, 3].reduce((sum, i) => (sum << 6) | BASE64.indexOf(data[at + i]!), 0);
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  const word = (at: number) =>
    ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
  return { width: word(16), height: word(20) };
}

/** A Cell's still (`cell/still.ts`) fitted to the bar: as tall or as wide as Aski's figure. */
export function cellFace(uri: string, pixelRatio: number): RailImage | null {
  const size = pngSize(uri);
  if (size === null || size.width === 0 || size.height === 0) return null;
  const fit = (RAIL_FIGURE + 2) / Math.max(size.width, size.height);
  return {
    uri,
    width: size.width * fit,
    height: size.height * fit,
    scale: Math.max(1, Math.round(pixelRatio)),
  };
}
