// Studio-grade responsive project picker grid for mobile (`ProjectSignals.tsx`).
// Each tile shares Stemcells' obsidian-glass lighting language: a continuous card surface with
// a soft radial ambient wash radiating from behind the project mark, a whisper-thin specular top
// rim, subtle architectural corner hairlines, readable 2-line titles, and live Cell pulse beacons.

import * as Haptics from "expo-haptics";
import { useId, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { entering } from "../home/listMotion";
import { DONE, NEEDS_YOU, WORKING } from "../tokens";
import { useProjectMarkLook } from "../upstream/projectMark";
import {
  AppText,
  groupIconFallbacks,
  type HomeProjectScope,
  SymbolView,
  useThemeAppearance,
} from "../upstream/projectPicker";
import type { ProjectPulse, ProjectPulseMood, ProjectRefs } from "../upstream/projectUse";
import { projectBannerOf, type ProjectBannerSpec } from "./bannerArt";
import { projectGridMetrics } from "./pickerLayout";
import { ProjectMarkFrame } from "./ProjectMark";

const CARD_RADIUS = 20;
const PRESS_IN = { duration: 110, easing: Easing.out(Easing.cubic) };
const PRESS_OUT = { duration: 140, easing: Easing.out(Easing.cubic) };
const PRESS_SCALE = 0.965;

const MOOD_COLOR: Readonly<Record<ProjectPulseMood, string>> = {
  "needs-you": NEEDS_YOU,
  working: WORKING,
  awake: DONE,
};

function withAlpha(hex: string, alpha: number): string {
  const byte = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, "0");
  return `${hex}${byte}`;
}

/** Soft radial aura radiating from the project mark + whisper-quiet architectural corner hairlines. */
function TileAtmosphere(props: {
  readonly spec: ProjectBannerSpec;
  readonly width: number;
  readonly height: number;
  readonly isDark: boolean;
  readonly selected: boolean;
}) {
  const { spec, width, height, isDark, selected } = props;
  const uid = useId().replaceAll(":", "");
  const auraId = `pa-${uid}`;
  const rimId = `pr-${uid}`;
  const accent = spec.isOwn ? spec.inkColor : spec.baseColor;
  const coreAlpha = spec.isOwn
    ? isDark
      ? 0.1
      : 0.08
    : isDark
      ? selected
        ? 0.28
        : 0.2
      : selected
        ? 0.18
        : 0.12;
  const lineAlpha = spec.isOwn ? 0.08 : isDark ? 0.11 : 0.13;
  const v = spec.variant;

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id={auraId} cx="20%" cy="16%" rx="78%" ry="74%">
          <Stop offset="0%" stopColor={accent} stopOpacity={coreAlpha} />
          <Stop offset="52%" stopColor={accent} stopOpacity={coreAlpha * 0.34} />
          <Stop offset="100%" stopColor={accent} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={accent} stopOpacity={0} />
          <Stop offset="26%" stopColor={accent} stopOpacity={selected ? 0.68 : 0.36} />
          <Stop offset="74%" stopColor={accent} stopOpacity={selected ? 0.28 : 0.12} />
          <Stop offset="100%" stopColor={accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>

      <Rect x={0} y={0} width={width} height={height} fill={`url(#${auraId})`} />
      <Line
        x1={12}
        y1={0.75}
        x2={width - 12}
        y2={0.75}
        stroke={`url(#${rimId})`}
        strokeWidth={1.2}
      />

      {/* Whisper-quiet geometric studio motif in the top-right quadrant */}
      {spec.motif === "contours" || spec.motif === "horizon" ? (
        <>
          <Path
            d={`M ${width * 0.44} ${-4} Q ${width * (0.64 + v * 0.1)} ${height * 0.34} ${width + 6} ${height * (0.28 + v * 0.14)}`}
            fill="none"
            stroke={accent}
            strokeOpacity={lineAlpha}
            strokeWidth={0.9}
          />
          <Path
            d={`M ${width * 0.58} ${-4} Q ${width * (0.76 + v * 0.08)} ${height * 0.24} ${width + 6} ${height * (0.16 + v * 0.12)}`}
            fill="none"
            stroke={accent}
            strokeOpacity={lineAlpha * 0.65}
            strokeWidth={0.75}
          />
        </>
      ) : spec.motif === "ripples" ? (
        <>
          <Circle
            cx={width * 0.92}
            cy={height * 0.12}
            r={width * 0.22}
            fill="none"
            stroke={accent}
            strokeOpacity={lineAlpha}
            strokeWidth={0.85}
          />
          <Circle
            cx={width * 0.92}
            cy={height * 0.12}
            r={width * 0.4}
            fill="none"
            stroke={accent}
            strokeOpacity={lineAlpha * 0.55}
            strokeWidth={0.75}
          />
        </>
      ) : spec.motif === "constellation" ? (
        <>
          <Line
            x1={width * 0.62}
            y1={height * 0.16}
            x2={width * 0.8}
            y2={height * 0.32}
            stroke={accent}
            strokeOpacity={lineAlpha * 0.8}
            strokeWidth={0.75}
          />
          <Line
            x1={width * 0.8}
            y1={height * 0.32}
            x2={width * 0.92}
            y2={height * 0.18}
            stroke={accent}
            strokeOpacity={lineAlpha * 0.8}
            strokeWidth={0.75}
          />
          <Circle
            cx={width * 0.62}
            cy={height * 0.16}
            r={1.6}
            fill={accent}
            fillOpacity={lineAlpha * 1.6}
          />
          <Circle
            cx={width * 0.8}
            cy={height * 0.32}
            r={1.9}
            fill={accent}
            fillOpacity={lineAlpha * 1.8}
          />
          <Circle
            cx={width * 0.92}
            cy={height * 0.18}
            r={1.4}
            fill={accent}
            fillOpacity={lineAlpha * 1.4}
          />
        </>
      ) : spec.motif === "lattice" ? (
        <>
          {[0.64, 0.76, 0.88].map((cx, col) =>
            [0.14, 0.28, 0.42].map((cy, row) => (
              <Circle
                key={`${cx}-${cy}`}
                cx={width * cx}
                cy={height * cy}
                r={(col + row) % 2 === 0 ? 1.3 : 0.95}
                fill={accent}
                fillOpacity={lineAlpha * (0.7 + cx * 0.6)}
              />
            )),
          )}
        </>
      ) : (
        <>
          <Line
            x1={width * (0.58 + v * 0.08)}
            y1={0}
            x2={width}
            y2={height * 0.38}
            stroke={accent}
            strokeOpacity={lineAlpha}
            strokeWidth={0.85}
          />
          <Line
            x1={width * (0.72 + v * 0.06)}
            y1={0}
            x2={width}
            y2={height * 0.24}
            stroke={accent}
            strokeOpacity={lineAlpha * 0.6}
            strokeWidth={0.75}
          />
        </>
      )}
    </Svg>
  );
}

