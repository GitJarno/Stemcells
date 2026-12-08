// Visual-first Progression Deck for iPhone & iPhone Duo: Living Colonies with architectural
// specimen habitats and official provider emblems, unified Weekly Cycle observatory, interactive
// Model Strain delta comparator with provider logos, Goal-Gradient "In Reach", and Mastery.

import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { AppText, SymbolView } from "../upstream/disk";
import { ProviderMark } from "../upstream/providers";
import { ColonyArt } from "./ColonyArt";
import { BAR, providerTintOf, withAlpha } from "./hues";
import {
  bytesWords,
  type Colony,
  colonyIdentityOf,
  colonyLevelLine,
  formatMasteryValue,
  type GoalInReach,
  goalProgressLine,
  goalTitle,
  masteryName,
  type ModelProfile,
  pctWords,
  PILLAR_NAMES,
  type Progression,
  PROGRESSION,
  strainLabel,
  tokenWords,
  usdWords,
  WEEKLY_BURN_USD,
} from "./kit";
import { NUMBERS, Section } from "./parts";

const pct = (value: number) => `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` as const;

function pickWinner(a: number | null, b: number | null, lowerWins = false): "a" | "b" | "tie" {
  if (a === null || b === null || a === b) return "tie";
  return lowerWins ? (a < b ? "a" : "b") : a > b ? "a" : "b";
}

/** Precision provider emblem medallion tinted in the provider's authentic hue. */
function ProviderMedallion(props: {
  readonly driver: string | null;
  readonly tint: string;
  readonly size?: "sm" | "md";
}) {
  const box = props.size === "sm" ? 22 : 30;
  const icon = props.size === "sm" ? 12 : 16;
  const radius = props.size === "sm" ? 7 : 10;
  return (
    <View
      className="items-center justify-center"
      style={{
        width: box,
        height: box,
        borderRadius: radius,
        borderCurve: "continuous",
        backgroundColor: withAlpha(props.tint, 0.14),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: withAlpha(props.tint, 0.34),
      }}
    >
      <ProviderMark driver={props.driver} size={icon} color={props.tint} />
    </View>
  );
}

/** Precision radial gauge column inside the unified Weekly Cycle observatory card. */
function CycleGauge(props: {
  readonly part: number;
  readonly value: string;
  readonly label: string;
  readonly sub: string;
  readonly tint: string;
  readonly badge?: string | null;
  readonly divided?: boolean;
}) {
  const track = useResolveClassNames("text-foreground").color;
  const size = 64;
  const r = 25;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, props.part));
  return (
    <View
      className={
        props.divided
          ? "flex-1 items-center gap-1.5 border-l border-border/60 px-2 py-3.5"
          : "flex-1 items-center gap-1.5 px-2 py-3.5"
      }
    >
      <View className="items-center justify-center" style={{ width: size, height: size }}>
        <Svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}
        >
          <Circle
            cx={32}
            cy={32}
            r={r}
            fill="none"
            stroke={track}
            strokeOpacity={0.1}
            strokeWidth={4.5}
          />
          {clamped > 0 ? (
            <Circle
              cx={32}
              cy={32}
              r={r}
              fill="none"
              stroke={props.tint}
              strokeWidth={4.5}
              strokeLinecap="round"
              strokeDasharray={`${c * Math.max(0.03, clamped)} ${c}`}
            />
          ) : null}
        </Svg>
        <AppText className="text-sm font-t3-bold text-foreground" style={NUMBERS}>
          {props.value}
        </AppText>
        {props.badge != null ? (
          <AppText className="text-3xs font-t3-bold" style={{ color: props.tint }}>
            {props.badge}
          </AppText>
        ) : null}
      </View>
      <AppText className="text-center text-xs font-t3-medium text-foreground" numberOfLines={1}>
        {props.label}
      </AppText>
      <AppText
        className="text-center text-3xs text-foreground-muted"
        style={NUMBERS}
        numberOfLines={1}
      >
        {props.sub}
      </AppText>
    </View>
  );
}

