import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { ERROR, NEEDS_YOU, TONES } from "../tokens";
import { AppText } from "../upstream/cells";
import { providerNameOf, useNowMinuteMs } from "../upstream/limits";
import {
  activePlans,
  bindingOf,
  brandTokenOf,
  modelBindingOf,
  notchAt,
  paceMark,
  type PlanReading,
  type PlanTone,
  ringFigure,
} from "./kit";
import { showPlans } from "./sheet";
import { usePlans } from "./usePlans";

const SIZE = 30;
const RADIUS = 11.5;
const CIRCLE = 2 * Math.PI * RADIUS;
/** The inner arc: thinner, between the ring and its figure. */
const INNER_RADIUS = 8.75;
const INNER_CIRCLE = 2 * Math.PI * INNER_RADIUS;
const NUMBERS = { fontVariant: ["tabular-nums" as const] };

/** A plan's ink: its provider's colour while there is room, amber when short, red when out. */
export function useInkOf(): (driver: string, tone: PlanTone) => string {
  const dim = useResolveClassNames("text-foreground-muted").color;
  return (driver, tone) => {
    if (tone === "out") return ERROR;
    if (tone === "short") return NEEDS_YOU;
    const token = brandTokenOf(driver);
    return (token === null ? undefined : TONES[token]) ?? String(dim);
  };
}

interface Inner {
  readonly used: number;
  readonly ink: string;
}

/** The inner arc of a plan with a model's own limit: what that window has used, in its ink. */
export function useInnerOf(): (plan: PlanReading) => Inner | null {
  const inkOf = useInkOf();
  return (plan) => {
    const model = modelBindingOf(plan);
    return model === null
      ? null
      : { used: 100 - model.left, ink: inkOf(String(plan.account.driver), model.tone) };
  };
}

/** One plan's gauge and spoken summary, shared by the single chat ring and the home's active row. */
function planGauge(
  plan: PlanReading,
  now: number,
  inkOf: (driver: string, tone: PlanTone) => string,
  innerOf: (plan: PlanReading) => Inner | null,
) {
  const binding = bindingOf(plan);
  if (binding === null) return null;
  const used = plan.tone === "out" ? 100 : 100 - binding.left;
  const figure = ringFigure(plan, now);
  const ink = inkOf(String(plan.account.driver), plan.tone);
  const provider = providerNameOf(String(plan.account.driver));
  const label =
    plan.tone === "out"
      ? `${provider} · ${plan.name}: limited, frees in ${figure}`
      : `${provider} · ${plan.name}: ${used}% used`;
  return {
    key: plan.account.key,
    tone: plan.tone,
    used,
    figure,
    ink,
    label,
    mark: paceMark(plan),
    inner: innerOf(plan),
  };
}

/**
 * The plan you're on, as the Mac's ring (`apps/web/src/stemcells/rail/PlanRing.tsx`): its binding
 * window's use, a notch at an even pace, the percent inside, and an inner arc for a model's own
 * window. A tap opens every plan in a sheet, a chat's ring on its Cell first.
 */
export function PlanRing(props: { readonly threadId?: string }) {
  const now = useNowMinuteMs();
  const { ring } = usePlans(now, props.threadId ?? null);
  const inkOf = useInkOf();
  const innerOf = useInnerOf();
  const gauge = ring === null ? null : planGauge(ring, now, inkOf, innerOf);
  if (gauge === null) return null;

  return (
    <Pressable
      onPress={() => showPlans(props.threadId ?? null)}
      accessibilityRole="button"
      accessibilityLabel={gauge.label}
      accessibilityHint="Shows every plan's limits"
      className="size-9 items-center justify-center"
    >
      <Dial size={SIZE} used={gauge.used} ink={gauge.ink} mark={gauge.mark} inner={gauge.inner}>
        <AppText
          className="font-t3-bold"
          style={[
            NUMBERS,
            { fontSize: 9, lineHeight: 11, letterSpacing: -0.3 },
            gauge.tone === "fine" ? null : { color: gauge.ink },
          ]}
          allowFontScaling={false}
        >
          {gauge.figure}
        </AppText>
      </Dial>
    </Pressable>
  );
}

