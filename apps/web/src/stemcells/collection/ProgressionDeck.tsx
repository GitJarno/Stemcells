/* oxlint-disable shadcn/no-unknown-classes -- Stemcells' classes live in collection.css. */
// Visual-first Progression Deck for Web/Mac: Living Colonies with architectural specimen habitats
// and official provider logos, unified Weekly Cycle observatory, interactive Model Strain delta
// comparator, Goal-Gradient "In Reach", and smooth Mastery Pillars.

import { HardDriveIcon } from "lucide-react";
import { useState } from "react";

import {
  type Colony,
  type GoalInReach,
  type ModelProfile,
  type Progression,
  WEEKLY_BURN_USD,
} from "../../../../../stemcells/ledger/progression.ts";
import {
  bytesWords,
  colonyIdentityOf,
  colonyLevelLine,
  formatMasteryValue,
  goalProgressLine,
  goalTitle,
  masteryName,
  pctWords,
  PROGRESSION,
  strainLabel,
  tokenWords,
  usdWords,
} from "../../../../../stemcells/words/progression.ts";
import { brandTokenOf } from "../tokens/providers";
import { ProviderLogo } from "../upstream/providers";
import { SettingsSection } from "../upstream/settings";
import { ColonyArt } from "./ColonyArt";
import "./collection.css";