/** Living Colony specimen card: full-bleed architectural habitat, provider emblem, hairline metrics. */
function ColonyCard(props: { readonly colony: Colony; readonly wide: boolean }) {
  const { colony } = props;
  const id = colonyIdentityOf(colony.driver);
  const tint = providerTintOf(colony.driver, "base");
  const topStrain = strainLabel(colony.topModel);
  const autoRate = colony.settled > 0 ? colony.oneShotSettled / colony.settled : null;
  const energyText =
    colony.tokens > 0
      ? tokenWords(colony.tokens)
      : colony.costUsd > 0
        ? usdWords(colony.costUsd)
        : "-";
  const yieldCount = colony.settled > 0 ? colony.settled : colony.landings;

  return (
    <View
      className="overflow-hidden bg-grouped-card"
      style={{
        width: props.wide ? undefined : 252,
        flex: props.wide ? 1 : undefined,
        borderRadius: 20,
        borderCurve: "continuous",
        borderWidth: colony.crowned ? 1 : StyleSheet.hairlineWidth,
        borderColor: colony.crowned ? withAlpha(tint, 0.48) : withAlpha(tint, 0.16),
      }}
    >
      {/* Top specular accent hairline for the Weekly Bloom leader */}
      {colony.crowned ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 20,
            right: 20,
            height: 1.5,
            backgroundColor: tint,
            opacity: 0.75,
            zIndex: 2,
          }}
        />
      ) : null}

      {/* Full-bleed architectural biome specimen stage */}
      <View
        className="overflow-hidden"
        style={{
          height: 108,
          backgroundColor: withAlpha(tint, 0.055),
          justifyContent: "flex-end",
        }}
      >
        {/* Top stage overlay: habitat specimen name (left) + crown or leading model strain (right) */}
        <View
          pointerEvents="none"
          className="flex-row items-center justify-between gap-2 px-3.5 pt-2.5"
          style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 1 }}
        >
          <AppText
            className="shrink text-[10px] font-t3-medium uppercase tracking-widest text-foreground-muted"
            style={{ opacity: 0.75 }}
            numberOfLines={1}
          >
            {id.habitat}
          </AppText>
          {colony.crowned ? (
            <View
              className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
              style={{
                backgroundColor: withAlpha(tint, 0.16),
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: withAlpha(tint, 0.42),
              }}
            >
              <View className="size-1.5 rounded-full" style={{ backgroundColor: tint }} />
              <AppText
                className="text-[9px] font-t3-bold uppercase tracking-wider"
                style={{ color: tint }}
              >
                {PROGRESSION.weeklyCrown}
              </AppText>
            </View>
          ) : topStrain !== null ? (
            <View className="rounded-full bg-screen/80 px-2 py-0.5">
              <AppText
                className="text-[10px] font-t3-medium text-foreground-muted"
                numberOfLines={1}
              >
                {topStrain}
              </AppText>
            </View>
          ) : null}
        </View>

        <ColonyArt form={id.form} stage={colony.stage} tint={tint} width="100%" height={98} />
      </View>

      {/* Provider emblem + identity + stage progress */}
      <View className="gap-2.5 px-3.5 pt-3 pb-3">
        <View className="flex-row items-center gap-2.5">
          <ProviderMedallion driver={colony.driver} tint={tint} />
          <View className="min-w-0 flex-1">
            <AppText className="text-[15px] font-t3-semibold text-foreground" numberOfLines={1}>
              {id.label}
            </AppText>
            <AppText
              className="text-[10px] font-t3-bold uppercase tracking-wider"
              style={{ color: tint }}
              numberOfLines={1}
            >
              {colonyLevelLine(colony)}
            </AppText>
          </View>
          <AppText className="text-xs font-t3-semibold text-foreground-secondary" style={NUMBERS}>
            {pct(colony.progress)}
          </AppText>
        </View>

        <View className={`h-[3px] overflow-hidden rounded-full ${BAR.track}`}>
          <View
            style={{
              width: pct(colony.progress),
              height: "100%",
              backgroundColor: tint,
              borderRadius: 999,
            }}
          />
        </View>
      </View>

      {/* Clean borderless hairline 3-pillar telemetry footer */}
      <View className="flex-row border-t border-border/60">
        <View className="flex-1 px-3 py-2.5">
          <AppText className="text-[10px] uppercase tracking-wider text-foreground-muted">
            {PROGRESSION.energyLabel}
          </AppText>
          <AppText className="mt-0.5 text-[13px] font-t3-semibold text-foreground" style={NUMBERS}>
            {energyText}
          </AppText>
        </View>
        <View className="flex-1 border-l border-border/50 px-3 py-2.5">
          <AppText className="text-[10px] uppercase tracking-wider text-foreground-muted">
            {PROGRESSION.yieldLabel}
          </AppText>
          <AppText className="mt-0.5 text-[13px] font-t3-semibold text-foreground" style={NUMBERS}>
            {yieldCount}
          </AppText>
        </View>
        <View className="flex-1 border-l border-border/50 px-3 py-2.5">
          <AppText className="text-[10px] uppercase tracking-wider text-foreground-muted">
            {PROGRESSION.autonomyLabel}
          </AppText>
          <AppText className="mt-0.5 text-[13px] font-t3-semibold text-foreground" style={NUMBERS}>
            {autoRate === null ? "-" : pctWords(autoRate)}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/** Diverging visual bar row comparing Model A vs Model B with a crisp center axis spine. */