/**
 * Every active plan's ring in the home's status capsule, side by side so the fleet's busy plans
 * stay visible together without crowding the wordmark. One tap opens every plan in the sheet.
 */
export function ActivePlanRings(props: { readonly limit?: number }) {
  const now = useNowMinuteMs();
  const { plans, ring } = usePlans(now, null);
  const inkOf = useInkOf();
  const innerOf = useInnerOf();
  const shown = activePlans(plans, ring, props.limit ?? 3)
    .map((plan) => planGauge(plan, now, inkOf, innerOf))
    .filter((gauge) => gauge !== null);
  if (shown.length === 0) return null;

  const size = shown.length === 1 ? SIZE : shown.length === 2 ? 28 : 25;
  const fontSize = shown.length === 1 ? 9 : shown.length === 2 ? 8.5 : 7.5;
  const lineHeight = shown.length === 1 ? 11 : shown.length === 2 ? 10 : 9;
  const gap = shown.length === 2 ? 4 : 2;

  return (
    <Pressable
      onPress={() => showPlans(null)}
      accessibilityRole="button"
      accessibilityLabel={shown.map((gauge) => gauge.label).join("; ")}
      accessibilityHint="Shows every plan's limits"
      className={
        shown.length === 1
          ? "size-9 items-center justify-center"
          : "h-9 flex-row items-center justify-center px-0.5"
      }
      style={shown.length === 1 ? undefined : { gap }}
    >
      {shown.map((gauge) => (
        <Dial
          key={gauge.key}
          size={size}
          used={gauge.used}
          ink={gauge.ink}
          mark={gauge.mark}
          inner={gauge.inner}
        >
          <AppText
            className="font-t3-bold"
            style={[
              NUMBERS,
              { fontSize, lineHeight, letterSpacing: -0.3 },
              gauge.tone === "fine" ? null : { color: gauge.ink },
            ]}
            allowFontScaling={false}
          >
            {gauge.figure}
          </AppText>
        </Dial>
      ))}
    </Pressable>
  );
}

/**
 * A ring filled to `used` percent in `ink` over a faint track, a notch at `mark` (an even pace),
 * `children` in its middle, and inside the ring an `inner` arc of its own, when there is one.
 */
export function Dial(props: {
  readonly size: number;
  readonly used: number;
  readonly ink: string;
  readonly mark: number | null;
  readonly inner?: Inner | null;
  readonly children: ReactNode;
}) {
  const track = useResolveClassNames("text-foreground").color;
  const { size, used, inner = null } = props;
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} viewBox="0 0 28 28" style={StyleSheet.absoluteFill}>
        <Circle
          cx={14}
          cy={14}
          r={RADIUS}
          fill="none"
          stroke={track}
          strokeOpacity={0.24}
          strokeWidth={2.25}
        />
        {used > 0 ? (
          <Circle
            cx={14}
            cy={14}
            r={RADIUS}
            fill="none"
            stroke={props.ink}
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeDasharray={`${(CIRCLE * used) / 100} ${CIRCLE}`}
            transform="rotate(-90 14 14)"
          />
        ) : null}
        {props.mark === null ? null : (
          <Line
            {...notchAt(props.mark)}
            stroke={track}
            strokeOpacity={0.8}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        )}
        {inner === null ? null : (
          <Circle
            cx={14}
            cy={14}
            r={INNER_RADIUS}
            fill="none"
            stroke={track}
            strokeOpacity={0.14}
            strokeWidth={1.25}
          />
        )}
        {inner !== null && inner.used > 0 ? (
          <Circle
            cx={14}
            cy={14}
            r={INNER_RADIUS}
            fill="none"
            stroke={inner.ink}
            strokeWidth={1.25}
            strokeLinecap="round"
            strokeDasharray={`${(INNER_CIRCLE * inner.used) / 100} ${INNER_CIRCLE}`}
            transform="rotate(-90 14 14)"
          />
        ) : null}
      </Svg>
      {props.children}
    </View>
  );
}