const pct = (value: number) => `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;

function pickWinner(a: number | null, b: number | null, lowerWins = false): "a" | "b" | "tie" {
  if (a === null || b === null || a === b) return "tie";
  return lowerWins ? (a < b ? "a" : "b") : a > b ? "a" : "b";
}

const tintOf = (driver: string | null, fallback = "var(--sc-rarity-rare)"): string => {
  const token = brandTokenOf(driver);
  return token === null ? fallback : `var(${token})`;
};

function ProviderMedallion(props: {
  readonly driver: string;
  readonly tint: string;
  readonly size?: "sm" | "md";
}) {
  const boxClass = props.size === "sm" ? "size-5.5 rounded-md" : "size-7.5 rounded-lg";
  const iconClass = props.size === "sm" ? "size-3" : "size-4";
  return (
    <span
      className={`colony-medallion inline-grid shrink-0 place-items-center ${boxClass}`}
      style={{ "--colony-hue": props.tint } as React.CSSProperties}
      aria-hidden="true"
    >
      <ProviderLogo driver={props.driver} className={iconClass} />
    </span>
  );
}

function CycleGauge(props: {
  readonly part: number;
  readonly value: string;
  readonly label: string;
  readonly sub: string;
  readonly tint: string;
  readonly badge?: string | null;
}) {
  const r = 25;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, props.part));
  return (
    <div className="flex flex-col items-center gap-1.5 px-3 py-4">
      <div className="relative grid size-[64px] place-items-center">
        <svg className="size-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
          <circle
            cx={32}
            cy={32}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.1}
            strokeWidth={4.5}
          />
          {clamped > 0 ? (
            <circle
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
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
          <span className="text-sm font-semibold text-foreground tabular-nums">{props.value}</span>
          {props.badge != null ? (
            <span className="text-2xs font-bold" style={{ color: props.tint }}>
              {props.badge}
            </span>
          ) : null}
        </div>
      </div>
      <span className="text-xs font-medium text-foreground">{props.label}</span>
      <span className="text-2xs text-muted-foreground tabular-nums">{props.sub}</span>
    </div>
  );
}

function ColonyCard(props: { readonly colony: Colony }) {
  const { colony } = props;
  const id = colonyIdentityOf(colony.driver);
  const tint = tintOf(colony.driver);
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
    <li
      className="colony-card relative flex flex-col overflow-hidden rounded-xl border border-border bg-card"
      data-crowned={colony.crowned ? "true" : undefined}
      style={{ "--colony-hue": tint } as React.CSSProperties}
    >
      <div className="colony-well relative flex h-[108px] flex-col justify-end overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-3.5 pt-2.5">
          <span className="truncate text-3xs font-medium uppercase tracking-widest text-muted-foreground/80">
            {id.habitat}
          </span>
          {colony.crowned ? (
            <span className="colony-crown inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-3xs font-bold uppercase tracking-wider">
              <span className="size-1.5 rounded-full" style={{ background: tint }} />
              {PROGRESSION.weeklyCrown}
            </span>
          ) : topStrain !== null ? (
            <span className="shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-3xs font-medium text-muted-foreground">
              {topStrain}
            </span>
          ) : null}
        </div>
        <ColonyArt form={id.form} stage={colony.stage} tint={tint} />
      </div>

      <div className="flex flex-col gap-2.5 px-3.5 pt-3 pb-3">
        <div className="flex items-center gap-2.5">
          <ProviderMedallion driver={colony.driver} tint={tint} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-foreground">{id.label}</div>
            <div
              className="truncate text-3xs font-semibold uppercase tracking-wider"
              style={{ color: tint }}
            >
              {colonyLevelLine(colony)}
            </div>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            {pct(colony.progress)}
          </span>
        </div>

        <div className="feat-bar" aria-hidden="true">
          <span style={{ width: pct(colony.progress), background: tint }} />
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border/60 border-t border-border/60">
        <div className="px-3 py-2.5">
          <div className="text-3xs uppercase tracking-wider text-muted-foreground">
            {PROGRESSION.energyLabel}
          </div>
          <div className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
            {energyText}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-3xs uppercase tracking-wider text-muted-foreground">
            {PROGRESSION.yieldLabel}
          </div>
          <div className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
            {yieldCount}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-3xs uppercase tracking-wider text-muted-foreground">
            {PROGRESSION.autonomyLabel}
          </div>
          <div className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
            {autoRate === null ? "-" : pctWords(autoRate)}
          </div>
        </div>
      </div>
    </li>
  );
}

function DeltaRow(props: {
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
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-3 items-center text-xs">
        <span
          className={`tabular-nums ${props.winner === "a" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
        >
          {props.aText}
        </span>
        <span className="text-center text-3xs font-medium uppercase tracking-wider text-muted-foreground">
          {props.label}
        </span>
        <span
          className={`text-end tabular-nums ${props.winner === "b" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
        >
          {props.bText}
        </span>
      </div>
      <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-1.5">
        <div className="flex h-1.5 justify-end overflow-hidden rounded-full bg-foreground/10">
          <span
            className="h-full rounded-full"
            style={{
              width: pct(props.aRatio),
              background: props.aTint,
              opacity: props.winner === "b" ? 0.38 : 1,
            }}
          />
        </div>
        <span className="h-2.5 w-px bg-foreground/20" aria-hidden="true" />
        <div className="flex h-1.5 justify-start overflow-hidden rounded-full bg-foreground/10">
          <span
            className="h-full rounded-full"
            style={{
              width: pct(props.bRatio),
              background: props.bTint,
              opacity: props.winner === "a" ? 0.38 : 1,
            }}
          />
        </div>
      </div>
    </div>
  );
}

function StrainDeltaCard(props: { readonly models: ReadonlyArray<ModelProfile> }) {
  const { models } = props;
  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(1);
  if (models.length < 2) return null;

  const a = models[leftIdx] ?? models[0]!;
  const b = models[rightIdx] ?? models[1]!;
  const aTint = tintOf(a.driver, "var(--sc-rarity-secret)");
  const bTint = tintOf(b.driver, "var(--sc-rarity-rare)");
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
    <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={cycleLeft}
          className="colony-pill flex items-center gap-1.5 rounded-full py-1 pl-2 pr-3 text-xs font-semibold text-foreground transition-opacity hover:opacity-85"
          style={{ "--colony-hue": aTint } as React.CSSProperties}
        >
          <span style={{ color: aTint }}>
            <ProviderLogo driver={a.driver} className="size-3.5" />
          </span>
          {aName}
        </button>
        <span className="text-3xs font-bold uppercase tracking-widest text-muted-foreground">
          VS
        </span>
        <button
          type="button"
          onClick={cycleRight}
          className="colony-pill flex items-center gap-1.5 rounded-full py-1 pl-3 pr-2 text-xs font-semibold text-foreground transition-opacity hover:opacity-85"
          style={{ "--colony-hue": bTint } as React.CSSProperties}
        >
          {bName}
          <span style={{ color: bTint }}>
            <ProviderLogo driver={b.driver} className="size-3.5" />
          </span>
        </button>
      </div>

      <div className="flex flex-col gap-3">
        <DeltaRow
          label="Zero-ask %"
          aText={pctWords(a.oneShotRate)}
          bText={pctWords(b.oneShotRate)}
          aRatio={a.oneShotRate ?? 0}
          bRatio={b.oneShotRate ?? 0}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.oneShotRate, b.oneShotRate)}
        />
        <DeltaRow
          label="Answer → Settle"
          aText={pctWords(a.bullseyeRate)}
          bText={pctWords(b.bullseyeRate)}
          aRatio={a.bullseyeRate ?? 0}
          bRatio={b.bullseyeRate ?? 0}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.bullseyeRate, b.bullseyeRate)}
        />
        <DeltaRow
          label="Avg solo"
          aText={a.avgAloneMin === null ? "-" : `${a.avgAloneMin}m`}
          bText={b.avgAloneMin === null ? "-" : `${b.avgAloneMin}m`}
          aRatio={(a.avgAloneMin ?? 0) / maxAlone}
          bRatio={(b.avgAloneMin ?? 0) / maxAlone}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.avgAloneMin, b.avgAloneMin)}
        />
        <DeltaRow
          label="Asks / Cell"
          aText={a.avgAsks === null ? "-" : String(a.avgAsks)}
          bText={b.avgAsks === null ? "-" : String(b.avgAsks)}
          aRatio={a.avgAsks === null ? 0 : 1 - Math.min(1, a.avgAsks / maxAsks) * 0.7}
          bRatio={b.avgAsks === null ? 0 : 1 - Math.min(1, b.avgAsks / maxAsks) * 0.7}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.avgAsks, b.avgAsks, true)}
        />
        <DeltaRow
          label="$ / Settled"
          aText={a.costPerSettledUsd === null ? "-" : usdWords(a.costPerSettledUsd)}
          bText={b.costPerSettledUsd === null ? "-" : usdWords(b.costPerSettledUsd)}
          aRatio={(a.costPerSettledUsd ?? 0) / maxCost}
          bRatio={(b.costPerSettledUsd ?? 0) / maxCost}
          aTint={aTint}
          bTint={bTint}
          winner={pickWinner(a.costPerSettledUsd, b.costPerSettledUsd, true)}
        />
      </div>
    </div>
  );
}

function ReachCard(props: { readonly goal: GoalInReach }) {
  const { goal } = props;
  const tint = tintOf(
    goal.driver,
    goal.horizon === "weekly" ? "var(--sc-rarity-rare)" : "var(--sc-success)",
  );
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {goal.driver !== null ? (
            <ProviderMedallion driver={goal.driver} tint={tint} size="sm" />
          ) : null}
          <span className="truncate text-xs font-semibold text-foreground">{goalTitle(goal)}</span>
        </div>
        <span className="text-xs font-bold tabular-nums" style={{ color: tint }}>
          {pct(goal.progress)}
        </span>
      </div>
      <div className="feat-bar" aria-hidden="true">
        <span style={{ width: pct(goal.progress), background: tint }} />
      </div>
      <span className="text-2xs text-muted-foreground tabular-nums">{goalProgressLine(goal)}</span>
    </li>
  );
}

export function ProgressionDeck(props: { readonly progression: Progression }) {
  const { colonies, models, weekly, autonomy, inReach, pillars, care } = props.progression;
  const crownTint = tintOf(weekly.crownedDriver, "var(--sc-rarity-secret)");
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
    <>
      {colonies.length > 0 ? (
        <SettingsSection title={PROGRESSION.coloniesTitle} variant="plain">
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {colonies.slice(0, 6).map((colony) => (
              <ColonyCard key={colony.driver} colony={colony} />
            ))}
          </ul>
        </SettingsSection>
      ) : null}

      <SettingsSection
        title={PROGRESSION.weeklyTitle}
        variant="plain"
        headerAction={
          <span className="text-xs text-muted-foreground tabular-nums">
            {weekly.tokens > 0 ? `${tokenWords(weekly.tokens)} tokens` : weekly.weekStart}
          </span>
        }
      >
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="grid grid-cols-3 divide-x divide-border/60">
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
              tint="var(--sc-success)"
              badge={weekly.autonomyGrade}
            />
            <CycleGauge
              part={autonomy.bullseyeRate ?? 0}
              value={autonomy.bullseyeRate === null ? "-" : pctWords(autonomy.bullseyeRate)}
              label="1-shot answer"
              sub={`${autonomy.bullseyeAnswers}/${autonomy.askedSettled}`}
              tint="var(--sc-rarity-rare)"
            />
          </div>

          <div className="flex flex-col gap-2 border-t border-border/60 px-4 py-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Weekly energy tiers</span>
              <span className="text-muted-foreground tabular-nums">{usdWords(weekly.costUsd)}</span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKLY_BURN_USD.map((tier, idx) => {
                const prev = idx === 0 ? 0 : WEEKLY_BURN_USD[idx - 1]!;
                const fill =
                  weekly.costUsd >= tier
                    ? 1
                    : weekly.costUsd > prev
                      ? (weekly.costUsd - prev) / Math.max(1, tier - prev)
                      : 0;
                return (
                  <div key={tier} className="flex flex-col items-center gap-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                      {fill > 0 ? (
                        <div
                          className="h-full rounded-full"
                          style={{ width: pct(fill), background: crownTint }}
                        />
                      ) : null}
                    </div>
                    <span
                      className={`text-3xs tabular-nums ${
                        fill >= 1 ? "font-semibold text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {usdWords(tier)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {macPct !== null && mobilePct !== null ? (
            <div className="flex flex-col gap-1.5 border-t border-border/60 px-4 py-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground tabular-nums">Mac {pct(macPct)}</span>
                <span className="text-2xs text-muted-foreground tabular-nums">
                  {autonomy.pocketCloses} pocket · {autonomy.relayHandoffs} relays
                </span>
                <span className="font-medium text-foreground tabular-nums">
                  Phone {pct(mobilePct)}
                </span>
              </div>
              <div className="flex h-1.5 overflow-hidden rounded-full bg-foreground/10">
                <span style={{ width: pct(macPct), background: "var(--sc-rarity-rare)" }} />
                <span style={{ width: pct(mobilePct), background: "var(--sc-rarity-secret)" }} />
              </div>
            </div>
          ) : null}

          {hasCycleChips ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-4 py-3 text-xs text-muted-foreground">
              {autonomy.tokensPerMessage !== null ? (
                <span className="rounded-full bg-background px-2.5 py-1 tabular-nums">
                  <strong className="text-foreground">
                    {tokenWords(autonomy.tokensPerMessage)}
                  </strong>{" "}
                  / msg
                </span>
              ) : null}
              {autonomy.limitHits > 0 || autonomy.phoenixLandings > 0 ? (
                <span className="rounded-full bg-background px-2.5 py-1 tabular-nums">
                  <strong className="text-foreground">{autonomy.limitHits}</strong> overdrive ·{" "}
                  <strong className="text-foreground">{autonomy.phoenixLandings}</strong> 2nd wind
                </span>
              ) : null}
              {care.movedBytes > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 tabular-nums">
                  <HardDriveIcon className="size-3" aria-hidden="true" />
                  {bytesWords(care.movedBytes)} offloaded
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </SettingsSection>

      {models.length >= 2 ? (
        <SettingsSection title="Model deltas" variant="plain">
          <StrainDeltaCard models={models} />
        </SettingsSection>
      ) : null}

      {inReach.length > 0 ? (
        <SettingsSection title={PROGRESSION.inReachTitle} variant="plain">
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {inReach.map((goal) => (
              <ReachCard key={goal.id} goal={goal} />
            ))}
          </ul>
        </SettingsSection>
      ) : null}

      {pillars.some((p) => p.ladders.some((l) => l.have > 0)) ? (
        <SettingsSection title="Mastery" variant="plain">
          <ul className="overflow-hidden rounded-xl border border-border bg-card">
            {pillars.flatMap((pillar) =>
              pillar.ladders
                .filter((ladder) => ladder.have > 0 || ladder.earned > 0)
                .map((ladder) => (
                  <li
                    key={ladder.id}
                    className="flex flex-col gap-1.5 border-b border-border/60 px-4 py-3 last:border-b-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-foreground">{masteryName(ladder.id)}</span>
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1" aria-hidden="true">
                          {ladder.rungs.map((rung) => (
                            <span
                              key={rung}
                              className={`size-1.5 rounded-full ${
                                ladder.have >= rung ? "bg-foreground" : "bg-foreground/20"
                              }`}
                            />
                          ))}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {formatMasteryValue(ladder.have, ladder.unit)}
                          {ladder.next === null
                            ? ""
                            : ` / ${formatMasteryValue(ladder.next, ladder.unit)}`}
                        </span>
                      </div>
                    </div>
                    <div className="feat-bar" aria-hidden="true">
                      <span style={{ width: pct(ladder.reach) }} />
                    </div>
                  </li>
                )),
            )}
          </ul>
        </SettingsSection>
      ) : null}
    </>
  );
}