function DeltaBarRow(props: {
  readonly label: string;
  readonly aText: string;
  readonly bText: string;
  readonly aRatio: number;
  readonly bRatio: number;
  readonly aTint: string;
  readonly bTint: string;
  readonly winner: "a" | "b" | "tie";
}) {
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center justify-between">
        <AppText
          className={`text-xs ${props.winner === "a" ? "font-t3-bold text-foreground" : "text-foreground-muted"}`}
          style={NUMBERS}
        >
          {props.aText}
        </AppText>
        <AppText className="text-[10px] font-t3-medium uppercase tracking-wider text-foreground-muted">
          {props.label}
        </AppText>
        <AppText
          className={`text-xs ${props.winner === "b" ? "font-t3-bold text-foreground" : "text-foreground-muted"}`}
          style={NUMBERS}
        >
          {props.bText}
        </AppText>
      </View>
      <View className="flex-row items-center gap-1.5">
        <View className="h-1.5 flex-1 flex-row justify-end overflow-hidden rounded-full bg-foreground/10">
          <View
            style={{
              width: pct(props.aRatio),
              height: "100%",
              backgroundColor: props.aTint,
              opacity: props.winner === "b" ? 0.38 : 1,
              borderRadius: 999,
            }}
          />
        </View>
        <View className="h-2.5 w-px bg-foreground/20" />
        <View className="h-1.5 flex-1 flex-row justify-start overflow-hidden rounded-full bg-foreground/10">
          <View
            style={{
              width: pct(props.bRatio),
              height: "100%",
              backgroundColor: props.bTint,
              opacity: props.winner === "a" ? 0.38 : 1,
              borderRadius: 999,
            }}
          />
        </View>
      </View>
    </View>
  );
}

