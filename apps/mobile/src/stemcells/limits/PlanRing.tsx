import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { ERROR, NEEDS_YOU, TONES } from "../tokens";
import { AppText } from "../upstream/cells";
import { providerNameOf, useNowMinuteMs } from "../upstream/limits";
import {
  bindingOf,
  brandTokenOf,
  DIAL_BANDS,
  DIAL_BOX,
  dialSectors,
  modelBindingOf,
  paceMark,
  type PlanReading,
  type PlanTone,
  ringFigure,
  ringSectorPath,
} from "./kit";
import { showPlans } from "./sheet";
import { usePlans } from "./usePlans";

const SIZE = 30;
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
  readonly tone: PlanTone;
}

/** The inner lane of a plan with a model's own limit: what that window has used, in its ink. */
export function useInnerOf(): (plan: PlanReading) => Inner | null {
  const inkOf = useInkOf();
  return (plan) => {
    const model = modelBindingOf(plan);
    return model === null
      ? null
      : {
          used: 100 - model.left,
          ink: inkOf(String(plan.account.driver), model.tone),
          tone: model.tone,
        };
  };
}

/**
 * One plan's tappable Swiss Precision Disc button, used both for a single chat's bar (`PlanRing`)
 * and for each active plan inside the home header's scrollable capsule (`scope.tsx`).
 */
export function PlanDisc(props: {
  readonly plan: PlanReading;
  readonly now: number;
  readonly threadId?: string | null;
  readonly slotWidth?: number;
}) {
  const { plan, now, threadId = null, slotWidth = 36 } = props;
  const inkOf = useInkOf();
  const innerOf = useInnerOf();
  const binding = bindingOf(plan);
  if (binding === null) return null;

  const driver = String(plan.account.driver);
  const used = plan.tone === "out" ? 100 : 100 - binding.left;
  const figure = ringFigure(plan, now);
  const brandInk = inkOf(driver, "fine");
  const toneInk = inkOf(driver, plan.tone);
  const inner = innerOf(plan);
  const provider = providerNameOf(driver);
  const label =
    plan.tone === "out"
      ? `${provider} · ${plan.name}: limited, frees in ${figure}`
      : `${provider} · ${plan.name}: ${used}% used`;
  return (
    <Pressable
      onPress={() => showPlans(threadId, threadId === null ? plan.account.key : null)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Shows every plan's limits"
      className="h-9 items-center justify-center"
      style={{ width: slotWidth }}
    >
      <Dial
        size={SIZE}
        used={used}
        brandInk={brandInk}
        toneInk={toneInk}
        tone={plan.tone}
        mark={paceMark(plan)}
        inner={inner}
      >
        <AppText
          className="font-t3-bold"
          style={[
            NUMBERS,
            {
              fontSize: inner !== null || (figure?.length ?? 0) > 2 ? 8.2 : 9,
              lineHeight: 11,
              letterSpacing: -0.3,
            },
            plan.tone === "fine" ? null : { color: toneInk },
          ]}
          allowFontScaling={false}
        >
          {figure}
        </AppText>
      </Dial>
    </Pressable>
  );
}

/**
 * The plan you're on, as the Mac's Swiss Precision Disc (`apps/web/src/stemcells/rail/PlanRing.tsx`).
 * A tap opens every plan in a sheet, a chat's disc on its Cell first.
 */
export function PlanRing(props: { readonly threadId?: string }) {
  const now = useNowMinuteMs();
  const { ring } = usePlans(now, props.threadId ?? null);
  if (ring === null) return null;
  return <PlanDisc plan={ring} now={now} threadId={props.threadId ?? null} />;
}

/**
 * A borderless Swiss Precision Disc: recessed outer band sweeping clockwise, a transparent carved
 * negative-space cut with amber overspend once past an even pace (or a quiet tick before), a
 * machined inner lane when a model carries its own limit, and `children` in the transparent hub.
 */
export function Dial(props: {
  readonly size: number;
  readonly used: number;
  readonly brandInk: string;
  readonly toneInk: string;
  readonly tone: PlanTone;
  readonly mark: number | null;
  readonly inner?: Inner | null;
  readonly children: ReactNode;
}) {
  const track = String(useResolveClassNames("text-foreground").color ?? "#ffffff");
  const { size, used, brandInk, toneInk, tone, mark, inner = null } = props;
  const hasModel = inner !== null;
  const sectors = dialSectors(used, mark, hasModel);
  const baseFill =
    tone === "out" ? toneInk : tone === "short" && !sectors.crossed ? toneInk : brandInk;
  const overFill = tone === "short" ? toneInk : brandInk;
  const innerWell = hasModel
    ? ringSectorPath(DIAL_BANDS.dual.innerIn, DIAL_BANDS.dual.innerOut, 0, 100)
    : "";
  const innerSweep =
    hasModel && inner.used > 0
      ? ringSectorPath(DIAL_BANDS.dual.innerIn, DIAL_BANDS.dual.innerOut, 0, inner.used)
      : "";
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${DIAL_BOX} ${DIAL_BOX}`}
        style={StyleSheet.absoluteFill}
      >
        <Path d={sectors.well} fill={track} fillOpacity={0.1} fillRule="evenodd" />
        {sectors.base !== "" ? (
          <Path d={sectors.base} fill={baseFill} fillOpacity={0.92} fillRule="evenodd" />
        ) : null}
        {sectors.over !== "" ? (
          <Path d={sectors.over} fill={overFill} fillOpacity={1} fillRule="evenodd" />
        ) : null}
        {hasModel ? (
          <Path d={innerWell} fill={track} fillOpacity={0.08} fillRule="evenodd" />
        ) : null}
        {innerSweep !== "" && inner !== null ? (
          <Path
            d={innerSweep}
            fill={inner.ink}
            fillOpacity={tone === "out" ? 0.38 : inner.tone === "fine" ? 0.68 : 0.9}
            fillRule="evenodd"
          />
        ) : null}
        {sectors.notch !== null && !sectors.crossed ? (
          <Line
            {...sectors.notch}
            stroke={track}
            strokeOpacity={0.62}
            strokeWidth={1.3}
            strokeLinecap="round"
          />
        ) : null}
      </Svg>
      {props.children}
    </View>
  );
}
