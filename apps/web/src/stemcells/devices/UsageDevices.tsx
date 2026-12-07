// Usage › Devices, the Usage page's fourth tab: the messages the person typed and sent, by the
// device they sent them from, in the Cost and Tokens tabs' two-column layout: scorecard and ranked
// device breakdown beside a smooth monotone cubic area chart with hover inspection.

import { type KeyboardEvent, useId, useState } from "react";

import type { DevicesSummary } from "../../../../../stemcells/devices/devices.ts";
import {
  bucketsOf,
  type DeviceTone,
  isHourlySummary,
  niceScale,
  pathsOf,
  seriesOf,
  type TimeBucket,
  tonesOf,
} from "../../../../../stemcells/devices/view.ts";
import {
  CHART_LABEL,
  COULD_NOT_READ,
  DAILY_MESSAGES,
  deviceCount,
  deviceMeta,
  footnote,
  HOURLY_MESSAGES,
  MESSAGES_SENT,
  NOTHING_SENT,
  percentOf,
  scorecardSubtitle,
} from "../../../../../stemcells/words/devices.ts";
import { cn, Skeleton } from "../upstream/ui";
import { useSent } from "./sentRead";

const TONE_COLORS: Readonly<Record<DeviceTone, string>> = {
  blue: "var(--sc-rarity-rare)",
  orange: "var(--sc-rarity-legendary)",
  purple: "var(--sc-rarity-secret)",
  teal: "var(--color-emerald-500, #10b981)",
  muted: "var(--muted-foreground)",
};

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 240;
const PLOT_TOP = 10;
const PLOT_BOTTOM = 2;

const dateOf = (day: string) => new Date(`${day}T12:00:00Z`);

const axisLabel = (bucket: TimeBucket) =>
  bucket.hourly
    ? new Date(bucket.key).toLocaleTimeString(undefined, { hour: "numeric" })
    : dateOf(bucket.key).toLocaleDateString(undefined, {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
      });

