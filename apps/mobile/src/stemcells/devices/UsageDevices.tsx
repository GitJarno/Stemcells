// Usage › Devices on the phone, matching the Cost and Tokens screens' visual language: a unified
// scorecard and smooth gradient area chart up top, a proportional split bar and legend inside the
// hero card, and the per-device breakdown directly beneath. Handed over at T3's seam
// (`features/usage/UsageRouteScreen.tsx`); drawn once, nothing on it moves.

import { useLocale } from "gt-react-native";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { AppText as Text, SettingsSection, useMachines } from "../upstream/disk";
import {
  SegmentedControl,
  type SegmentedControlProps,
  usageAxisDayLabel,
  usageAxisHourLabel,
  useAppearancePreferences,
  useFormattingLocale,
} from "../upstream/usage";
import {
  bucketsOf,
  CHART_LABEL,
  COULD_NOT_READ,
  DAILY_MESSAGES,
  DEVICES_TAB,
  deviceCount,
  deviceMeta,
  type DevicesSummary,
  type DeviceTone,
  footnote,
  HOURLY_MESSAGES,
  isHourlySummary,
  MESSAGES_SENT,
  NOTHING_SENT,
  pathsOf,
  peakBucketOf,
  percentOf,
  scorecardSubtitle,
  seriesOf,
  type TimeBucket,
  tonesOf,
} from "./kit";
import { readDevices } from "./read";

const DARK_COLORS: Readonly<Record<DeviceTone, string>> = {
  blue: "#60a5fa",
  orange: "#fb923c",
  purple: "#a78bfa",
  teal: "#34d399",
  muted: "#9ca3af",
};

const LIGHT_COLORS: Readonly<Record<DeviceTone, string>> = {
  blue: "#2563eb",
  orange: "#ea580c",
  purple: "#7c3aed",
  teal: "#059669",
  muted: "#6b7280",
};

const CARD = "rounded-[24px] border-continuous bg-grouped-card p-4";
const CHART_HEIGHT = 172;
const WIDE_CHART_HEIGHT = 240;
const STROKE = 2.25;

type Colors = ReadonlyMap<string, string>;

let pulls = 0;
const pullListeners = new Set<() => void>();

/** Usage's pull to refresh on the Devices tab: the period on show, read again. */
export function refreshDevices(): void {
  pulls += 1;
  for (const listener of pullListeners) listener();
}

const subscribePulls = (listener: () => void) => {
  pullListeners.add(listener);
  return () => void pullListeners.delete(listener);
};

interface Reading {
  /** The period and machines it was read for. */
  readonly of: string;
  readonly pull: number;
  /** Null when no machine answered. */
  readonly summary: DevicesSummary | null;
}

const phoneTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

function useDeviceColors(summary: DevicesSummary): Colors {
  const dark = useAppearancePreferences().themeAppearance === "dark";
  const palette = dark ? DARK_COLORS : LIGHT_COLORS;
  const tones = tonesOf(summary.devices);
  const colors = new Map<string, string>();
  for (const [name, tone] of tones) colors.set(name, palette[tone]);
  return colors;
}

/** The period's messages from the machines Usage's filter picked; null until the first answer. */
function useDevices(days: number, environmentIds: ReadonlySet<string> | null) {
  const picked = useMachines().filter(
    (machine) => environmentIds === null || environmentIds.has(machine.environmentId),
  );
  const asked = picked
    .filter((machine) => machine.connection === "connected")
    .map((machine) => machine.environmentId)
    .sort()
    .join("\n");
  // A machine still connecting as the screen opens answers once it's in.
  const waiting = asked === "" && picked.some((machine) => machine.connection === "connecting");
  const of = `${days}\n${asked}`;
  const pull = useSyncExternalStore(subscribePulls, () => pulls);
  const [reading, setReading] = useState<Reading | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Reads the machines' servers for the period and machines on screen, and again on a pull to refresh.
  useEffect(() => {
    if (waiting) return;
    let current = true;
    void readDevices(asked === "" ? [] : asked.split("\n"), days, phoneTimeZone()).then(
      (summary) => {
        if (!current) return;
        // A refresh that fails keeps what the period showed.
        setReading((was) =>
          summary === null && was?.of === of && was.summary !== null
            ? { ...was, pull }
            : { of, pull, summary },
        );
      },
    );
    return () => {
      current = false;
    };
  }, [asked, days, of, pull, waiting]);
  return { reading, dim: reading !== null && (reading.of !== of || reading.pull !== pull) };
}