/** Side-by-side visual Model Strain comparator wearing each model's official provider emblem. */
function StrainDeltaCard(props: { readonly models: ReadonlyArray<ModelProfile> }) {
  const { models } = props;
  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(1);
  if (models.length < 2) return null;

  const a = models[leftIdx] ?? models[0]!;
  const b = models[rightIdx] ?? models[1]!;
  const aTint = providerTintOf(a.driver, "base");
  const bTint = providerTintOf(b.driver, "milestone");
  const aName = strainLabel(a.model) ?? a.model;
  const bName = strainLabel(b.model) ?? b.model;

  const maxAlone = Math.max(1, a.avgAloneMin ?? 0, b.avgAloneMin ?? 0);
  const maxAsks = Math.max(0.5, a.avgAsks ?? 0, b.avgAsks ?? 0);
  const maxCost = Math.max(0.5, a.costPerSettledUsd ?? 0, b.costPerSettledUsd ?? 0);

  const cycleLeft = () => {
    const next = (leftIdx + 1) % models.length;
    setLeftIdx(next === rightIdx ? (next + 1) % models.length : next);
  };
  const cycleRight = () => {
    const next = (rightIdx + 1) % models.length;
    setRightIdx(next === leftIdx ? (next + 1) % models.length : next);
  };

  return (
    <View
      className="gap-3.5 border border-foreground/8 bg-grouped-card p-4"
      style={{ borderRadius: 20, borderCurve: "continuous" }}
    >
      <View className="flex-row items-center justify-between gap-2">
        <Pressable
          onPress={cycleLeft}
          className="flex-row items-center gap-2 rounded-full py-1 pl-2 pr-3 active:opacity-75"
          style={{
            backgroundColor: withAlpha(aTint, 0.14),
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: withAlpha(aTint, 0.38),
          }}
        >
          <ProviderMark driver={a.driver} size={13} color={aTint} />
          <AppText className="text-xs font-t3-semibold text-foreground">{aName}</AppText>
        </Pressable>
        <AppText className="text-[10px] font-t3-bold uppercase tracking-widest text-foreground-muted">
          VS
        </AppText>
        <Pressable
          onPress={cycleRight}
          className="flex-row items-center gap-2 rounded-full py-1 pl-3 pr-2 active:opacity-75"
          style={{
            backgroundColor: withAlpha(bTint, 0.14),
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: withAlpha(bTint, 0.38),
          }}
        >
          <AppText className="text-xs font-t3-semibold text-foreground">{bName}</AppText>
          <ProviderMark driver={b.driver} size={13} color={bTint} />
        </Pressable>
      </View>

      <View className="gap-3">
        <DeltaBarRow
          label="Zero-ask %"
          aText={pctWords(a.oneShotRate)}
          bText={pctWords(b.oneShotRate)}
          aRatio={a.oneShotRate ?? 0}
          bRatio={b.oneShotRate ?? 0}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.oneShotRate, b.oneShotRate)}
        />
        <DeltaBarRow
          label="Answer → Settle"
          aText={pctWords(a.bullseyeRate)}
          bText={pctWords(b.bullseyeRate)}
          aRatio={a.bullseyeRate ?? 0}
          bRatio={b.bullseyeRate ?? 0}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.bullseyeRate, b.bullseyeRate)}
        />
        <DeltaBarRow
          label="Avg solo"
          aText={a.avgAloneMin === null ? "-" : `${a.avgAloneMin}m`}
          bText={b.avgAloneMin === null ? "-" : `${b.avgAloneMin}m`}
          aRatio={(a.avgAloneMin ?? 0) / maxAlone}
          bRatio={(b.avgAloneMin ?? 0) / maxAlone}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.avgAloneMin, b.avgAloneMin)}
        />
        <DeltaBarRow
          label="Asks / Cell"
          aText={a.avgAsks === null ? "-" : String(a.avgAsks)}
          bText={b.avgAsks === null ? "-" : String(b.avgAsks)}
          aRatio={a.avgAsks === null ? 0 : 1 - Math.min(1, a.avgAsks / maxAsks) * 0.7}
          bRatio={b.avgAsks === null ? 0 : 1 - Math.min(1, b.avgAsks / maxAsks) * 0.7}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.avgAsks, b.avgAsks, true)}
        />
        <DeltaBarRow
          label="$ / Settled"
          aText={a.costPerSettledUsd === null ? "-" : usdWords(a.costPerSettledUsd)}
          bText={b.costPerSettledUsd === null ? "-" : usdWords(b.costPerSettledUsd)}
          aRatio={(a.costPerSettledUsd ?? 0) / maxCost}
          bRatio={(b.costPerSettledUsd ?? 0) / maxCost}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.costPerSettledUsd, b.costPerSettledUsd, true)}
        />
      </View>
    </View>
  );
}

/** Goal-Gradient card showing closest milestones across Weekly / Colony / Mastery. */
function ReachPill(props: { readonly goal: GoalInReach }) {
  const { goal } = props;
  const tint = providerTintOf(
    goal.driver,
    goal.horizon === "colony" ? "base" : goal.horizon === "weekly" ? "milestone" : "moment",
  );
  return (
    <View
      className="gap-2 border border-foreground/8 bg-grouped-card px-3.5 py-3"
      style={{ borderRadius: 18, borderCurve: "continuous" }}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          {goal.driver !== null ? (
            <ProviderMedallion driver={goal.driver} tint={tint} size="sm" />
          ) : null}
          <AppText className="shrink text-xs font-t3-semibold text-foreground" numberOfLines={1}>
            {goalTitle(goal)}
          </AppText>
        </View>
        <AppText className="text-xs font-t3-bold" style={[NUMBERS, { color: tint }]}>
          {pct(goal.progress)}
        </AppText>
      </View>
      <View className={`h-[3px] overflow-hidden rounded-full ${BAR.track}`}>
        <View
          style={{
            width: pct(goal.progress),
            height: "100%",
            backgroundColor: tint,
            borderRadius: 999,
          }}
        />
      </View>
      <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
        {goalProgressLine(goal)}
      </AppText>
    </View>
  );
}