const fullLabel = (bucket: TimeBucket) =>
  bucket.hourly
    ? new Date(bucket.key).toLocaleString(undefined, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : dateOf(bucket.key).toLocaleDateString(undefined, {
        timeZone: "UTC",
        weekday: "short",
        month: "short",
        day: "numeric",
      });

export function UsageDevices({ days }: { readonly days: number }) {
  const shown = useSent(days);
  if (shown.status === "loading") return <DevicesSkeleton />;
  if (shown.status === "failed")
    return <p className="text-sm text-muted-foreground">{COULD_NOT_READ}</p>;
  return <Devices summary={shown.summary} dim={shown.dim} />;
}

function Devices({ summary, dim }: { readonly summary: DevicesSummary; readonly dim: boolean }) {
  const tones = tonesOf(summary.devices);
  const colorOf = (name: string) => TONE_COLORS[tones.get(name) ?? "muted"];
  const hourly = isHourlySummary(summary);
  const buckets = bucketsOf(summary);
  const series = seriesOf(summary, buckets);

  return (
    <div className={cn("flex flex-col gap-6 transition-opacity", dim && "opacity-40 delay-150")}>
      {summary.total === 0 ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">{MESSAGES_SENT}</p>
          <p className="text-4xl font-semibold text-foreground tabular-nums">0</p>
          <p className="text-sm text-muted-foreground">{NOTHING_SENT}</p>
        </div>
      ) : (
        <section className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-muted-foreground">{MESSAGES_SENT}</p>
              <p className="text-4xl font-semibold text-foreground tabular-nums">
                {summary.total.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground">{scorecardSubtitle(summary)}</p>
            </div>

            {summary.devices.length >= 2 ? (
              <div
                aria-hidden
                className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-muted-foreground/15"
              >
                {summary.devices.map((device) => (
                  <div
                    key={device.name}
                    className="h-full rounded-full"
                    style={{
                      flex: `${device.count} 1 0`,
                      backgroundColor: colorOf(device.name),
                    }}
                  />
                ))}
              </div>
            ) : null}

            <ul className="flex flex-col gap-4">
              {summary.devices.map((device) => (
                <li key={device.name} className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-4 text-sm">
                    <span className="flex min-w-0 items-center gap-2 text-foreground">
                      <Swatch color={colorOf(device.name)} />
                      <span className="truncate">{device.name}</span>
                    </span>
                    <span className="shrink-0 font-medium text-foreground tabular-nums">
                      {device.count.toLocaleString()}
                    </span>
                  </div>
                  <div
                    aria-hidden
                    className="h-1 overflow-hidden rounded-full bg-muted-foreground/15"
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(device.count / summary.total) * 100}%`,
                        backgroundColor: colorOf(device.name),
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {deviceMeta(device.count, summary.total, summary.days.length, hourly)}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <DevicesAreaChart
            summary={summary}
            buckets={buckets}
            series={series}
            hourly={hourly}
            colorOf={colorOf}
          />
        </section>
      )}
      <p className="text-xs text-muted-foreground">{footnote(summary.heardSince)}</p>
    </div>
  );
}

function Swatch({ color }: { readonly color: string }) {
  return (
    <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
  );
}

function bucketAnnouncement(bucket: TimeBucket, devices: DevicesSummary["devices"]): string {
  const parts = devices
    .map((device) => ({ name: device.name, count: bucket.counts[device.name] ?? 0 }))
    .filter((entry) => entry.count > 0)
    .map(
      (entry) =>
        `${entry.name}, ${deviceCount(entry.count)}, ${percentOf(entry.count, bucket.total)}`,
    );
  return `${fullLabel(bucket)}: ${parts.length === 0 ? deviceCount(0) : parts.join("; ")}`;
}

function DevicesAreaChart({
  summary,
  buckets,
  series,
  hourly,
  colorOf,
}: {
  readonly summary: DevicesSummary;
  readonly buckets: ReadonlyArray<TimeBucket>;
  readonly series: ReturnType<typeof seriesOf>;
  readonly hourly: boolean;
  readonly colorOf: (name: string) => string;
}) {
  const idPrefix = useId().replaceAll(":", "");
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const last = buckets.length - 1;
  const middle = Math.floor(last / 2);
  const shown = hovered ?? focused;

  const peak = series.reduce((max, line) => Math.max(max, ...line.values), 0);
  const scale = niceScale(peak, 4);
  const paths = pathsOf(series, VIEW_WIDTH, VIEW_HEIGHT, {
    top: PLOT_TOP,
    bottom: PLOT_BOTTOM,
    max: scale.max,
  });
  const plotHeight = VIEW_HEIGHT - PLOT_TOP - PLOT_BOTTOM;
  const yOf = (value: number) =>
    scale.max === 0
      ? VIEW_HEIGHT - PLOT_BOTTOM
      : VIEW_HEIGHT - PLOT_BOTTOM - (value / scale.max) * plotHeight;

  const shownBucket = shown === null ? undefined : buckets[shown];
  const guideX =
    shown !== null && paths[0]?.points[shown] !== undefined ? paths[0].points[shown].x : null;

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    if (buckets.length === 0) return;
    const from = focused ?? last;
    const to =
      event.key === "ArrowLeft"
        ? from - 1
        : event.key === "ArrowRight"
          ? from + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (to === null) return;
    event.preventDefault();
    setFocused(Math.max(0, Math.min(last, to)));
  };

  return (
    <div className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-xs font-medium text-foreground">
          {hourly ? HOURLY_MESSAGES : DAILY_MESSAGES}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {summary.devices.map((device) => (
            <span key={device.name} className="flex items-center gap-1.5 text-xs">
              <Swatch color={colorOf(device.name)} />
              <span className="text-muted-foreground">{device.name}</span>
              <span className="font-medium text-foreground tabular-nums">
                {percentOf(device.count, summary.total)}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-stretch gap-3">
        <div
          aria-hidden
          className="flex shrink-0 flex-col justify-between py-0.5 text-right text-3xs text-muted-foreground tabular-nums"
        >
          {[...scale.ticks].reverse().map((tick) => (
            <span key={tick}>{tick.toLocaleString()}</span>
          ))}
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label={CHART_LABEL}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, last)}
          aria-valuenow={shown ?? last}
          aria-valuetext={
            shownBucket ? bucketAnnouncement(shownBucket, summary.devices) : undefined
          }
          className="relative min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onKeyDown={move}
          onFocus={() => setFocused((was) => was ?? last)}
          onBlur={() => setFocused(null)}
          onMouseLeave={() => setHovered(null)}
          onMouseMove={(event) => {
            if (buckets.length === 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (rect.width <= 0) return;
            const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
            const index = buckets.length === 1 ? 0 : Math.round(ratio * (buckets.length - 1));
            setHovered(index);
          }}
        >
          <svg
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            preserveAspectRatio="none"
            className="h-56 w-full overflow-visible"
            aria-hidden
          >
            <defs>
              {paths.map(({ name }, index) => (
                <linearGradient
                  key={name}
                  id={`${idPrefix}-fill-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={colorOf(name)} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={colorOf(name)} stopOpacity={0.01} />
                </linearGradient>
              ))}
            </defs>

            {scale.ticks.map((tick) => {
              const y = yOf(tick);
              return (
                <line
                  key={tick}
                  x1={0}
                  x2={VIEW_WIDTH}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray={tick === 0 ? undefined : "2 4"}
                />
              );
            })}

            {paths.map(({ name, area }, index) =>
              area === "" ? null : (
                <path key={`${name}-area`} d={area} fill={`url(#${idPrefix}-fill-${index})`} />
              ),
            )}

            {paths.map(({ name, line }) =>
              line === "" ? null : (
                <path
                  key={`${name}-line`}
                  d={line}
                  fill="none"
                  stroke={colorOf(name)}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ),
            )}

            {guideX === null ? null : (
              <line
                x1={guideX}
                x2={guideX}
                y1={PLOT_TOP}
                y2={VIEW_HEIGHT - PLOT_BOTTOM}
                stroke="currentColor"
                className="text-border"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                strokeDasharray="3 3"
              />
            )}
          </svg>

          {shown !== null && guideX !== null ? (
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {paths.map(({ name, points }) => {
                const point = points[shown];
                if (point === undefined) return null;
                return (
                  <span
                    key={`${name}-dot`}
                    className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background"
                    style={{
                      left: `${(point.x / VIEW_WIDTH) * 100}%`,
                      top: `${(point.y / VIEW_HEIGHT) * 100}%`,
                      backgroundColor: colorOf(name),
                    }}
                  />
                );
              })}
            </div>
          ) : null}

          {shownBucket !== undefined && guideX !== null ? (
            <BucketTooltip
              bucket={shownBucket}
              devices={summary.devices}
              colorOf={colorOf}
              xPercent={(guideX / VIEW_WIDTH) * 100}
            />
          ) : null}
        </div>
      </div>

      {buckets.length > 0 ? (
        <div
          aria-hidden
          className="flex items-center justify-between ps-8 text-3xs text-muted-foreground uppercase"
        >
          <span>{axisLabel(buckets[0]!)}</span>
          {middle > 0 && middle < last ? <span>{axisLabel(buckets[middle]!)}</span> : null}
          {last > 0 ? <span>{axisLabel(buckets[last]!)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function BucketTooltip({
  bucket,
  devices,
  colorOf,
  xPercent,
}: {
  readonly bucket: TimeBucket;
  readonly devices: DevicesSummary["devices"];
  readonly colorOf: (name: string) => string;
  readonly xPercent: number;
}) {
  const toLeft = xPercent > 55;
  const rows = devices
    .map((device) => ({ name: device.name, count: bucket.counts[device.name] ?? 0 }))
    .filter((row) => row.count > 0);
  return (
    <div
      aria-hidden
      className="surface-glass pointer-events-none absolute top-2 z-10 w-max min-w-40 rounded-xl border border-border/50 px-2.5 py-2 text-xs shadow-lg"
      style={
        toLeft
          ? { right: `${Math.max(0, 100 - xPercent)}%`, marginRight: 10 }
          : { left: `${Math.max(0, xPercent)}%`, marginLeft: 10 }
      }
    >
      <div className="mb-1 text-muted-foreground">{fullLabel(bucket)}</div>
      {rows.map((row) => (
        <div key={row.name} className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <Swatch color={colorOf(row.name)} />
            <span className="truncate">{row.name}</span>
          </span>
          <span className="shrink-0 text-foreground tabular-nums">
            {row.count.toLocaleString()} · {percentOf(row.count, bucket.total)}
          </span>
        </div>
      ))}
      <div
        className={cn(
          "flex justify-end text-foreground tabular-nums",
          rows.length > 0 && "mt-1 border-t border-border pt-1",
        )}
      >
        {deviceCount(bucket.total)}
      </div>
    </div>
  );
}

function DevicesSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-3.5 w-40" />
        </div>
        <Skeleton shape="pill" className="h-1.5" />
        {[0, 1].map((row) => (
          <div key={row} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-14" />
            </div>
            <Skeleton shape="pill" className="h-1" />
          </div>
        ))}
      </div>
      <Skeleton shape="card" className="h-72" />
    </div>
  );
}