export function UsageDevices(props: {
  readonly days: number;
  readonly onDays: (days: number) => void;
  /** The screen's periods, where this view draws them (a narrow screen); null where the screen does. */
  readonly periods: SegmentedControlProps<number>["options"] | null;
  /** The machines Usage's filter picked; null for all. */
  readonly environmentIds: ReadonlySet<string> | null;
}) {
  const { reading, dim } = useDevices(props.days, props.environmentIds);
  const wide = props.periods === null;
  return (
    <>
      {props.periods === null ? null : (
        <SegmentedControl
          options={props.periods}
          selected={props.days}
          onSelect={props.onDays}
          size="compact"
        />
      )}
      {reading === null ? (
        <View className={`h-72 ${CARD}`} />
      ) : reading.summary === null ? (
        <Text className="py-16 text-center text-base text-foreground-muted">{COULD_NOT_READ}</Text>
      ) : (
        <View
          className="gap-6"
          style={{ opacity: dim ? 0.5 : 1 }}
          accessibilityState={{ busy: dim }}
        >
          <Figures summary={reading.summary} wide={wide} />
        </View>
      )}
    </>
  );
}

function formatBucketLabel(bucket: TimeBucket, language: string, timeZone: string): string {
  return bucket.hourly
    ? usageAxisHourLabel(bucket.key, language, timeZone)
    : usageAxisDayLabel(bucket.key, language);
}

function Figures({ summary, wide }: { readonly summary: DevicesSummary; readonly wide: boolean }) {
  const locale = useFormattingLocale();
  // Dates in the app's language, as upstream's chart says its days.
  const language = useLocale();
  const timeZone = phoneTimeZone();
  const colors = useDeviceColors(summary);
  const colorOf = (name: string) => colors.get(name) ?? DARK_COLORS.muted;
  const hourly = isHourlySummary(summary);
  const note = (
    <Text className="px-1 text-xs text-foreground-muted">
      {footnote(summary.heardSince, language)}
    </Text>
  );

  if (summary.total === 0) {
    return (
      <>
        <View className={`gap-1 ${CARD}`}>
          <Text className="text-sm text-foreground-muted">{MESSAGES_SENT}</Text>
          <Text className="text-4xl font-t3-bold tabular-nums text-foreground">0</Text>
          <Text className="text-sm text-foreground-muted">{NOTHING_SENT}</Text>
        </View>
        {note}
      </>
    );
  }

  const list = (
    <DevicesSection
      summary={summary}
      colorOf={colorOf}
      hourly={hourly}
      locale={locale}
      compact={wide}
    />
  );

  if (wide) {
    return (
      <>
        <View className="flex-row gap-6">
          <View className="w-72 gap-6">
            <View className={`gap-3 ${CARD}`}>
              <ScorecardHeader summary={summary} locale={locale} />
              <SplitBar summary={summary} colorOf={colorOf} />
            </View>
            {list}
          </View>
          <View className="min-w-0 flex-1">
            <HeroChartCard
              summary={summary}
              colorOf={colorOf}
              locale={locale}
              language={language}
              timeZone={timeZone}
              height={WIDE_CHART_HEIGHT}
              title={hourly ? HOURLY_MESSAGES : DAILY_MESSAGES}
            />
          </View>
        </View>
        {note}
      </>
    );
  }

  return (
    <>
      <HeroChartCard
        summary={summary}
        colorOf={colorOf}
        locale={locale}
        language={language}
        timeZone={timeZone}
        height={CHART_HEIGHT}
      />
      {list}
      {note}
    </>
  );
}

