/* oxlint-disable shadcn/no-unknown-classes -- Stemcells' classes live in collection.css. */
// Visual-first Progression Deck for Web/Mac: Living Colonies grid, radial Weekly Energy &
// Autonomy rings, Mac vs. phone command split bar, interactive Model Strain Delta Comparator,
// Goal-Gradient "In Reach", smooth Mastery Pillars, and quiet Hangar Care.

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
import { SettingsSection } from "../upstream/settings";
import { ColonyArt } from "./ColonyArt";
import "./collection.css";

const pct = (value: number) => `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;

const tintOf = (driver: string | null, fallback = "var(--sc-rarity-rare)"): string => {
  const token = brandTokenOf(driver);
  return token === null ? fallback : `var(${token})`;
};

function MiniGauge(props: {
  readonly part: number;
  readonly value: string;
  readonly label: string;
  readonly sub: string;
  readonly tint: string;
  readonly badge?: string | null;
}) {
  const r = 25;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-3.5">
      <div className="relative grid size-[68px] place-items-center">
        <svg className="size-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
          <circle
            cx={32}
            cy={32}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.12}
            strokeWidth={5}
          />
          <circle
            cx={32}
            cy={32}
            r={r}
            fill="none"
            stroke={props.tint}
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, Math.max(0.02, props.part))} ${c}`}
          />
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

  return (
    <li
      className="colony-card flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3.5"
      data-crowned={colony.crowned ? "true" : undefined}
      style={{ "--colony-hue": tint } as React.CSSProperties}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-foreground">{id.label}</div>
          <div className="text-2xs font-semibold uppercase tracking-wider" style={{ color: tint }}>
            {colonyLevelLine(colony)}
          </div>
        </div>
        {colony.crowned ? (
          <span className="colony-crown shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold uppercase tracking-wider">
            {PROGRESSION.weeklyCrown}
          </span>
        ) : topStrain !== null ? (
          <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-2xs text-muted-foreground">
            {topStrain}
          </span>
        ) : null}
      </div>

      <div className="colony-well grid place-items-end justify-center rounded-md py-1">
        <ColonyArt form={id.form} stage={colony.stage} tint={tint} />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-2xs text-muted-foreground">
          <span className="truncate">{topStrain ?? id.habitat}</span>
          <span className="tabular-nums">{pct(colony.progress)}</span>
        </div>
        <div className="feat-bar" aria-hidden="true">
          <span style={{ width: pct(colony.progress), background: tint }} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-md bg-background px-2 py-1.5">
          <div className="text-2xs text-muted-foreground">{PROGRESSION.energyLabel}</div>
          <div className="text-xs font-semibold text-foreground tabular-nums">
            {colony.tokens > 0 ? tokenWords(colony.tokens) : usdWords(colony.costUsd)}
          </div>
        </div>
        <div className="rounded-md bg-background px-2 py-1.5">
          <div className="text-2xs text-muted-foreground">{PROGRESSION.yieldLabel}</div>
          <div className="text-xs font-semibold text-foreground tabular-nums">
            {colony.settled > 0 ? colony.settled : colony.landings}
          </div>
        </div>
        <div className="rounded-md bg-background px-2 py-1.5">
          <div className="text-2xs text-muted-foreground">{PROGRESSION.autonomyLabel}</div>
          <div className="text-xs font-semibold text-foreground tabular-nums">
            {pctWords(autoRate)}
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
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-3 items-center text-xs">
        <span
          className={`tabular-nums ${props.winner === "a" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
        >
          {props.aText}
        </span>
        <span className="text-center text-2xs font-medium uppercase tracking-wider text-muted-foreground">
          {props.label}
        </span>
        <span
          className={`text-end tabular-nums ${props.winner === "b" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
        >
          {props.bText}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="flex h-2 justify-end overflow-hidden rounded-full bg-foreground/10">
          <span
            className="h-full rounded-full"
            style={{
              width: pct(props.aRatio),
              background: props.aTint,
              opacity: props.winner === "b" ? 0.45 : 1,
            }}
          />
        </div>
        <div className="flex h-2 justify-start overflow-hidden rounded-full bg-foreground/10">
          <span
            className="h-full rounded-full"
            style={{
              width: pct(props.bRatio),
              background: props.bTint,
              opacity: props.winner === "a" ? 0.45 : 1,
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
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={cycleLeft}
          className="flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:border-foreground/40"
        >
          <span className="size-2 rounded-full" style={{ background: aTint }} />
          {aName}
        </button>
        <span className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">
          VS
        </span>
        <button
          type="button"
          onClick={cycleRight}
          className="flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:border-foreground/40"
        >
          {bName}
          <span className="size-2 rounded-full" style={{ background: bTint }} />
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        <DeltaRow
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
        <DeltaRow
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
        <DeltaRow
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
        <DeltaRow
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
        <DeltaRow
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
    <li className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-foreground">{goalTitle(goal)}</span>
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
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2.5">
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
              tint="var(--sc-success)"
              badge={weekly.autonomyGrade}
            />
            <MiniGauge
              part={autonomy.bullseyeRate ?? 0}
              value={pctWords(autonomy.bullseyeRate)}
              label="1-shot answer"
              sub={`${autonomy.bullseyeAnswers}/${autonomy.askedSettled}`}
              tint="var(--sc-rarity-rare)"
            />
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Weekly energy tiers</span>
                <span className="text-muted-foreground tabular-nums">
                  {usdWords(weekly.costUsd)}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKLY_BURN_USD.map((tier) => (
                  <div key={tier} className="flex flex-col items-center gap-1">
                    <div
                      className="h-1.5 w-full rounded-full"
                      style={{
                        background:
                          weekly.costUsd >= tier
                            ? crownTint
                            : "color-mix(in srgb, var(--sc-text) 12%, transparent)",
                      }}
                    />
                    <span className="text-2xs text-muted-foreground tabular-nums">
                      {usdWords(tier)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {macPct !== null && mobilePct !== null ? (
              <div className="flex flex-col gap-1.5 border-t border-border pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground tabular-nums">
                    Mac {pct(macPct)}
                  </span>
                  <span className="text-2xs text-muted-foreground tabular-nums">
                    {autonomy.pocketCloses} pocket · {autonomy.relayHandoffs} relays
                  </span>
                  <span className="font-medium text-foreground tabular-nums">
                    Phone {pct(mobilePct)}
                  </span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-foreground/10">
                  <span style={{ width: pct(macPct), background: "var(--sc-rarity-rare)" }} />
                  <span style={{ width: pct(mobilePct), background: "var(--sc-rarity-secret)" }} />
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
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
          </div>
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
          <ul className="overflow-hidden rounded-lg border border-border bg-card">
            {pillars.flatMap((pillar) =>
              pillar.ladders
                .filter((ladder) => ladder.have > 0 || ladder.earned > 0)
                .map((ladder) => (
                  <li
                    key={ladder.id}
                    className="flex flex-col gap-1.5 border-b border-border px-3.5 py-2.5 last:border-b-0"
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
