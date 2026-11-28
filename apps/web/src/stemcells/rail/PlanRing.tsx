import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";

import { ThisCell } from "../compaction/ThisCell";
import { inkOf, PaceNotch, PlanCard } from "../limits/PlanBoard";
import { newCellsOn } from "../limits/newCells";
import { bindingOf, modelBindingOf, type PlanReading, ringFigure } from "../limits/plans";
import { planOfInstance, usePlans } from "../limits/usePlans";
import type { CellRef } from "../tabs/layout";
import {
  formatDuration,
  newCellsSettingsOf,
  showLimitsOnUsage,
  signedOutOf,
  useCellInstance,
  useClockFormat,
  useLimitPresentations,
  useSetNewCellsSelection,
} from "../upstream/limits";
import { providerLook } from "../upstream/rail";
import { Popover, PopoverPopup, PopoverTrigger } from "../upstream/ui";
import { newClaudeAccount } from "../login/accounts";
import { type EnvironmentId, useAccounts, useAddClaudeAccount } from "../upstream/login";
import { useMinute } from "./clock";
import { CARD_PLACE, type CardPlace } from "./RailParts";
import "./rail.css";

const RADIUS = 11.5;
const CIRCLE = 2 * Math.PI * RADIUS;
/** A model's own window, inside the plan's. */
const MODEL_RADIUS = 8.6;
const MODEL_CIRCLE = 2 * Math.PI * MODEL_RADIUS;

/**
 * The plan you're on, as a ring: filled to what its binding window (the one that stops it first)
 * has used, amber when the pace runs it out before the reset, red once out, a notch at an even
 * pace; the percent inside, or once out how long until it frees. An arc inside, with no number,
 * is a model's own limit. A click opens every plan.
 */
export function PlanRing(props: { on: boolean; place: Exclude<CardPlace, "pane"> }) {
  const now = useMinute();
  const { ring } = usePlans(useLimitPresentations(), now);
  return <Ring ring={ring} now={now} on={props.on} place={props.place} />;
}

/**
 * A chat's ring, among its pane's buttons: the plan its Cell runs on, where that reports one.
 * Its card opens on the Cell before the plans.
 */
export function CellPlanRing(props: { cell: CellRef }) {
  const now = useMinute();
  const ring = planOfInstance(useLimitPresentations(), useCellInstance(props.cell), now);
  return (
    <Ring ring={ring} now={now} on={false} place="pane" above={<ThisCell cell={props.cell} />} />
  );
}

