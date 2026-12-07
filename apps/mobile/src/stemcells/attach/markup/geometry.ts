// Pure geometry for the photo markup studio: smooth midpoint Bézier strokes, proportional
// arrowheads, object hit-testing for the eraser, viewport/zoom coordinate mapping, and crop bounds.

import type { MarkupItem, Point } from "./model";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CanvasTransform {
  readonly scale: number;
  readonly translateX: number;
  readonly translateY: number;
}

export const IDENTITY_TRANSFORM: CanvasTransform = {
  scale: 1,
  translateX: 0,
  translateY: 0,
};

const round = (n: number): number => Math.round(n * 100) / 100;

export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Rejects sub-threshold jitter points so freehand SVG paths stay crisp and light. */
export function shouldAppendPoint(last: Point, next: Point, minDistance: number): boolean {
  return distanceBetween(last, next) >= minDistance;
}

/**
 * Turns sampled finger points into a smooth SVG quadratic Bézier path using midpoint
 * interpolation. A single tap renders as a micro-segment so round linecaps paint a clean dot.
 */
export function smoothPath(points: readonly Point[]): string {
  const first = points[0];
  if (!first) return "";
  if (points.length === 1) {
    return `M ${round(first.x)} ${round(first.y)} L ${round(first.x + 0.01)} ${round(first.y)}`;
  }
  const second = points[1]!;
  if (points.length === 2) {
    return `M ${round(first.x)} ${round(first.y)} L ${round(second.x)} ${round(second.y)}`;
  }
  let path = `M ${round(first.x)} ${round(first.y)}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index]!;
    const next = points[index + 1]!;
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    path += ` Q ${round(current.x)} ${round(current.y)} ${round(midX)} ${round(midY)}`;
  }
  const last = points[points.length - 1]!;
  path += ` L ${round(last.x)} ${round(last.y)}`;
  return path;
}

/**
 * Builds the shaft and open-chevron arrowhead path for an arrow pointing from `from` to `to`.
 * The chevron wings scale with `strokeWidth` and stay bounded so short drags still look sharp.
 */
export function arrowPaths(
  from: Point,
  to: Point,
  strokeWidth: number,
): { readonly shaft: string; readonly head: string } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const shaft = `M ${round(from.x)} ${round(from.y)} L ${round(to.x)} ${round(to.y)}`;
  if (length < 0.5) {
    return { shaft, head: "" };
  }
  const headLength = Math.min(length * 0.45, Math.max(strokeWidth * 3.4, 10));
  const angle = Math.atan2(dy, dx);
  const spread = Math.PI / 6.2;
  const left: Point = {
    x: to.x - headLength * Math.cos(angle - spread),
    y: to.y - headLength * Math.sin(angle - spread),
  };
  const right: Point = {
    x: to.x - headLength * Math.cos(angle + spread),
    y: to.y - headLength * Math.sin(angle + spread),
  };
  const head = `M ${round(left.x)} ${round(left.y)} L ${round(to.x)} ${round(to.y)} L ${round(right.x)} ${round(right.y)}`;
  return { shaft, head };
}

export function rectOf(from: Point, to: Point): Rect {
  const x = Math.min(from.x, to.x);
  const y = Math.min(from.y, to.y);
  return {
    x,
    y,
    width: Math.abs(to.x - from.x),
    height: Math.abs(to.y - from.y),
  };
}

export function ellipseOf(
  from: Point,
  to: Point,
): {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
} {
  const rect = rectOf(from, to);
  return {
    cx: rect.x + rect.width / 2,
    cy: rect.y + rect.height / 2,
    rx: rect.width / 2,
    ry: rect.height / 2,
  };
}

/** Approximate box for a text callout pill in image pixels, used for both rendering and hit-testing. */
export function textCalloutBounds(item: Extract<MarkupItem, { readonly kind: "text" }>): Rect {
  const lines = item.text.split("\n");
  const longest = lines.reduce((max, line) => Math.max(max, line.length), 1);
  const padX = item.fontSize * 0.55;
  const padY = item.fontSize * 0.34;
  const width = Math.max(item.fontSize * 1.4, longest * item.fontSize * 0.58) + padX * 2;
  const lineHeight = item.fontSize * 1.24;
  const height = lines.length * lineHeight + padY * 2;
  return {
    x: item.position.x - width / 2,
    y: item.position.y - height / 2,
    width,
    height,
  };
}

function pointToSegmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return distanceBetween(point, a);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

export function hitTestItem(item: MarkupItem, point: Point, hitRadius: number): boolean {
  switch (item.kind) {
    case "stroke": {
      const tolerance = hitRadius + item.width / 2;
      if (item.points.length === 0) return false;
      if (item.points.length === 1) {
        return distanceBetween(point, item.points[0]!) <= tolerance;
      }
      for (let index = 1; index < item.points.length; index += 1) {
        if (
          pointToSegmentDistance(point, item.points[index - 1]!, item.points[index]!) <= tolerance
        ) {
          return true;
        }
      }
      return false;
    }
    case "arrow": {
      const tolerance = hitRadius + item.width / 2;
      return pointToSegmentDistance(point, item.from, item.to) <= tolerance;
    }
    case "rect": {
      const rect = rectOf(item.from, item.to);
      const tolerance = hitRadius + item.width / 2;
      const topLeft: Point = { x: rect.x, y: rect.y };
      const topRight: Point = { x: rect.x + rect.width, y: rect.y };
      const bottomRight: Point = { x: rect.x + rect.width, y: rect.y + rect.height };
      const bottomLeft: Point = { x: rect.x, y: rect.y + rect.height };
      return (
        pointToSegmentDistance(point, topLeft, topRight) <= tolerance ||
        pointToSegmentDistance(point, topRight, bottomRight) <= tolerance ||
        pointToSegmentDistance(point, bottomRight, bottomLeft) <= tolerance ||
        pointToSegmentDistance(point, bottomLeft, topLeft) <= tolerance
      );
    }
    case "ellipse": {
      const { cx, cy, rx, ry } = ellipseOf(item.from, item.to);
      const tolerance = hitRadius + item.width / 2;
      if (rx < 1 || ry < 1) return distanceBetween(point, { x: cx, y: cy }) <= tolerance;
      const outerX = rx + tolerance;
      const outerY = ry + tolerance;
      const innerX = Math.max(0.01, rx - tolerance);
      const innerY = Math.max(0.01, ry - tolerance);
      const dx = point.x - cx;
      const dy = point.y - cy;
      const outsideInner =
        rx <= tolerance ||
        ry <= tolerance ||
        (dx * dx) / (innerX * innerX) + (dy * dy) / (innerY * innerY) >= 1;
      const insideOuter = (dx * dx) / (outerX * outerX) + (dy * dy) / (outerY * outerY) <= 1;
      return insideOuter && outsideInner;
    }
    case "text": {
      const box = textCalloutBounds(item);
      return (
        point.x >= box.x - hitRadius &&
        point.x <= box.x + box.width + hitRadius &&
        point.y >= box.y - hitRadius &&
        point.y <= box.y + box.height + hitRadius
      );
    }
  }
}

/** Removes every annotation touched at `point`, returning the original array when nothing matched. */
export function eraseAtPoint(
  items: readonly MarkupItem[],
  point: Point,
  hitRadius: number,
): readonly MarkupItem[] {
  let removed = false;
  const kept = items.filter((item) => {
    if (hitTestItem(item, point, hitRadius)) {
      removed = true;
      return false;
    }
    return true;
  });
  return removed ? kept : items;
}

/** Fits an image of `imageWidth × imageHeight` centered inside a container of `boxWidth × boxHeight`. */
export function fitImageInBox(
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number,
): Rect {
  if (imageWidth <= 0 || imageHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    x: (boxWidth - width) / 2,
    y: (boxHeight - height) / 2,
    width,
    height,
  };
}

/**
 * Maps a touch point relative to the viewport container into clamped image pixel coordinates,
 * inverting any active pinch-zoom and pan centered on the viewport.
 */
export function screenToImagePoint(
  touch: Point,
  viewport: { readonly width: number; readonly height: number },
  fitted: Rect,
  image: { readonly width: number; readonly height: number },
  transform: CanvasTransform = IDENTITY_TRANSFORM,
): Point {
  if (fitted.width <= 0 || fitted.height <= 0 || transform.scale <= 0) {
    return { x: 0, y: 0 };
  }
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  const unzoomedX = (touch.x - cx - transform.translateX) / transform.scale + cx;
  const unzoomedY = (touch.y - cy - transform.translateY) / transform.scale + cy;
  const normX = Math.max(0, Math.min(1, (unzoomedX - fitted.x) / fitted.width));
  const normY = Math.max(0, Math.min(1, (unzoomedY - fitted.y) / fitted.height));
  return {
    x: normX * image.width,
    y: normY * image.height,
  };
}

export interface CropRect {
  /** Normalized 0..1 coordinates relative to the image. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };

export type CropHandle = "tl" | "tr" | "bl" | "br" | "move";

const MIN_CROP_FRACTION = 0.12;

export function clampCropRect(rect: CropRect): CropRect {
  const width = Math.max(MIN_CROP_FRACTION, Math.min(1, rect.width));
  const height = Math.max(MIN_CROP_FRACTION, Math.min(1, rect.height));
  const x = Math.max(0, Math.min(1 - width, rect.x));
  const y = Math.max(0, Math.min(1 - height, rect.y));
  return { x, y, width, height };
}

export function dragCropHandle(
  start: CropRect,
  handle: CropHandle,
  dxNorm: number,
  dyNorm: number,
): CropRect {
  if (handle === "move") {
    return clampCropRect({ ...start, x: start.x + dxNorm, y: start.y + dyNorm });
  }
  let left = start.x;
  let right = start.x + start.width;
  let top = start.y;
  let bottom = start.y + start.height;

  if (handle === "tl" || handle === "bl") {
    left = Math.max(0, Math.min(right - MIN_CROP_FRACTION, left + dxNorm));
  }
  if (handle === "tr" || handle === "br") {
    right = Math.min(1, Math.max(left + MIN_CROP_FRACTION, right + dxNorm));
  }
  if (handle === "tl" || handle === "tr") {
    top = Math.max(0, Math.min(bottom - MIN_CROP_FRACTION, top + dyNorm));
  }
  if (handle === "bl" || handle === "br") {
    bottom = Math.min(1, Math.max(top + MIN_CROP_FRACTION, bottom + dyNorm));
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function isFullCrop(rect: CropRect): boolean {
  return rect.x <= 0.002 && rect.y <= 0.002 && rect.width >= 0.996 && rect.height >= 0.996;
}

export function cropRectToPixels(
  rect: CropRect,
  imageWidth: number,
  imageHeight: number,
): {
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
} {
  const clamped = clampCropRect(rect);
  const originX = Math.max(0, Math.min(imageWidth - 1, Math.round(clamped.x * imageWidth)));
  const originY = Math.max(0, Math.min(imageHeight - 1, Math.round(clamped.y * imageHeight)));
  const width = Math.max(1, Math.min(imageWidth - originX, Math.round(clamped.width * imageWidth)));
  const height = Math.max(
    1,
    Math.min(imageHeight - originY, Math.round(clamped.height * imageHeight)),
  );
  return { originX, originY, width, height };
}
