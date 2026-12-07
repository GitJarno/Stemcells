// Pure state and undo/redo history for the photo markup studio. Every drawing action, text
// callout, erase, crop and rotate pushes a snapshot so the person can always step back.

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type MarkupTool = "pen" | "highlighter" | "arrow" | "rect" | "ellipse" | "text" | "eraser";

export type MarkupSize = "sm" | "md" | "lg";

export interface MarkupColorOption {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  /** Contrasting ink when this colour fills a text callout pill. */
  readonly ink: string;
}

export const MARKUP_COLORS: readonly MarkupColorOption[] = [
  { id: "red", label: "Red", value: "#FF3B30", ink: "#FFFFFF" },
  { id: "yellow", label: "Yellow", value: "#FFCC00", ink: "#1C1C1E" },
  { id: "blue", label: "Blue", value: "#0A84FF", ink: "#FFFFFF" },
  { id: "green", label: "Green", value: "#30D158", ink: "#1C1C1E" },
  { id: "white", label: "White", value: "#FFFFFF", ink: "#1C1C1E" },
  { id: "black", label: "Black", value: "#1C1C1E", ink: "#FFFFFF" },
];

export const DEFAULT_MARKUP_COLOR = MARKUP_COLORS[0]!.value;

export type MarkupItem =
  | {
      readonly kind: "stroke";
      readonly id: string;
      readonly tool: "pen" | "highlighter";
      readonly color: string;
      readonly width: number;
      readonly opacity: number;
      readonly points: readonly Point[];
    }
  | {
      readonly kind: "arrow";
      readonly id: string;
      readonly color: string;
      readonly width: number;
      readonly from: Point;
      readonly to: Point;
    }
  | {
      readonly kind: "rect";
      readonly id: string;
      readonly color: string;
      readonly width: number;
      readonly from: Point;
      readonly to: Point;
    }
  | {
      readonly kind: "ellipse";
      readonly id: string;
      readonly color: string;
      readonly width: number;
      readonly from: Point;
      readonly to: Point;
    }
  | {
      readonly kind: "text";
      readonly id: string;
      readonly color: string;
      readonly ink: string;
      readonly fontSize: number;
      readonly position: Point;
      readonly text: string;
    };

export interface MarkupSnapshot {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
  readonly items: readonly MarkupItem[];
  /** True once the underlying image itself was cropped or rotated. */
  readonly imageChanged: boolean;
}

export interface MarkupHistory {
  readonly past: readonly MarkupSnapshot[];
  readonly present: MarkupSnapshot;
  readonly future: readonly MarkupSnapshot[];
}

const MAX_HISTORY = 60;

export function createHistory(image: {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}): MarkupHistory {
  return {
    past: [],
    present: {
      uri: image.uri,
      width: image.width,
      height: image.height,
      items: [],
      imageChanged: false,
    },
    future: [],
  };
}

function pushSnapshot(history: MarkupHistory, next: MarkupSnapshot): MarkupHistory {
  const past = [...history.past, history.present].slice(-MAX_HISTORY);
  return { past, present: next, future: [] };
}

export function commitItems(history: MarkupHistory, items: readonly MarkupItem[]): MarkupHistory {
  if (items === history.present.items) return history;
  return pushSnapshot(history, { ...history.present, items });
}

export function commitImageChange(
  history: MarkupHistory,
  next: { readonly uri: string; readonly width: number; readonly height: number },
): MarkupHistory {
  return pushSnapshot(history, {
    uri: next.uri,
    width: next.width,
    height: next.height,
    items: [],
    imageChanged: true,
  });
}

export function clearItems(history: MarkupHistory): MarkupHistory {
  if (history.present.items.length === 0) return history;
  return commitItems(history, []);
}

export function undo(history: MarkupHistory): MarkupHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: MarkupHistory): MarkupHistory {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export const canUndo = (history: MarkupHistory): boolean => history.past.length > 0;
export const canRedo = (history: MarkupHistory): boolean => history.future.length > 0;
export const hasMarkupChanges = (history: MarkupHistory): boolean =>
  history.present.items.length > 0 || history.present.imageChanged;

const PEN_FRACTIONS: Readonly<Record<MarkupSize, number>> = {
  sm: 0.007,
  md: 0.013,
  lg: 0.024,
};

const HIGHLIGHTER_MULTIPLIER = 3.2;

/** Scales stroke thickness to the image's shorter side so strokes feel alike on screenshots and 12 MP photos. */
export function strokeWidthFor(
  tool: Exclude<MarkupTool, "text" | "eraser">,
  size: MarkupSize,
  imageWidth: number,
  imageHeight: number,
): number {
  const shortSide = Math.max(1, Math.min(imageWidth, imageHeight));
  const base = shortSide * PEN_FRACTIONS[size];
  return tool === "highlighter" ? base * HIGHLIGHTER_MULTIPLIER : base;
}

const TEXT_FRACTIONS: Readonly<Record<MarkupSize, number>> = {
  sm: 0.036,
  md: 0.048,
  lg: 0.064,
};

export function fontSizeFor(size: MarkupSize, imageWidth: number, imageHeight: number): number {
  const shortSide = Math.max(1, Math.min(imageWidth, imageHeight));
  return Math.max(14, Math.round(shortSide * TEXT_FRACTIONS[size]));
}

export function inkForColor(color: string): string {
  return MARKUP_COLORS.find((option) => option.value === color)?.ink ?? "#FFFFFF";
}