function ScorecardHeader({
  summary,
  locale,
  inspected,
  language,
  timeZone,
}: {
  readonly summary: DevicesSummary;
  readonly locale: string;
  readonly inspected?: TimeBucket | null;
  readonly language?: string;
  readonly timeZone?: string;
}) {
  if (inspected != null && language !== undefined && timeZone !== undefined) {
    const label = formatBucketLabel(inspected, language, timeZone);
    const parts = summary.devices
      .map((device) => ({ name: device.name, count: inspected.counts[device.name] ?? 0 }))
      .filter((entry) => entry.count > 0)
      .map((entry) => `${entry.name} ${entry.count.toLocaleString(locale)}`);
    return (
      <View className="gap-0.5">
        <Text className="text-sm font-t3-medium text-foreground">{label}</Text>
        <Text className="text-4xl font-t3-bold tabular-nums text-foreground">
          {inspected.total.toLocaleString(locale)}
        </Text>
        <Text className="text-sm tabular-nums text-foreground-muted" numberOfLines={1}>
          {parts.length > 0 ? parts.join(" · ") : deviceCount(0, locale)}
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-0.5">
      <Text className="text-sm text-foreground-muted">{MESSAGES_SENT}</Text>
      <Text className="text-4xl font-t3-bold tabular-nums text-foreground">
        {summary.total.toLocaleString(locale)}
      </Text>
      <Text className="text-sm text-foreground-muted" numberOfLines={1}>
        {scorecardSubtitle(summary, locale)}
      </Text>
    </View>
  );
}

function SplitBar({
  summary,
  colorOf,
  inspected,
}: {
  readonly summary: DevicesSummary;
  readonly colorOf: (name: string) => string;
  readonly inspected?: TimeBucket | null;
}) {
  if (summary.devices.length < 2) return null;
  const total = inspected != null ? inspected.total : summary.total;
  const segments = summary.devices
    .map((device) => ({
      name: device.name,
      count: inspected != null ? (inspected.counts[device.name] ?? 0) : device.count,
    }))
    .filter((segment) => segment.count > 0);
  if (total === 0 || segments.length === 0) {
    return <View className="h-1.5 rounded-full bg-subtle" />;
  }
  return (
    <View className="h-1.5 flex-row gap-0.5 overflow-hidden rounded-full">
      {segments.map((segment) => (
        <View
          key={segment.name}
          className="h-full rounded-full"
          style={{ flex: segment.count, backgroundColor: colorOf(segment.name) }}
        />
      ))}
    </View>
  );
}

function HeroChartCard({
  summary,
  colorOf,
  locale,
  language,
  timeZone,
  height,
  title,
}: {
  readonly summary: DevicesSummary;
  readonly colorOf: (name: string) => string;
  readonly locale: string;
  readonly language: string;
  readonly timeZone: string;
  readonly height: number;
  readonly title?: string;
}) {
  const buckets = bucketsOf(summary);
  const series = seriesOf(summary, buckets);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const pickedIndex =
    pickedKey === null ? -1 : buckets.findIndex((bucket) => bucket.key === pickedKey);
  const inspected = pickedIndex === -1 ? null : buckets[pickedIndex]!;
  const first = buckets[0];
  const last = buckets[buckets.length - 1];

  const pickIndex = (index: number) => {
    const clamped = Math.min(buckets.length - 1, Math.max(0, index));
    const bucket = buckets[clamped];
    if (!bucket) return;
    setPickedKey((was) => (was === bucket.key ? null : bucket.key));
  };

  const step = (by: number) => {
    const base = pickedIndex === -1 ? buckets.length - 1 : pickedIndex;
    const clamped = Math.min(buckets.length - 1, Math.max(0, base + by));
    const bucket = buckets[clamped];
    if (bucket) setPickedKey(bucket.key);
  };

  return (
    <View className={`gap-4 ${CARD}${title ? " flex-1" : ""}`}>
      {title ? (
        <View className="flex-row items-baseline justify-between gap-2">
          <Text className="text-sm font-t3-medium text-foreground">{title}</Text>
          {inspected === null ? null : (
            <Text className="text-xs tabular-nums text-foreground-muted">
              {`${formatBucketLabel(inspected, language, timeZone)} · ${deviceCount(inspected.total, locale)}`}
            </Text>
          )}
        </View>
      ) : (
        <ScorecardHeader
          summary={summary}
          locale={locale}
          inspected={inspected}
          language={language}
          timeZone={timeZone}
        />
      )}

      <DevicesAreaChart
        buckets={buckets}
        series={series}
        colorOf={colorOf}
        height={height}
        inspectedIndex={pickedIndex === -1 ? null : pickedIndex}
        onPick={pickIndex}
        onStep={step}
        locale={locale}
        language={language}
        timeZone={timeZone}
      />

      <View className="gap-3">
        {first === undefined || last === undefined ? null : (
          <View className="flex-row items-center justify-between">
            <Text className="text-xs text-foreground-tertiary">
              {formatBucketLabel(first, language, timeZone)}
            </Text>
            {first.key === last.key ? null : (
              <Text className="text-xs text-foreground-tertiary">
                {formatBucketLabel(last, language, timeZone)}
              </Text>
            )}
          </View>
        )}

        <View className="gap-2">
          {title ? null : <SplitBar summary={summary} colorOf={colorOf} inspected={inspected} />}

          <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
            {summary.devices.map((device) => {
              const count =
                inspected === null ? device.count : (inspected.counts[device.name] ?? 0);
              const total = inspected === null ? summary.total : inspected.total;
              return (
                <View key={device.name} className="flex-row items-center gap-1.5">
                  <View
                    className="size-2 rounded-full"
                    style={{ backgroundColor: colorOf(device.name) }}
                  />
                  <Text className="text-xs text-foreground-muted">{device.name}</Text>
                  <Text className="text-xs font-t3-medium tabular-nums text-foreground">
                    {percentOf(count, total)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

function DevicesAreaChart({
  buckets,
  series,
  colorOf,
  height,
  inspectedIndex,
  onPick,
  onStep,
  locale,
  language,
  timeZone,
}: {
  readonly buckets: ReadonlyArray<TimeBucket>;
  readonly series: ReturnType<typeof seriesOf>;
  readonly colorOf: (name: string) => string;
  readonly height: number;
  readonly inspectedIndex: number | null;
  readonly onPick: (index: number) => void;
  readonly onStep: (delta: number) => void;
  readonly locale: string;
  readonly language: string;
  readonly timeZone: string;
}) {
  const rule = useResolveClassNames("bg-border").backgroundColor;
  const cardBg = useResolveClassNames("bg-grouped-card").backgroundColor;
  const [width, setWidth] = useState(0);
  const inset = STROKE + 3;
  const paths = pathsOf(series, width, height, { top: inset, bottom: STROKE });
  const rules = [0, 1, 2, 3].map((third) => inset + (third * (height - inset - STROKE)) / 3);
  const peak = peakBucketOf(buckets);
  const inspected = inspectedIndex === null ? null : buckets[inspectedIndex];
  const label =
    peak === null
      ? CHART_LABEL
      : `${CHART_LABEL}. Peak ${deviceCount(peak.bucket.total, locale)} on ${formatBucketLabel(peak.bucket, language, timeZone)}`;
  const valueText =
    inspected === null || inspected === undefined
      ? undefined
      : `${formatBucketLabel(inspected, language, timeZone)}, ${deviceCount(inspected.total, locale)}`;

  const guideX =
    inspectedIndex !== null && paths[0]?.points[inspectedIndex] !== undefined
      ? paths[0].points[inspectedIndex].x
      : null;

  return (
    <Pressable
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={valueText === undefined ? undefined : { text: valueText }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) =>
        onStep(event.nativeEvent.actionName === "increment" ? 1 : -1)
      }
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onPress={(event) => {
        if (width <= 0 || buckets.length === 0) return;
        const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / width));
        const index = buckets.length === 1 ? 0 : Math.round(ratio * (buckets.length - 1));
        onPick(index);
      }}
      style={{ height }}
    >
      {width > 0 ? (
        <View pointerEvents="none">
          <Svg width={width} height={height}>
            <Defs>
              {paths.map(({ name }, index) => (
                <LinearGradient key={name} id={`sc-dev-fill-${index}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={colorOf(name)} stopOpacity={0.24} />
                  <Stop offset="100%" stopColor={colorOf(name)} stopOpacity={0.01} />
                </LinearGradient>
              ))}
            </Defs>
            {rules.map((y) => (
              <Line
                key={y}
                x1={0}
                x2={width}
                y1={y}
                y2={y}
                stroke={rule}
                strokeWidth={StyleSheet.hairlineWidth}
              />
            ))}
            {paths.map(({ name, area }, index) =>
              area === "" ? null : (
                <Path key={`${name}-area`} d={area} fill={`url(#sc-dev-fill-${index})`} />
              ),
            )}
            {paths.map(({ name, line }) =>
              line === "" ? null : (
                <Path
                  key={`${name}-line`}
                  d={line}
                  fill="none"
                  stroke={colorOf(name)}
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ),
            )}
            {guideX === null ? null : (
              <Line
                x1={guideX}
                x2={guideX}
                y1={inset}
                y2={height - STROKE}
                stroke={rule}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}
            {inspectedIndex === null
              ? null
              : paths.map(({ name, points }) => {
                  const point = points[inspectedIndex];
                  if (point === undefined) return null;
                  return (
                    <Circle
                      key={`${name}-dot`}
                      cx={point.x}
                      cy={point.y}
                      r={4.5}
                      fill={colorOf(name)}
                      stroke={cardBg}
                      strokeWidth={2}
                    />
                  );
                })}
          </Svg>
        </View>
      ) : null}
    </Pressable>
  );
}

function DevicesSection({
  summary,
  colorOf,
  hourly,
  locale,
  compact,
}: {
  readonly summary: DevicesSummary;
  readonly colorOf: (name: string) => string;
  readonly hourly: boolean;
  readonly locale: string;
  readonly compact: boolean;
}) {
  return (
    <SettingsSection title={DEVICES_TAB}>
      {summary.devices.map((device, index) => {
        const share = device.count / summary.total;
        return (
          <View
            key={device.name}
            className={
              compact
                ? index > 0
                  ? "gap-0.5 border-t border-border-subtle px-4 py-3"
                  : "gap-0.5 px-4 py-3"
                : index > 0
                  ? "gap-2 border-t border-border-subtle p-4"
                  : "gap-2 p-4"
            }
          >
            <View className="flex-row items-baseline justify-between gap-3">
              <View className="min-w-0 flex-1 flex-row items-center gap-2">
                <View
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: colorOf(device.name) }}
                />
                <Text
                  className={
                    compact ? "shrink text-base text-foreground" : "shrink text-lg text-foreground"
                  }
                  numberOfLines={1}
                >
                  {device.name}
                </Text>
              </View>
              <Text
                className={
                  compact
                    ? "text-base font-t3-medium tabular-nums text-foreground"
                    : "text-lg font-t3-medium tabular-nums text-foreground"
                }
              >
                {device.count.toLocaleString(locale)}
              </Text>
            </View>
            {compact ? null : (
              <View className="h-1 flex-row overflow-hidden rounded-full bg-subtle">
                <View
                  className="h-full rounded-full"
                  style={{ flex: share, backgroundColor: colorOf(device.name) }}
                />
                <View style={{ flex: 1 - share }} />
              </View>
            )}
            <Text className="text-sm tabular-nums text-foreground-muted">
              {deviceMeta(device.count, summary.total, summary.days.length, hourly, locale)}
            </Text>
          </View>
        );
      })}
    </SettingsSection>
  );
}
