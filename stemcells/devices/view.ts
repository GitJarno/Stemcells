// What Usage › Devices draws from a summary, alike on the Mac and the phone: each device's tone,
// time buckets, monotone cubic curves, nice scale, and mobile/computer split. Pure, and
// Hermes-safe (no ES2023 array methods): the phone runs it too.

import type { DeviceKind, DevicesSummary } from "./devices.ts";

/**
 * A device's colour as a role, which each app maps to its own tokens. Phones take cool hues and
 * computers take warm hues, given in name order so a device keeps its colour whatever the period.
 */
export type DeviceTone = "blue" | "orange" | "purple" | "teal" | "muted";

const MOBILE_TONES: ReadonlyArray<DeviceTone> = ["blue", "purple", "teal"];
const COMPUTER_TONES: ReadonlyArray<DeviceTone> = ["orange", "teal", "purple"];

export function tonesOf(
  devices: ReadonlyArray<{ readonly name: string; readonly kind: DeviceKind }>,
): ReadonlyMap<string, DeviceTone> {
  const tones = new Map<string, DeviceTone>();
  const used = new Set<DeviceTone>();
  const mobiles = devices
    .filter((device) => device.kind === "mobile")
    .map((device) => device.name)
    .sort((a, b) => a.localeCompare(b));
  mobiles.forEach((name, index) => {
    const tone = MOBILE_TONES[index] ?? "muted";
    tones.set(name, tone);
    if (tone !== "muted") used.add(tone);
  });
  const computers = devices
    .filter((device) => device.kind !== "mobile")
    .map((device) => device.name)
    .sort((a, b) => a.localeCompare(b));
  const computerPool = [
    ...COMPUTER_TONES.filter((tone) => !used.has(tone)),
    ...COMPUTER_TONES.filter((tone) => used.has(tone)),
  ];
  computers.forEach((name, index) => {
    tones.set(name, computerPool[index] ?? "muted");
  });
  return tones;
}

export interface TimeBucket {
  /** ISO hour start when hourly, else `YYYY-MM-DD`. */
  readonly key: string;
  readonly hourly: boolean;
  readonly counts: Readonly<Record<string, number>>;
  readonly total: number;
}

export function isHourlySummary(summary: DevicesSummary): boolean {
  return summary.hours !== undefined && summary.hours.length > 0;
}

/** Ordered time buckets for the chart: 24 hours when hourly, else calendar days. */
export function bucketsOf(summary: DevicesSummary): ReadonlyArray<TimeBucket> {
  if (summary.hours !== undefined && summary.hours.length > 0) {
    return summary.hours.map(({ hourStart, counts }) => ({
      key: hourStart,
      hourly: true,
      counts,
      total: sumCounts(counts),
    }));
  }
  return summary.days.map(({ day, counts }) => ({
    key: day,
    hourly: false,
    counts,
    total: sumCounts(counts),
  }));
}

function sumCounts(counts: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const value of Object.values(counts)) total += value;
  return total;
}

export interface DeviceSeries {
  readonly name: string;
  readonly kind: DeviceKind;
  readonly values: ReadonlyArray<number>;
  readonly total: number;
}

/** One series per active device, biggest total first so smaller curves draw clearly in front. */
export function seriesOf(
  summary: DevicesSummary,
  buckets: ReadonlyArray<TimeBucket> = bucketsOf(summary),
): ReadonlyArray<DeviceSeries> {
  return summary.devices
    .filter((device) => device.count > 0)
    .map((device) => ({
      name: device.name,
      kind: device.kind,
      values: buckets.map((bucket) => bucket.counts[device.name] ?? 0),
      total: device.count,
    }));
}

export interface KindSplit {
  readonly mobile: number;
  readonly computer: number;
  readonly mobilePercent: number;
  readonly computerPercent: number;
}

/** Mobile vs computer breakdown across the window. */
export function kindSplitOf(summary: DevicesSummary): KindSplit {
  let mobile = 0;
  let computer = 0;
  for (const device of summary.devices) {
    if (device.kind === "mobile") mobile += device.count;
    else computer += device.count;
  }
  const total = mobile + computer;
  if (total === 0) return { mobile: 0, computer: 0, mobilePercent: 0, computerPercent: 0 };
  const mobilePercent = Math.round((mobile / total) * 100);
  return {
    mobile,
    computer,
    mobilePercent,
    computerPercent: 100 - mobilePercent,
  };
}

export function peakBucketOf(
  buckets: ReadonlyArray<TimeBucket>,
): { readonly index: number; readonly bucket: TimeBucket } | null {
  let best: { index: number; bucket: TimeBucket } | null = null;
  for (let index = 0; index < buckets.length; index++) {
    const bucket = buckets[index]!;
    if (bucket.total > (best?.bucket.total ?? 0)) best = { index, bucket };
  }
  return best;
}