/** Full visual-first Progression Deck rendered above classic Feats on phone and Duo. */
export function ProgressionDeck(props: {
  readonly progression: Progression;
  readonly wide: boolean;
}) {
  const { progression, wide } = props;
  const { colonies, models, weekly, autonomy, inReach, pillars, care } = progression;
  const crownTint = providerTintOf(weekly.crownedDriver, "base");

  const macPct =
    weekly.macShare ??
    (autonomy.messages.mac + autonomy.messages.mobile > 0
      ? autonomy.messages.mac / (autonomy.messages.mac + autonomy.messages.mobile)
      : null);
  const mobilePct = macPct === null ? null : 1 - macPct;

  const hasCycleChips =
    autonomy.tokensPerMessage !== null ||
    autonomy.limitHits > 0 ||
    autonomy.phoenixLandings > 0 ||
    care.movedBytes > 0;

  return (
    <View className="gap-6">
      {/* 1. Living Colonies */}
      {colonies.length > 0 ? (
        <Section title={PROGRESSION.coloniesTitle}>
          {wide ? (
            <View className="flex-row flex-wrap gap-3">
              {colonies.slice(0, 4).map((colony) => (
                <View key={colony.driver} className="min-w-[216px] flex-1">
                  <ColonyCard colony={colony} wide />
                </View>
              ))}
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="-mx-5 grow-0"
              contentContainerClassName="gap-3 px-5"
            >
              {colonies.map((colony) => (
                <ColonyCard key={colony.driver} colony={colony} wide={false} />
              ))}
            </ScrollView>
          )}
        </Section>
      ) : null}

      {/* 2. Unified Weekly Cycle Observatory */}
      <Section
        title={PROGRESSION.weeklyTitle}
        trailing={
          <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
            {weekly.tokens > 0 ? `${tokenWords(weekly.tokens)} tokens` : weekly.weekStart}
          </AppText>
        }
      >
        <View
          className="overflow-hidden border border-foreground/8 bg-grouped-card"
          style={{ borderRadius: 20, borderCurve: "continuous" }}
        >
          <View className="flex-row">
            <CycleGauge
              part={weekly.burnProgress}
              value={usdWords(weekly.costUsd)}
              label={PROGRESSION.energyLabel}
              sub={weekly.nextBurnUsd === null ? "Max tier" : `→ ${usdWords(weekly.nextBurnUsd)}`}
              tint={crownTint}
            />
            <CycleGauge
              part={autonomy.oneShotRate ?? 0}
              value={autonomy.oneShotRate === null ? "-" : pctWords(autonomy.oneShotRate)}
              label="Zero-ask"
              sub={`${autonomy.oneShotSettled}/${autonomy.settled}`}
              tint="#2ad394"
              badge={weekly.autonomyGrade}
              divided
            />
            <CycleGauge
              part={autonomy.bullseyeRate ?? 0}
              value={autonomy.bullseyeRate === null ? "-" : pctWords(autonomy.bullseyeRate)}
              label="1-shot ans"
              sub={`${autonomy.bullseyeAnswers}/${autonomy.askedSettled}`}
              tint="#51a2ff"
              divided
            />
          </View>

          {/* Segmented Weekly Energy Tiers (with proportional fill on the active tier) */}
          <View className="gap-2 border-t border-border/60 px-4 py-3.5">
            <View className="flex-row items-center justify-between">
              <AppText className="text-xs font-t3-medium text-foreground">
                Weekly energy tiers
              </AppText>
              <AppText className="text-xs font-t3-medium text-foreground-muted" style={NUMBERS}>
                {usdWords(weekly.costUsd)}
              </AppText>
            </View>
            <View className="flex-row gap-1.5">
              {WEEKLY_BURN_USD.map((tier, idx) => {
                const prev = idx === 0 ? 0 : WEEKLY_BURN_USD[idx - 1]!;
                const fill =
                  weekly.costUsd >= tier
                    ? 1
                    : weekly.costUsd > prev
                      ? (weekly.costUsd - prev) / Math.max(1, tier - prev)
                      : 0;
                return (
                  <View key={tier} className="flex-1 items-center gap-1">
                    <View className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                      {fill > 0 ? (
                        <View
                          style={{
                            width: pct(fill),
                            height: "100%",
                            backgroundColor: crownTint,
                            borderRadius: 999,
                          }}
                        />
                      ) : null}
                    </View>
                    <AppText
                      className={`text-[10px] ${
                        fill >= 1 ? "font-t3-semibold text-foreground" : "text-foreground-muted"
                      }`}
                      style={NUMBERS}
                    >
                      {usdWords(tier)}
                    </AppText>
                  </View>
                );
              })}
            </View>
          </View>

          {macPct !== null && mobilePct !== null ? (
            <View className="gap-1.5 border-t border-border/60 px-4 py-3">
              <View className="flex-row items-center justify-between">
                <AppText className="text-xs font-t3-medium text-foreground" style={NUMBERS}>
                  Mac {pct(macPct)}
                </AppText>
                <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                  {autonomy.pocketCloses} pocket · {autonomy.relayHandoffs} relays
                </AppText>
                <AppText className="text-xs font-t3-medium text-foreground" style={NUMBERS}>
                  Phone {pct(mobilePct)}
                </AppText>
              </View>
              <View className="h-1.5 flex-row overflow-hidden rounded-full bg-foreground/10">
                <View style={{ width: pct(macPct), height: "100%", backgroundColor: "#51a2ff" }} />
                <View
                  style={{ width: pct(mobilePct), height: "100%", backgroundColor: "#a879e8" }}
                />
              </View>
            </View>
          ) : null}

          {hasCycleChips ? (
            <View className="flex-row flex-wrap gap-2 border-t border-border/60 px-4 py-3">
              {autonomy.tokensPerMessage !== null ? (
                <View className="rounded-full bg-screen px-2.5 py-1">
                  <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                    <AppText className="text-3xs font-t3-semibold text-foreground">
                      {tokenWords(autonomy.tokensPerMessage)}
                    </AppText>{" "}
                    / msg
                  </AppText>
                </View>
              ) : null}
              {autonomy.limitHits > 0 || autonomy.phoenixLandings > 0 ? (
                <View className="rounded-full bg-screen px-2.5 py-1">
                  <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                    <AppText className="text-3xs font-t3-semibold text-foreground">
                      {autonomy.limitHits}
                    </AppText>{" "}
                    overdrive ·{" "}
                    <AppText className="text-3xs font-t3-semibold text-foreground">
                      {autonomy.phoenixLandings}
                    </AppText>{" "}
                    2nd wind
                  </AppText>
                </View>
              ) : null}
              {care.movedBytes > 0 ? (
                <View className="flex-row items-center gap-1 rounded-full bg-screen px-2.5 py-1">
                  <SymbolView
                    name="internaldrive"
                    size={11}
                    tintColorClassName="accent-icon-muted"
                    type="monochrome"
                  />
                  <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                    {bytesWords(care.movedBytes)} offloaded
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Section>

      {/* 3. Model Strain Delta Comparator */}
      {models.length >= 2 ? (
        <Section title="Model deltas">
          <StrainDeltaCard models={models} />
        </Section>
      ) : null}

      {/* 4. Goal-Gradient "In Reach" */}
      {inReach.length > 0 ? (
        <Section title={PROGRESSION.inReachTitle}>
          <View className={wide ? "flex-row gap-2.5" : "gap-2"}>
            {inReach.map((goal) => (
              <View key={goal.id} className={wide ? "flex-1" : undefined}>
                <ReachPill goal={goal} />
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* 5. Compact Smooth Mastery Pillars */}
      <Section title="Mastery">
        <View
          className="overflow-hidden border border-foreground/8 bg-grouped-card"
          style={{ borderRadius: 20, borderCurve: "continuous" }}
        >
          {pillars.flatMap((pillar) =>
            pillar.ladders
              .filter((ladder) => ladder.have > 0 || ladder.earned > 0)
              .map((ladder, idx) => (
                <View
                  key={ladder.id}
                  className={
                    idx === 0 && pillar.id === pillars[0]?.id
                      ? "px-4 py-3"
                      : "border-t border-border/60 px-4 py-3"
                  }
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <AppText className="text-xs font-t3-medium text-foreground">
                      {masteryName(ladder.id)}
                    </AppText>
                    <View className="flex-row items-center gap-2">
                      <View className="flex-row gap-1">
                        {ladder.rungs.map((rung) => (
                          <View
                            key={rung}
                            className={`size-1.5 rounded-full ${
                              ladder.have >= rung ? "bg-foreground" : "bg-foreground/20"
                            }`}
                          />
                        ))}
                      </View>
                      <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                        {formatMasteryValue(ladder.have, ladder.unit)}
                        {ladder.next === null
                          ? ""
                          : ` / ${formatMasteryValue(ladder.next, ladder.unit)}`}
                      </AppText>
                    </View>
                  </View>
                  <View className={`mt-2 h-[3px] overflow-hidden rounded-full ${BAR.track}`}>
                    <View className={`h-full ${BAR.fill}`} style={{ width: pct(ladder.reach) }} />
                  </View>
                </View>
              )),
          )}
          {pillars.every((p) => p.ladders.every((l) => l.have === 0)) ? (
            <View className="px-4 py-3">
              <AppText className="text-xs text-foreground-muted">
                {PILLAR_NAMES.autonomy} · {PILLAR_NAMES.command} · {PILLAR_NAMES.reactor}
              </AppText>
            </View>
          ) : null}
        </View>
      </Section>
    </View>
  );
}