function ProjectGridTile(props: {
  readonly scope: HomeProjectScope;
  readonly pulse: ProjectPulse;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly width: number;
  readonly iconSize: number;
  readonly compact: boolean;
  readonly isDark: boolean;
  readonly onPress: () => void;
}) {
  const { scope, pulse, selected, disabled, width, iconSize, compact, isDark, onPress } = props;
  const reduced = useReducedMotion();
  const press = useSharedValue(0);
  const look = useProjectMarkLook(scope.representative);
  const fallbackProjects = groupIconFallbacks(scope.projects, scope.representative);
  const banner = projectBannerOf({ title: scope.title, look });
  const moodColor = pulse.mood === null ? null : MOOD_COLOR[pulse.mood];
  const tileHeight = compact ? 116 : 132;
  const accent = banner.isOwn ? banner.inkColor : banner.baseColor;

  const cardMotion = useAnimatedStyle(() => {
    const p = press.get();
    return {
      transform: [{ scale: 1 - (1 - PRESS_SCALE) * p }],
    };
  });

  const pressVeil = useAnimatedStyle(() => ({
    opacity: press.get(),
  }));

  function handlePressIn() {
    if (disabled) return;
    press.set(reduced ? 1 : withTiming(1, PRESS_IN));
  }

  function handlePressOut() {
    press.set(reduced ? 0 : withTiming(0, PRESS_OUT));
  }

  function handlePress() {
    if (disabled) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }

  const labelParts = [
    scope.title,
    ...(scope.pinned ? ["Pinned"] : []),
    ...(pulse.activeLabel === null ? [] : [pulse.activeLabel]),
    ...(pulse.age === null ? [] : [pulse.age]),
  ];

  return (
    <Animated.View style={[{ width }, cardMotion]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labelParts.join(", ")}
        accessibilityState={{ disabled, selected }}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        className="overflow-hidden bg-grouped-card"
        style={{
          height: tileHeight,
          borderRadius: CARD_RADIUS,
          borderCurve: "continuous",
          borderWidth: selected ? 1.25 : StyleSheet.hairlineWidth,
          borderColor: selected
            ? withAlpha(accent, isDark ? 0.6 : 0.5)
            : isDark
              ? "rgba(255,255,255,0.09)"
              : "rgba(0,0,0,0.08)",
          padding: compact ? 11 : 13,
          justifyContent: "space-between",
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <TileAtmosphere
          spec={banner}
          width={width}
          height={tileHeight}
          isDark={isDark}
          selected={selected}
        />

        {/* Top row: project mark squircle + quiet status / pin / selected indicators */}
        <View className="flex-row items-start justify-between">
          <ProjectMarkFrame
            look={look}
            project={scope.representative}
            size={iconSize}
            fallbackProjects={fallbackProjects}
          />

          <View className="flex-row items-center gap-1.5" pointerEvents="none">
            {moodColor !== null ? (
              <View className="size-3.5 items-center justify-center">
                <View
                  style={{
                    position: "absolute",
                    width: 13,
                    height: 13,
                    borderRadius: 6.5,
                    backgroundColor: moodColor,
                    opacity: isDark ? 0.26 : 0.2,
                  }}
                />
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: moodColor,
                  }}
                />
              </View>
            ) : null}
            {scope.pinned ? (
              <SymbolView
                name="pin"
                size={compact ? 11 : 12}
                tintColorClassName="accent-icon-muted"
                type="monochrome"
              />
            ) : null}
            {selected ? (
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: compact ? 18 : 20,
                  height: compact ? 18 : 20,
                  backgroundColor: accent,
                }}
              >
                <SymbolView
                  name="checkmark"
                  size={compact ? 10 : 11}
                  tintColor={banner.isOwn ? "#111216" : "#FFFFFF"}
                  type="monochrome"
                />
              </View>
            ) : null}
          </View>
        </View>

        {/* Bottom body: readable 2-line project title + live pulse / recency */}
        <View className="gap-0.5">
          <AppText
            className={
              compact
                ? "text-[13px] font-t3-semibold leading-[16px] text-foreground"
                : "text-[14.5px] font-t3-semibold leading-[18px] text-foreground"
            }
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {scope.title}
          </AppText>

          <View className="flex-row items-center justify-between gap-1" style={{ minHeight: 14 }}>
            {pulse.activeLabel !== null ? (
              <>
                <AppText
                  className={
                    compact
                      ? "shrink text-[10.5px] font-t3-medium leading-tight tabular-nums"
                      : "shrink text-[11.5px] font-t3-medium leading-tight tabular-nums"
                  }
                  style={moodColor !== null ? { color: moodColor } : undefined}
                  numberOfLines={1}
                >
                  {pulse.activeLabel}
                </AppText>
                {pulse.age !== null ? (
                  <AppText
                    className={
                      compact
                        ? "shrink-0 font-mono text-[10.5px] leading-tight tabular-nums text-foreground-muted"
                        : "shrink-0 font-mono text-[11px] leading-tight tabular-nums text-foreground-muted"
                    }
                    numberOfLines={1}
                  >
                    {pulse.age}
                  </AppText>
                ) : null}
              </>
            ) : pulse.age !== null ? (
              <AppText
                className={
                  compact
                    ? "font-mono text-[10.5px] leading-tight tabular-nums text-foreground-muted"
                    : "font-mono text-[11px] leading-tight tabular-nums text-foreground-muted"
                }
                numberOfLines={1}
              >
                {pulse.age}
              </AppText>
            ) : null}
          </View>
        </View>

        <Animated.View
          pointerEvents="none"
          className="bg-foreground/6"
          style={[StyleSheet.absoluteFill, pressVeil]}
        />
      </Pressable>
    </Animated.View>
  );
}

