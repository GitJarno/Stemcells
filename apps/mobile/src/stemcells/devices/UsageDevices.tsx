// Usage › Devices on the phone, as the Mac's (`apps/web/src/stemcells/devices/`): the messages the
// person sent over the period, by the device they sent them from. The leading device's share, a
// bar a day of each device's share, a row a device, and what counts. Handed over at T3's seam
// (`features/usage/UsageRouteScreen.tsx`); drawn once, nothing on it moves.

import { useLocale } from "gt-react-native";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text, SettingsSection, useMachines } from "../upstream/disk";
import {
  SegmentedControl,
  type SegmentedControlProps,
  usageAxisDayLabel,
  useFormattingLocale,
} from "../upstream/usage";
import {
  CHART_LABEL,
  columnsOf,
  COULD_NOT_READ,
  DEVICES_TAB,
  type DayColumn,
  deviceCount,
  type DevicesSummary,
  type DeviceTone,
  footnote,
  headlineOf,
  NOTHING_SENT,
  percentOf,
  sentLine,
  tonesOf,
} from "./kit";
import { readDevices } from "./read";

// Whole class names, so the style sheet's build finds each: the Mac's ink and rarity hues.
const FILL: Readonly<Record<DeviceTone, string>> = {
  ink: "bg-foreground/60",
  blue: "bg-rarity-rare",
  orange: "bg-rarity-legendary",
  purple: "bg-rarity-secret",
  muted: "bg-foreground-muted",
};
const TRACK = "bg-foreground/10";
const CARD = "rounded-[24px] border-continuous bg-grouped-card p-4";
const CHART_HEIGHT = 180;

type Tones = ReadonlyMap<string, DeviceTone>;
const fillOf = (tones: Tones, name: string) => FILL[tones.get(name) ?? "muted"];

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
        <View className={`h-32 ${CARD}`} />
      ) : reading.summary === null ? (
        <Text className="py-16 text-center text-base text-foreground-muted">{COULD_NOT_READ}</Text>
      ) : (
        <View
          className="gap-6"
          style={{ opacity: dim ? 0.5 : 1 }}
          accessibilityState={{ busy: dim }}
        >
          <Figures summary={reading.summary} />
        </View>
      )}
    </>
  );
}

function Figures({ summary }: { readonly summary: DevicesSummary }) {
  const locale = useFormattingLocale();
  // Dates in the app's language, as upstream's chart says its days.
  const language = useLocale();
  const headline = headlineOf(summary);
  const tones = tonesOf(summary.devices);
  const note = (
    <Text className="px-1 text-xs text-foreground-muted">
      {footnote(summary.heardSince, language)}
    </Text>
  );
  if (headline === null) {
    return (
      <>
        <View className={CARD}>
          <Text className="text-base text-foreground-muted">{NOTHING_SENT}</Text>
        </View>
        {note}
      </>
    );
  }
  return (
    <>
      <View className={`gap-1 ${CARD}`}>
        <View className="flex-row items-center gap-2">
          <View className={`size-2.5 rounded-full ${fillOf(tones, headline.device.name)}`} />
          <Text className="text-sm font-t3-medium text-foreground">{headline.device.name}</Text>
        </View>
        <Text className="text-3xl font-t3-bold tabular-nums text-foreground">
          {percentOf(headline.device.count, summary.total)}
        </Text>
        <Text className="text-sm text-foreground-muted">{sentLine(summary.total, locale)}</Text>
      </View>
      <DaysCard summary={summary} tones={tones} locale={locale} language={language} />
      <SettingsSection title={DEVICES_TAB}>
        {summary.devices.map((device, index) => {
          const share = device.count / summary.total;
          return (
            <View
              key={device.name}
              className={index > 0 ? "gap-2 border-t border-border-subtle p-4" : "gap-2 p-4"}
            >
              <View className="flex-row items-baseline justify-between gap-3">
                <View className="min-w-0 flex-1 flex-row items-center gap-2">
                  <View className={`size-2.5 rounded-full ${fillOf(tones, device.name)}`} />
                  <Text className="shrink text-lg text-foreground" numberOfLines={1}>
                    {device.name}
                  </Text>
                </View>
                <Text className="text-lg tabular-nums text-foreground">
                  {percentOf(device.count, summary.total)}
                </Text>
              </View>
              <View className={`h-1 flex-row overflow-hidden rounded-full ${TRACK}`}>
                <View
                  className={`h-full rounded-full ${fillOf(tones, device.name)}`}
                  style={{ flex: share }}
                />
                <View style={{ flex: 1 - share }} />
              </View>
              <Text className="text-sm tabular-nums text-foreground-muted">
                {deviceCount(device.count, locale)}
              </Text>
            </View>
          );
        })}
      </SettingsSection>
      {note}
    </>
  );
}