export interface NiceScale {
  readonly max: number;
  readonly ticks: ReadonlyArray<number>;
}

/** Whole-message scale with readable intervals (`1, 2, 5 × 10^n`). */
export function niceScale(peak: number, tickCount = 4): NiceScale {
  if (peak <= 0) return { max: 0, ticks: [0] };
  const rawStep = peak / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const step = Math.max(
    (normalized > 5 ? 10 : normalized > 2 ? 5 : normalized > 1 ? 2 : 1) * magnitude,
    1,
  );
  const max = Math.ceil(peak / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= max + step * 1e-6; value += step) ticks.push(Math.round(value));
  return { max, ticks };
}

export interface ChartPoint {
  readonly x: number;
  readonly y: number;
}

export interface DevicePath {
  readonly name: string;
  readonly kind: DeviceKind;
  readonly total: number;
  readonly values: ReadonlyArray<number>;
  readonly points: ReadonlyArray<ChartPoint>;
  readonly line: string;
  /** The line closed down to the baseline for the gradient fill. */
  readonly area: string;
}

export interface PathsOptions {
  readonly top?: number;
  readonly bottom?: number;
  /** Explicit Y ceiling (e.g. from `niceScale`); defaults to the highest single value. */
  readonly max?: number;
}

/**
 * Each device series projected across `width` × `height` with monotone cubic smoothing
 * (Fritsch–Carlson: flat at turns, never overshoots or dips below zero).
 */
export function pathsOf(
  series: ReadonlyArray<DeviceSeries>,
  width: number,
  height: number,
  options: PathsOptions = {},
): ReadonlyArray<DevicePath> {
  const top = options.top ?? 2;
  const bottomInset = options.bottom ?? 2;
  const bottom = Math.max(top, height - bottomInset);
  const dataMax = series.reduce((peak, line) => Math.max(peak, ...line.values), 0);
  const max = options.max ?? dataMax;
  const yOf = (value: number) => (max <= 0 ? bottom : bottom - (value / max) * (bottom - top));
  return series.map(({ name, kind, values, total }) => {
    if (values.length === 0) {
      return { name, kind, total, values, points: [], line: "", area: "" };
    }
    if (values.length === 1) {
      const y = yOf(values[0]!);
      const points: ChartPoint[] = [{ x: width / 2, y }];
      const line = `M0,${round(y)} L${round(width)},${round(y)}`;
      const area = `${line} L${round(width)},${round(bottom)} L0,${round(bottom)} Z`;
      return { name, kind, total, values, points, line, area };
    }
    const stepX = width / (values.length - 1);
    const points: ChartPoint[] = values.map((value, index) => ({
      x: index * stepX,
      y: yOf(value),
    }));
    const line = curvePath(points);
    const area =
      line === ""
        ? ""
        : `${line} L${round(points[points.length - 1]!.x)},${round(bottom)} L0,${round(bottom)} Z`;
    return { name, kind, total, values, points, line, area };
  });
}

/** An SVG path through `points`, a monotone cubic each span. */
export function curvePath(points: ReadonlyArray<ChartPoint>): string {
  if (points.length === 0) return "";
  const tangents = tangentsOf(points);
  return points
    .map((point, index) => {
      const at = `${round(point.x)},${round(point.y)}`;
      const from = points[index - 1];
      if (from === undefined) return `M${at}`;
      const third = (point.x - from.x) / 3;
      const c1 = `${round(from.x + third)},${round(from.y + tangents[index - 1]! * third)}`;
      const c2 = `${round(point.x - third)},${round(point.y - tangents[index]! * third)}`;
      return `C${c1} ${c2} ${at}`;
    })
    .join(" ");
}

/** Fritsch–Carlson: flat where values turn or hold, eased where a curve would overshoot. */
function tangentsOf(points: ReadonlyArray<ChartPoint>): number[] {
  const slopes = points.slice(1).map((point, index) => {
    const from = points[index]!;
    const dx = point.x - from.x;
    return dx === 0 ? 0 : (point.y - from.y) / dx;
  });
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined) return after ?? 0;
    if (after === undefined) return before;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  slopes.forEach((slope, index) => {
    if (slope === 0) {
      tangents[index] = 0;
      tangents[index + 1] = 0;
      return;
    }
    const a = tangents[index]! / slope;
    const b = tangents[index + 1]! / slope;
    const magnitude = a * a + b * b;
    if (magnitude <= 9) return;
    const scale = 3 / Math.sqrt(magnitude);
    tangents[index] = scale * a * slope;
    tangents[index + 1] = scale * b * slope;
  });
  return tangents;
}

const round = (value: number) => String(Math.round(value * 100) / 100);
