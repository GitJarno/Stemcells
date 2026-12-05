// Usage › Devices, the Usage page's fourth tab: the messages the person typed and sent, by the
// device they sent them from, day by day over the page's period. Upstream's look: the Cost tab's
// big figure, its provider rows and its chart tooltip.

import { type KeyboardEvent, useState } from "react";

import {
  columnsOf,
  type DayColumn,
  type DeviceTone,
  headlineOf,
  tonesOf,
} from "../../../../../stemcells/devices/view.ts";
import type { DevicesSummary } from "../../../../../stemcells/devices/devices.ts";
import {
  CHART_LABEL,
  COULD_NOT_READ,
  deviceCount,
  footnote,
  NOTHING_SENT,
  percentOf,
  sentLine,
} from "../../../../../stemcells/words/devices.ts";
import { cn, Skeleton } from "../upstream/ui";
import { useSent } from "./sentRead";

const TONE_COLORS: Readonly<Record<DeviceTone, string>> = {
  ink: "color-mix(in oklab, var(--foreground) 60%, transparent)",
  blue: "var(--sc-rarity-rare)",
  orange: "var(--sc-rarity-legendary)",
  purple: "var(--sc-rarity-secret)",
  muted: "var(--muted-foreground)",
};

const dateOf = (day: string) => new Date(`${day}T12:00:00Z`);
const axisDay = (day: string) =>
  dateOf(day).toLocaleDateString(undefined, { timeZone: "UTC", month: "short", day: "numeric" });
const fullDay = (day: string) =>
  dateOf(day).toLocaleDateString(undefined, {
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
  const headline = headlineOf(summary);
  return (
    <div className={cn("flex flex-col gap-8 transition-opacity", dim && "opacity-40 delay-150")}>
      {headline === null ? (
        <p className="text-sm text-muted-foreground">{NOTHING_SENT}</p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="flex min-w-0 items-baseline gap-3">
              <span className="text-4xl font-semibold text-foreground tabular-nums">
                {headline.percent}%
              </span>
              <span className="truncate text-lg font-medium text-foreground">
                {headline.device.name}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">{sentLine(summary.total)}</p>
          </div>
          <DaysChart columns={columnsOf(summary)} colorOf={colorOf} />
          <ul className="grid gap-x-12 gap-y-5 md:grid-cols-2">
            {summary.devices.map((device) => (
              <li key={device.name} className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="flex min-w-0 items-center gap-2 text-foreground">
                    <Swatch color={colorOf(device.name)} />
                    <span className="truncate">{device.name}</span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                    <span className="font-medium text-foreground">{deviceCount(device.count)}</span>
                    <span className="text-xs text-muted-foreground">
                      {percentOf(device.count, summary.total)}
                    </span>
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
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-xs text-muted-foreground">{footnote(summary.heardSince)}</p>
    </div>
  );
}

function Swatch({ color }: { readonly color: string }) {
  return (
    <span aria-hidden className="size-2 shrink-0 rounded-xs" style={{ backgroundColor: color }} />
  );
}

const dayLabel = (column: DayColumn) =>
  `${fullDay(column.day)}: ${
    column.slices.length === 0
      ? deviceCount(0)
      : column.slices
          .map(
            (slice) =>
              `${slice.name}, ${deviceCount(slice.count)}, ${percentOf(slice.count, column.total)}`,
          )
          .join("; ")
  }`;

/**
 * Each day a bar of the day's shares, the window's busiest device at its foot. One tab stop: the
 * arrow keys move along the days, and the day under the pointer or the focus shows its figures.
 */
function DaysChart({
  columns,
  colorOf,
}: {
  readonly columns: ReadonlyArray<DayColumn>;
  readonly colorOf: (name: string) => string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [stop, setStop] = useState<number | null>(null);
  const last = columns.length - 1;
  const tabStop = stop === null || stop > last ? last : stop;
  const shown = hovered ?? focused;
  const middle = Math.floor(last / 2);

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = focused ?? tabStop;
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
    const bars = event.currentTarget.querySelectorAll<HTMLElement>("[data-day]");
    bars[Math.max(0, Math.min(last, to))]?.focus();
  };

  return (
    <div className="rounded-xl border p-4">
      <div
        role="group"
        aria-label={CHART_LABEL}
        className={cn("flex justify-center", columns.length > 45 ? "gap-px" : "gap-1")}
        onKeyDown={move}
        onMouseLeave={() => setHovered(null)}
      >
        {columns.map((column, index) => (
          <div
            key={column.day}
            className="relative flex min-w-0 max-w-24 flex-1 flex-col gap-1.5"
            onMouseEnter={() => setHovered(index)}
          >
            <div
              data-day={column.day}
              role="img"
              tabIndex={index === tabStop ? 0 : -1}
              aria-label={dayLabel(column)}
              className={cn(
                "relative flex h-56 flex-col-reverse gap-px overflow-hidden rounded-sm outline-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:rounded-sm focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
                column.total === 0 && "bg-muted-foreground/10",
              )}
              onFocus={() => {
                setFocused(index);
                setStop(index);
              }}
              onBlur={() => setFocused(null)}
            >
              {column.slices.map((slice) => (
                <div
                  key={slice.name}
                  className="min-h-px"
                  style={{ flex: `${slice.share} 1 0`, backgroundColor: colorOf(slice.name) }}
                />
              ))}
            </div>
            <span
              aria-hidden
              className={cn(
                "flex h-3 whitespace-nowrap text-3xs text-muted-foreground uppercase",
                index === 0 ? "justify-start" : index === last ? "justify-end" : "justify-center",
              )}
            >
              {index === 0 || index === middle || index === last ? axisDay(column.day) : null}
            </span>
            {shown === index ? (
              <DayFigures column={column} colorOf={colorOf} toLeft={index > last / 2} />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A day's figures beside its bar, on the side with room; the bar's label says the same aloud. */
function DayFigures({
  column,
  colorOf,
  toLeft,
}: {
  readonly column: DayColumn;
  readonly colorOf: (name: string) => string;
  readonly toLeft: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "surface-glass pointer-events-none absolute top-2 z-10 w-max min-w-36 rounded-xl border border-border/50 px-2.5 py-2 text-xs shadow-lg",
        toLeft ? "right-full me-2" : "left-full ms-2",
      )}
    >
      <div className="mb-1 text-muted-foreground">{fullDay(column.day)}</div>
      {column.slices.map((slice) => (
        <div key={slice.name} className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <Swatch color={colorOf(slice.name)} />
            <span className="truncate">{slice.name}</span>
          </span>
          <span className="shrink-0 text-foreground tabular-nums">
            {slice.count.toLocaleString()} · {percentOf(slice.count, column.total)}
          </span>
        </div>
      ))}
      <div
        className={cn(
          "flex justify-end text-foreground tabular-nums",
          column.slices.length > 0 && "mt-1 border-t border-border pt-1",
        )}
      >
        {deviceCount(column.total)}
      </div>
    </div>
  );
}

function DevicesSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton shape="card" className="h-68" />
      <div className="grid gap-x-12 gap-y-5 md:grid-cols-2">
        {[0, 1].map((row) => (
          <div key={row} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <Skeleton shape="pill" className="h-1" />
          </div>
        ))}
      </div>
    </div>
  );
}
