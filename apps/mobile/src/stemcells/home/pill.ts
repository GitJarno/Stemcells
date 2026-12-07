// Geometry and scroll-detent math for the home header's status capsule (`scope.tsx`):
// derives its max width from the header bar so the wordmark always stays clear, trims an
// overflowing capsule so the rightmost item visibly peeks into the right bleed, and maps
// horizontal scroll offset to discrete haptic ticks.

const PILL_FOLDER = 32;
const PILL_BATTERY = 32;
export const PILL_PLAN = 34;
export const PILL_GAP = 4;
export const PILL_STEP = PILL_PLAN + PILL_GAP;

/**
 * How far an overflowing capsule extends toward the glass's inner right curve while staying
 * inside the pill rim and keeping the left edge crisp.
 */
export const PILL_RIGHT_BLEED = 3;
/** Trailing inset inside the scrollable track so the last face rests symmetrically when scrolled to the end. */
export const PILL_END_PADDING = 6;

/**
 * Room reserved in the navigation bar beside the capsule's inner content:
 * 80pt wordmark, 24pt breathing gap, 40pt bar margins, and 12pt Liquid Glass rim chrome.
 */
const BAR_CHROME_AND_WORDMARK = 156;
/** Extra room taken when UIKit places a search button beside the capsule on an upright phone. */
const TRAILING_SEARCH_BUTTON = 48;
const PILL_MIN_WIDTH = 108;
const PILL_MAX_WIDTH = 224;
const PILL_MAX_WIDTH_WITH_SEARCH = 200;

/** Visible portion of the right-edge peeking item so overflow always reads unmistakably. */
const PEEK_MIN = 10;
const PEEK_TARGET = 18;
const PEEK_MAX = 26;

/** Maximum inner capsule width that keeps the wordmark clear on any bar or sidebar width. */
export function pillMaxWidth(barWidth: number, searchFollows: boolean): number {
  const reserved = BAR_CHROME_AND_WORDMARK + (searchFollows ? TRAILING_SEARCH_BUTTON : 0);
  const ceiling = searchFollows ? PILL_MAX_WIDTH_WITH_SEARCH : PILL_MAX_WIDTH;
  return Math.min(ceiling, Math.max(PILL_MIN_WIDTH, Math.floor(barWidth - reserved)));
}

function fitOverflowWidth(widths: ReadonlyArray<number>, maxWidth: number): number {
  let x = 0;
  let lastGood = maxWidth;
  for (const width of widths) {
    const start = x;
    const end = x + width;
    const peek = Math.min(PEEK_TARGET, Math.round(width * 0.55));
    const maxPeek = Math.min(PEEK_MAX, width - 8);
    if (start + peek <= maxWidth) lastGood = start + peek;
    if (maxWidth <= start) return lastGood;
    if (maxWidth < end) {
      const visible = maxWidth - start;
      if (visible >= PEEK_MIN && visible <= maxPeek) return maxWidth;
      return lastGood;
    }
    x = end + PILL_GAP;
  }
  return maxWidth;
}

export interface PillLayout {
  readonly contentWidth: number;
  readonly width: number;
  readonly maxScroll: number;
  readonly overflows: boolean;
  readonly itemCount: number;
}

/** Measures the capsule's faces and whether horizontal scrolling is needed. */
export function pillLayout(input: {
  readonly hasBattery: boolean;
  readonly planCount: number;
  readonly maxWidth: number;
}): PillLayout {
  const widths = [
    PILL_FOLDER,
    ...(input.hasBattery ? [PILL_BATTERY] : []),
    ...Array.from({ length: Math.max(0, input.planCount) }, () => PILL_PLAN),
  ];
  const contentWidth =
    widths.reduce((sum, each) => sum + each, 0) + Math.max(0, widths.length - 1) * PILL_GAP;
  const overflows = contentWidth > input.maxWidth;
  const width = overflows ? fitOverflowWidth(widths, input.maxWidth) : contentWidth;
  return {
    contentWidth,
    width,
    maxScroll: Math.max(0, contentWidth - width),
    overflows,
    itemCount: widths.length,
  };
}

/**
 * Discrete detent index for a horizontal scroll offset, firing one subtle haptic per item step
 * and still ticking when only a single item overflows.
 */
export function pillTickIndex(offsetX: number, maxScroll: number, step = PILL_STEP): number {
  "worklet";
  if (maxScroll <= 0 || step <= 0) return 0;
  const intervals = Math.max(1, Math.ceil(maxScroll / step));
  const detent = maxScroll / intervals;
  const clamped = Math.max(0, Math.min(maxScroll, offsetX));
  return Math.max(0, Math.min(intervals, Math.round(clamped / detent)));
}