export function ProjectGrid(props: {
  readonly scopes: ReadonlyArray<HomeProjectScope>;
  readonly disabled: boolean;
  readonly selectedProjectId: string | null;
  readonly selectedEnvironmentId: string | null;
  readonly pulseOf: (refs: ProjectRefs) => ProjectPulse;
  readonly onSelectScope: (scope: HomeProjectScope) => void;
  readonly animateEnter: boolean;
}) {
  const {
    scopes,
    disabled,
    selectedProjectId,
    selectedEnvironmentId,
    pulseOf,
    onSelectScope,
    animateEnter,
  } = props;
  const window = useWindowDimensions();
  const isDark = useThemeAppearance() !== "light";
  const reduced = useReducedMotion();
  const horizontalInset = Platform.OS === "android" ? 32 : 40;
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const width = measuredWidth > 0 ? measuredWidth : Math.max(0, window.width - horizontalInset);
  const metrics = projectGridMetrics(width);

  function handleLayout(event: LayoutChangeEvent) {
    const next = Math.floor(event.nativeEvent.layout.width);
    if (next > 0 && next !== measuredWidth) setMeasuredWidth(next);
  }

  return (
    <Animated.View
      entering={animateEnter && !reduced ? entering() : undefined}
      onLayout={handleLayout}
      className="w-full flex-row flex-wrap"
      style={{ gap: metrics.gap }}
    >
      {metrics.cardWidth > 0
        ? scopes.map((scope) => {
            const isSelected =
              selectedProjectId !== null &&
              selectedEnvironmentId !== null &&
              scope.projectRefs.some(
                (ref) =>
                  String(ref.projectId) === selectedProjectId &&
                  String(ref.environmentId) === selectedEnvironmentId,
              );
            return (
              <ProjectGridTile
                key={scope.key}
                scope={scope}
                pulse={pulseOf(scope.projectRefs)}
                selected={isSelected}
                disabled={disabled}
                width={metrics.cardWidth}
                iconSize={metrics.iconSize}
                compact={metrics.compact}
                isDark={isDark}
                onPress={() => onSelectScope(scope)}
              />
            );
          })
        : null}
    </Animated.View>
  );
}