/** A 100% bar a day; a press shows that day's devices above the bars, and again hides them. */
function DaysCard({
  summary,
  tones,
  locale,
  language,
}: {
  readonly summary: DevicesSummary;
  readonly tones: Tones;
  /** For numbers. */
  readonly locale: string;
  /** For dates. */
  readonly language: string;
}) {
  const columns = columnsOf(summary);
  const [picked, setPicked] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const at = columns.findIndex((column) => column.day === picked);
  const shown: DayColumn | null = at === -1 ? null : columns[at]!;
  const dayOf = (index: number) =>
    columns[Math.min(columns.length - 1, Math.max(0, index))]?.day ?? null;
  const step = (by: number) => setPicked(dayOf(at === -1 ? columns.length - 1 : at + by));
  const countOn = (column: DayColumn, name: string) =>
    column.slices.find((slice) => slice.name === name)?.count ?? 0;
  const first = columns[0]?.day;
  const last = columns[columns.length - 1]?.day;
  const said =
    shown === null
      ? undefined
      : [
          usageAxisDayLabel(shown.day, language),
          ...summary.devices.map(
            (device) => `${device.name} ${deviceCount(countOn(shown, device.name), locale)}`,
          ),
        ].join(", ");

  return (
    <View className={`gap-3 ${CARD}`}>
      <View className="gap-1.5">
        <Text className="text-sm font-t3-medium text-foreground" numberOfLines={1}>
          {shown === null
            ? CHART_LABEL
            : `${usageAxisDayLabel(shown.day, language)} · ${deviceCount(shown.total, locale)}`}
        </Text>
        <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
          {summary.devices.map((device) => (
            <View key={device.name} className="flex-row items-center gap-1.5">
              <View className={`size-2 rounded-full ${fillOf(tones, device.name)}`} />
              <Text className="text-xs text-foreground-muted">{device.name}</Text>
              {shown === null ? null : (
                <Text className="text-xs tabular-nums text-foreground">
                  {`${percentOf(countOn(shown, device.name), shown.total)} · ${deviceCount(countOn(shown, device.name), locale)}`}
                </Text>
              )}
            </View>
          ))}
        </View>
      </View>
      <Pressable
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={CHART_LABEL}
        accessibilityValue={said === undefined ? undefined : { text: said }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) =>
          step(event.nativeEvent.actionName === "increment" ? 1 : -1)
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => {
          if (width === 0) return;
          const day = dayOf(Math.floor((event.nativeEvent.locationX / width) * columns.length));
          setPicked(day === picked ? null : day);
        }}
        style={{ height: CHART_HEIGHT }}
      >
        {/* The bars take no touch, so a press lands on the chart and says where along it. */}
        <View
          pointerEvents="none"
          className="flex-1 flex-row"
          style={{ gap: columns.length > 31 ? 1 : 3 }}
        >
          {columns.map((column) => (
            <View
              key={column.day}
              className={
                column.total === 0
                  ? `flex-1 rounded-sm ${TRACK}`
                  : "flex-1 flex-col-reverse overflow-hidden rounded-sm"
              }
              style={{ opacity: shown !== null && shown.day !== column.day ? 0.35 : 1 }}
            >
              {column.slices.map((slice) => (
                <View
                  key={slice.name}
                  className={fillOf(tones, slice.name)}
                  style={{ flex: slice.share }}
                />
              ))}
            </View>
          ))}
        </View>
      </Pressable>
      {first === undefined || last === undefined ? null : (
        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-foreground-tertiary">
            {usageAxisDayLabel(first, language)}
          </Text>
          {first === last ? null : (
            <Text className="text-xs text-foreground-tertiary">
              {usageAxisDayLabel(last, language)}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