function Ring(props: {
  ring: PlanReading | null;
  now: number;
  on: boolean;
  place: CardPlace;
  above?: ReactNode;
}) {
  const { ring, now } = props;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const binding = ring === null ? null : bindingOf(ring);
  if (ring === null || binding === null) return null;

  const driver = String(ring.account.driver);
  const used = ring.tone === "out" ? 100 : 100 - binding.left;
  const model = modelBindingOf(ring);
  const modelUsed = model === null ? 0 : 100 - model.left;
  const figure = ringFigure(ring, now);
  const ink = inkOf(driver, ring.tone);
  const label =
    ring.tone === "out"
      ? `${providerLook(ring.account.driver).name} · ${ring.name}: limited, frees in ${figure}`
      : `${providerLook(ring.account.driver).name} · ${ring.name}: ${used}% used`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={label}
            aria-current={props.on ? "page" : undefined}
            {...(props.place === "pane"
              ? { "data-stemcells-pane-ring": "" }
              : { "data-stemcells-rail-plate": "" })}
            data-on={props.on || open ? "true" : "false"}
          />
        }
      >
        <span data-stemcells-gauge="" data-tone={ring.tone} data-model={model ? "" : undefined}>
          <svg viewBox="0 0 28 28" aria-hidden>
            <circle cx="14" cy="14" r={RADIUS} data-stemcells-gauge-track="" />
            {used > 0 ? (
              <circle
                cx="14"
                cy="14"
                r={RADIUS}
                data-stemcells-gauge-fill=""
                style={{ stroke: ink }}
                strokeDasharray={`${(CIRCLE * used) / 100} ${CIRCLE}`}
                transform="rotate(-90 14 14)"
              />
            ) : null}
            <PaceNotch plan={ring} />
            {model === null ? null : (
              <circle
                cx="14"
                cy="14"
                r={MODEL_RADIUS}
                data-stemcells-gauge-track=""
                data-model=""
              />
            )}
            {model !== null && modelUsed > 0 ? (
              <circle
                cx="14"
                cy="14"
                r={MODEL_RADIUS}
                data-stemcells-gauge-fill=""
                data-model=""
                style={{ stroke: inkOf(driver, model.tone) }}
                strokeDasharray={`${(MODEL_CIRCLE * modelUsed) / 100} ${MODEL_CIRCLE}`}
                transform="rotate(-90 14 14)"
              />
            ) : null}
          </svg>
          <b
            data-stemcells-gauge-figure=""
            style={ring.tone === "fine" ? undefined : { color: ink }}
          >
            {figure}
          </b>
        </span>
      </PopoverTrigger>
      <PopoverPopup {...CARD_PLACE[props.place]} padding="none" width="lg">
        <Card
          ring={ring}
          now={now}
          above={props.above}
          onAccounts={() => {
            setOpen(false);
            void navigate({ to: "/settings/providers" });
          }}
          onUsage={() => {
            setOpen(false);
            showLimitsOnUsage();
            void navigate({ to: "/usage" });
          }}
        />
      </PopoverPopup>
    </Popover>
  );
}

/**
 * The ring's card, read while it is open: every plan, the ring's first, with the Cells on each,
 * the accounts signed out, and the way to add one.
 */
function Card(props: {
  ring: PlanReading;
  now: number;
  above?: ReactNode;
  onUsage: () => void;
  onAccounts: () => void;
}) {
  const presentations = useLimitPresentations();
  const { plans, accountOf, instancesOf } = usePlans(presentations, props.now);
  const clock = useClockFormat(props.now);
  const setNewCells = useSetNewCellsSelection();
  const newCellsSettings = newCellsSettingsOf(presentations);
  const accounts = useAccounts();
  return (
    <PlanCard
      plans={plans}
      ring={plans.find((plan) => plan.account.key === props.ring.account.key) ?? props.ring}
      clocks={{ now: props.now, clock, duration: formatDuration }}
      above={props.above}
      newCells={{
        on: (plan) => newCellsOn(plan.account, newCellsSettings, accountOf, instancesOf),
        use: (environmentId, selection) => void setNewCells(environmentId, selection),
      }}
      signedOut={signedOutOf(presentations)}
      addAccount={
        accounts.environmentId === null ? null : (
          <AddClaudeAccount
            environmentId={accounts.environmentId}
            takenIds={accounts.takenIds}
            takenHomes={accounts.takenHomes}
            onAdded={props.onAccounts}
          />
        )
      }
      nameOfSignedOut={(account) => account.displayName ?? providerLook(account.driver).name}
      onUsage={props.onUsage}
    />
  );
}

/**
 * Adds a Claude account, a config folder of its own as the Usage page's Accounts add one, then
 * opens Settings › Providers, where it signs in.
 */
function AddClaudeAccount(props: {
  environmentId: EnvironmentId;
  takenIds: ReadonlySet<string>;
  takenHomes: ReadonlySet<string>;
  onAdded: () => void;
}) {
  const add = useAddClaudeAccount(props.environmentId);
  const [adding, setAdding] = useState(false);
  return (
    <button
      type="button"
      data-stemcells-plans-usage=""
      disabled={adding}
      onClick={() => {
        setAdding(true);
        void add(newClaudeAccount(props.takenIds, props.takenHomes))
          .then((added) => {
            if (added) props.onAdded();
          })
          .finally(() => setAdding(false));
      }}
    >
      {adding ? "Adding a Claude account…" : "Add a Claude account"}
    </button>
  );
}
