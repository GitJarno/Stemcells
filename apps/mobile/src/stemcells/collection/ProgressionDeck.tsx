// Visual-first Progression Deck for iPhone & iPhone Duo: Living Colonies grid, Model Strain
// visual delta comparator (e.g., Neon vs. Opus diverging bars), radial Autonomy & Weekly Energy
// rings, Mac vs. phone command split bar, Goal-Gradient "In Reach", and quiet Hangar Care.

import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { AppText, SymbolView } from "../upstream/disk";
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

/** Visual ring gauge with numeric readout inside: minimal prose, instant readability. */
function MiniGauge(props: {
  readonly part: number;
  readonly value: string;
  readonly label: string;
  readonly sub: string;
  readonly tint: string;
  readonly badge?: string | null;
}) {
  const track = useResolveClassNames("text-foreground").color;
  const size = 66;
  const r = 25;
  const c = 2 * Math.PI * r;
  return (
    <View className="flex-1 items-center gap-1.5 rounded-2xl bg-grouped-card px-2.5 py-3">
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
            strokeOpacity={0.12}
            strokeWidth={5}
          />
          <Circle
            cx={32}
            cy={32}
            r={r}
            fill="none"
            stroke={props.tint}
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, Math.max(0.02, props.part))} ${c}`}
          />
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

/** One living Colony card: morphogenetic habitat silhouette, Weekly Bloom crown, Strain pill, 3-pillar bars. */
function ColonyCard(props: { readonly colony: Colony; readonly wide: boolean }) {
  const { colony } = props;
  const id = colonyIdentityOf(colony.driver);
  const tint = providerTintOf(colony.driver, "base");
  const topStrain = strainLabel(colony.topModel);
  const autoRate = colony.settled > 0 ? colony.oneShotSettled / colony.settled : null;

  return (
    <View
      className="gap-2.5 rounded-2xl bg-grouped-card p-3.5"
      style={{
        width: props.wide ? undefined : 236,
        flex: props.wide ? 1 : undefined,
        borderWidth: colony.crowned ? 1 : 0,
        borderColor: colony.crowned ? withAlpha(tint, 0.45) : undefined,
      }}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1">
          <AppText className="text-sm font-t3-semibold text-foreground" numberOfLines={1}>
            {id.label}
          </AppText>
          <AppText
            className="text-3xs font-t3-bold uppercase tracking-wider"
            style={{ color: tint }}
          >
            {colonyLevelLine(colony)}
          </AppText>
        </View>
        {colony.crowned ? (
          <View
            className="rounded-full px-2 py-0.5"
            style={{
              backgroundColor: withAlpha(tint, 0.16),
              borderWidth: 1,
              borderColor: withAlpha(tint, 0.36),
            }}
          >
            <AppText className="text-3xs font-t3-bold uppercase" style={{ color: tint }}>
              {PROGRESSION.weeklyCrown}
            </AppText>
          </View>
        ) : topStrain !== null ? (
          <View className="rounded-full bg-screen px-2 py-0.5">
            <AppText className="text-3xs font-t3-medium text-foreground-muted">{topStrain}</AppText>
          </View>
        ) : null}
      </View>

      <View
        className="items-center justify-end rounded-xl py-1"
        style={{ backgroundColor: withAlpha(tint, 0.08) }}
      >
        <ColonyArt form={id.form} stage={colony.stage} tint={tint} width={148} height={78} />
      </View>

      <View className="gap-1">
        <View className="flex-row items-center justify-between">
          <AppText className="text-3xs text-foreground-muted" numberOfLines={1}>
            {topStrain ?? id.habitat}
          </AppText>
          <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
            {pct(colony.progress)}
          </AppText>
        </View>
        <View className={`h-1.5 overflow-hidden rounded-full ${BAR.track}`}>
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

      {/* Compact 3-pillar micro-metrics: Energy / Yield / Autonomy */}
      <View className="flex-row gap-1.5">
        <View className="flex-1 rounded-lg bg-screen px-2 py-1.5">
          <AppText className="text-3xs text-foreground-muted">{PROGRESSION.energyLabel}</AppText>
          <AppText className="text-xs font-t3-semibold text-foreground" style={NUMBERS}>
            {colony.tokens > 0 ? tokenWords(colony.tokens) : usdWords(colony.costUsd)}
          </AppText>
        </View>
        <View className="flex-1 rounded-lg bg-screen px-2 py-1.5">
          <AppText className="text-3xs text-foreground-muted">{PROGRESSION.yieldLabel}</AppText>
          <AppText className="text-xs font-t3-semibold text-foreground" style={NUMBERS}>
            {colony.settled > 0 ? colony.settled : colony.landings}
          </AppText>
        </View>
        <View className="flex-1 rounded-lg bg-screen px-2 py-1.5">
          <AppText className="text-3xs text-foreground-muted">{PROGRESSION.autonomyLabel}</AppText>
          <AppText className="text-xs font-t3-semibold text-foreground" style={NUMBERS}>
            {pctWords(autoRate)}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/** Diverging visual bar row comparing Model A vs Model B with automatic winner emphasis. */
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
    <View className="gap-1">
      <View className="flex-row items-center justify-between">
        <AppText
          className={`text-xs ${props.winner === "a" ? "font-t3-bold text-foreground" : "text-foreground-muted"}`}
          style={NUMBERS}
        >
          {props.aText}
        </AppText>
        <AppText className="text-3xs font-t3-medium uppercase tracking-wider text-foreground-muted">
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
        <View className="h-2 flex-1 flex-row justify-end overflow-hidden rounded-full bg-foreground/10">
          <View
            style={{
              width: pct(props.aRatio),
              height: "100%",
              backgroundColor: props.aTint,
              opacity: props.winner === "b" ? 0.45 : 1,
              borderRadius: 999,
            }}
          />
        </View>
        <View className="h-2 flex-1 flex-row justify-start overflow-hidden rounded-full bg-foreground/10">
          <View
            style={{
              width: pct(props.bRatio),
              height: "100%",
              backgroundColor: props.bTint,
              opacity: props.winner === "a" ? 0.45 : 1,
              borderRadius: 999,
            }}
          />
        </View>
      </View>
    </View>
  );
}

/** Side-by-side visual Model Strain comparator (e.g., Neon vs. Opus). */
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
    <View className="gap-3 rounded-2xl bg-grouped-card p-4">
      <View className="flex-row items-center justify-between gap-2">
        <Pressable
          onPress={cycleLeft}
          className="flex-row items-center gap-1.5 rounded-full px-3 py-1 active:opacity-75"
          style={{
            backgroundColor: withAlpha(aTint, 0.16),
            borderWidth: 1,
            borderColor: withAlpha(aTint, 0.4),
          }}
        >
          <View className="size-2 rounded-full" style={{ backgroundColor: aTint }} />
          <AppText className="text-xs font-t3-semibold text-foreground">{aName}</AppText>
        </Pressable>
        <AppText className="text-3xs font-t3-bold uppercase tracking-wider text-foreground-muted">
          VS
        </AppText>
        <Pressable
          onPress={cycleRight}
          className="flex-row items-center gap-1.5 rounded-full px-3 py-1 active:opacity-75"
          style={{
            backgroundColor: withAlpha(bTint, 0.16),
            borderWidth: 1,
            borderColor: withAlpha(bTint, 0.4),
          }}
        >
          <AppText className="text-xs font-t3-semibold text-foreground">{bName}</AppText>
          <View className="size-2 rounded-full" style={{ backgroundColor: bTint }} />
        </Pressable>
      </View>

      <View className="gap-2.5">
        <DeltaBarRow
          label="Zero-ask %"
          aText={pctWords(a.oneShotRate)}
          bText={pctWords(b.oneShotRate)}
          aRatio={a.oneShotRate ?? 0}
          bRatio={b.oneShotRate ?? 0}
          aTint={aTint}
          bTint={bTint}
          winner={
            (a.oneShotRate ?? -1) > (b.oneShotRate ?? -1)
              ? "a"
              : (b.oneShotRate ?? -1) > (a.oneShotRate ?? -1)
                ? "b"
                : "tie"
          }
        />
        <DeltaBarRow
          label="Answer → Settle"
          aText={pctWords(a.bullseyeRate)}
          bText={pctWords(b.bullseyeRate)}
          aRatio={a.bullseyeRate ?? 0}
          bRatio={b.bullseyeRate ?? 0}
          aTint={aTint}
          bTint={bTint}
          winner={
            (a.bullseyeRate ?? -1) > (b.bullseyeRate ?? -1)
              ? "a"
              : (b.bullseyeRate ?? -1) > (a.bullseyeRate ?? -1)
                ? "b"
                : "tie"
          }
        />
        <DeltaBarRow
          label="Avg solo"
          aText={a.avgAloneMin === null ? "-" : `${a.avgAloneMin}m`}
          bText={b.avgAloneMin === null ? "-" : `${b.avgAloneMin}m`}
          aRatio={(a.avgAloneMin ?? 0) / maxAlone}
          bRatio={(b.avgAloneMin ?? 0) / maxAlone}
          aTint={aTint}
          bTint={bTint}
          winner={
            (a.avgAloneMin ?? -1) > (b.avgAloneMin ?? -1)
              ? "a"
              : (b.avgAloneMin ?? -1) > (a.avgAloneMin ?? -1)
                ? "b"
                : "tie"
          }
        />
        <DeltaBarRow
          label="Asks / Cell"
          aText={a.avgAsks === null ? "-" : String(a.avgAsks)}
          bText={b.avgAsks === null ? "-" : String(b.avgAsks)}
          aRatio={a.avgAsks === null ? 0 : 1 - Math.min(1, a.avgAsks / maxAsks) * 0.7}
          bRatio={b.avgAsks === null ? 0 : 1 - Math.min(1, b.avgAsks / maxAsks) * 0.7}
          aTint={aTint}
          bTint={bTint}
          winner={
            a.avgAsks !== null && b.avgAsks !== null
              ? a.avgAsks < b.avgAsks
                ? "a"
                : b.avgAsks < a.avgAsks
                  ? "b"
                  : "tie"
              : "tie"
          }
        />
        <DeltaBarRow
          label="$ / Settled"
          aText={a.costPerSettledUsd === null ? "-" : usdWords(a.costPerSettledUsd)}
          bText={b.costPerSettledUsd === null ? "-" : usdWords(b.costPerSettledUsd)}
          aRatio={(a.costPerSettledUsd ?? 0) / maxCost}
          bRatio={(b.costPerSettledUsd ?? 0) / maxCost}
          aTint={aTint}
          bTint={bTint}
          winner={
            a.costPerSettledUsd !== null && b.costPerSettledUsd !== null
              ? a.costPerSettledUsd < b.costPerSettledUsd
                ? "a"
                : b.costPerSettledUsd < a.costPerSettledUsd
                  ? "b"
                  : "tie"
              : "tie"
          }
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
    <View className="gap-1.5 rounded-2xl bg-grouped-card px-3.5 py-3">
      <View className="flex-row items-center justify-between gap-2">
        <AppText className="shrink text-xs font-t3-semibold text-foreground" numberOfLines={1}>
          {goalTitle(goal)}
        </AppText>
        <AppText className="text-xs font-t3-bold" style={[NUMBERS, { color: tint }]}>
          {pct(goal.progress)}
        </AppText>
      </View>
      <View className={`h-1.5 overflow-hidden rounded-full ${BAR.track}`}>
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

  return (
    <View className="gap-6">
      {/* 1. Living Colonies */}
      {colonies.length > 0 ? (
        <Section title={PROGRESSION.coloniesTitle}>
          {wide ? (
            <View className="flex-row flex-wrap gap-3">
              {colonies.slice(0, 4).map((colony) => (
                <View key={colony.driver} className="min-w-[200px] flex-1">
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

      {/* 2. Weekly Cycle & Autonomy Visual Rings */}
      <Section
        title={PROGRESSION.weeklyTitle}
        trailing={
          <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
            {weekly.tokens > 0 ? `${tokenWords(weekly.tokens)} tokens` : weekly.weekStart}
          </AppText>
        }
      >
        <View className="gap-3">
          <View className="flex-row gap-2.5">
            <MiniGauge
              part={weekly.burnProgress}
              value={usdWords(weekly.costUsd)}
              label={PROGRESSION.energyLabel}
              sub={weekly.nextBurnUsd === null ? "Max tier" : `→ ${usdWords(weekly.nextBurnUsd)}`}
              tint={crownTint}
            />
            <MiniGauge
              part={autonomy.oneShotRate ?? 0}
              value={pctWords(autonomy.oneShotRate)}
              label="Zero-ask"
              sub={`${autonomy.oneShotSettled}/${autonomy.settled}`}
              tint="#2ad394"
              badge={weekly.autonomyGrade}
            />
            <MiniGauge
              part={autonomy.bullseyeRate ?? 0}
              value={pctWords(autonomy.bullseyeRate)}
              label="1-shot ans"
              sub={`${autonomy.bullseyeAnswers}/${autonomy.askedSettled}`}
              tint="#51a2ff"
            />
          </View>

          {/* Segmented Weekly Burn Tier Bar + Mac vs Phone Split Bar */}
          <View className="gap-3 rounded-2xl bg-grouped-card p-3.5">
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between">
                <AppText className="text-xs font-t3-medium text-foreground">
                  Weekly energy tiers
                </AppText>
                <AppText className="text-xs text-foreground-muted" style={NUMBERS}>
                  {usdWords(weekly.costUsd)}
                </AppText>
              </View>
              <View className="flex-row gap-1">
                {WEEKLY_BURN_USD.map((tier) => {
                  const done = weekly.costUsd >= tier;
                  return (
                    <View key={tier} className="flex-1 items-center gap-1">
                      <View
                        className="h-1.5 w-full rounded-full"
                        style={{
                          backgroundColor: done ? crownTint : withAlpha("#888888", 0.2),
                        }}
                      />
                      <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                        {usdWords(tier)}
                      </AppText>
                    </View>
                  );
                })}
              </View>
            </View>

            {macPct !== null && mobilePct !== null ? (
              <View className="gap-1.5 border-t border-border pt-3">
                <View className="flex-row items-center justify-between">
                  <AppText className="text-xs font-t3-medium text-foreground">
                    Mac {pct(macPct)}
                  </AppText>
                  <AppText className="text-3xs text-foreground-muted" style={NUMBERS}>
                    {autonomy.pocketCloses} pocket · {autonomy.relayHandoffs} relays
                  </AppText>
                  <AppText className="text-xs font-t3-medium text-foreground">
                    Phone {pct(mobilePct)}
                  </AppText>
                </View>
                <View className="h-2 flex-row overflow-hidden rounded-full bg-foreground/10">
                  <View
                    style={{ width: pct(macPct), height: "100%", backgroundColor: "#51a2ff" }}
                  />
                  <View
                    style={{ width: pct(mobilePct), height: "100%", backgroundColor: "#a879e8" }}
                  />
                </View>
              </View>
            ) : null}

            {/* Compact Overdrive / Second Wind / Leverage / Hangar Care chips */}
            <View className="flex-row flex-wrap gap-2 border-t border-border pt-3">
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
          </View>
        </View>
      </Section>

      {/* 3. Model Strain Delta Comparator (Neon vs. Opus, tap chips to switch) */}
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
        <View className="overflow-hidden rounded-2xl bg-grouped-card">
          {pillars.flatMap((pillar) =>
            pillar.ladders
              .filter((ladder) => ladder.have > 0 || ladder.earned > 0)
              .map((ladder, idx) => (
                <View
                  key={ladder.id}
                  className={
                    idx === 0 && pillar.id === pillars[0]?.id
                      ? "px-3.5 py-2.5"
                      : "border-t border-border px-3.5 py-2.5"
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
                  <View className={`mt-1.5 h-[3px] overflow-hidden rounded-full ${BAR.track}`}>
                    <View className={`h-full ${BAR.fill}`} style={{ width: pct(ladder.reach) }} />
                  </View>
                </View>
              )),
          )}
          {pillars.every((p) => p.ladders.every((l) => l.have === 0)) ? (
            <View className="px-3.5 py-3">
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
