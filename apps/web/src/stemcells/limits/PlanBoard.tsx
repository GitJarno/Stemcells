import type { ReactNode } from "react";

import type { ModelSelection, SignedOutAccount } from "../upstream/limitAccounts";
import { type NewCells, saidNewCells } from "./newCells";

import { path, SIZE } from "../cell/look";
import { brandTokenOf } from "../tokens/providers";
import {
  bindingOf,
  boardOrder,
  DIAL_BANDS,
  DIAL_BOX,
  dialSectors,
  modelBindingOf,
  paceMark,
  type PlanReading,
  type PlanRow,
  type PlanTone,
  planMeta,
  ringFigure,
  ringSectorPath,
  standingOf,
  windowWhen,
} from "./plans";
import "./limits.css";

const CELL = path("awake");

/** A plan's ink: its provider's colour while there is room, amber when short, red when out. */
export function inkOf(driver: string, tone: PlanTone): string {
  if (tone === "out") return "var(--sc-error)";
  if (tone === "short") return "var(--sc-needs-you)";
  const token = brandTokenOf(driver);
  return token === null ? "var(--sc-dim)" : `var(${token})`;
}

/**
 * The Swiss Precision Disc SVG for a plan: borderless recessed outer band, two-tone overspend
 * wedge with a transparent carved pace cut once crossed (or a quiet tick before), and a machined
 * inner lane when a model carries its own window.
 */
export function DialSvg(props: { plan: PlanReading }) {
  const { plan } = props;
  const binding = bindingOf(plan);
  const model = modelBindingOf(plan);
  const driver = String(plan.account.driver);
  const used = plan.tone === "out" ? 100 : binding === null ? 0 : 100 - binding.left;
  const modelUsed = model === null ? 0 : 100 - model.left;
  const sectors = dialSectors(used, paceMark(plan), model !== null);
  const brandInk = inkOf(driver, "fine");
  const toneInk = inkOf(driver, plan.tone);
  const baseFill =
    plan.tone === "out" ? toneInk : plan.tone === "short" && !sectors.crossed ? toneInk : brandInk;
  const overFill = plan.tone === "short" ? toneInk : brandInk;
  const innerInk =
    model === null
      ? undefined
      : model.tone === "fine"
        ? `color-mix(in srgb, ${brandInk} 58%, var(--foreground))`
        : inkOf(driver, model.tone);
  return (
    <svg viewBox={`0 0 ${DIAL_BOX} ${DIAL_BOX}`} aria-hidden>
      <path d={sectors.well} fillRule="evenodd" data-stemcells-gauge-well="" />
      {sectors.base !== "" ? (
        <path
          d={sectors.base}
          fillRule="evenodd"
          data-stemcells-gauge-fill=""
          style={{ fill: baseFill }}
        />
      ) : null}
      {sectors.over !== "" ? (
        <path
          d={sectors.over}
          fillRule="evenodd"
          data-stemcells-gauge-over=""
          style={{ fill: overFill }}
        />
      ) : null}
      {model !== null ? (
        <path
          d={ringSectorPath(DIAL_BANDS.dual.innerIn, DIAL_BANDS.dual.innerOut, 0, 100)}
          fillRule="evenodd"
          data-stemcells-gauge-well=""
          data-model=""
        />
      ) : null}
      {model !== null && modelUsed > 0 ? (
        <path
          d={ringSectorPath(DIAL_BANDS.dual.innerIn, DIAL_BANDS.dual.innerOut, 0, modelUsed)}
          fillRule="evenodd"
          data-stemcells-gauge-fill=""
          data-model=""
          data-used={modelUsed}
          style={{ fill: innerInk, opacity: plan.tone === "out" ? 0.38 : 0.85 }}
        />
      ) : null}
      {sectors.notch !== null ? (
        <line
          data-stemcells-pace-notch=""
          data-crossed={sectors.crossed ? "" : undefined}
          {...sectors.notch}
        />
      ) : null}
    </svg>
  );
}

type BoardSize = "card" | "page";

export interface Clocks {
  readonly now: number;
  /** "15.40", or "Tue 10.00" once it isn't today. */
  readonly clock: (at: number) => string;
  /** "2h 25m". */
  readonly duration: (ms: number) => string;
}

/** A window: its name, when it resets or runs out, and the percent used over its bar. */
function Row(props: { driver: string; row: PlanRow; clocks: Clocks; size: BoardSize }) {
  const { reading } = props.row;
  const { now, clock, duration } = props.clocks;
  const used = 100 - reading.left;
  const even = reading.evenLeft === null ? null : 100 - reading.evenLeft;
  return (
    <li
      data-stemcells-plans-row=""
      data-tone={reading.tone}
      data-runs-out={reading.runsOutAt === null ? undefined : ""}
    >
      <span data-stemcells-plans-label="">{props.row.label}</span>
      <span data-stemcells-plans-when="">
        {windowWhen(reading, now, clock, duration, props.size === "page")}
      </span>
      <span data-stemcells-plans-used="">{used}%</span>
      <span data-stemcells-plans-bar="">
        {used > 0 ? (
          <i style={{ width: `${used}%`, background: inkOf(props.driver, reading.tone) }} />
        ) : null}
        {even !== null && even > 0 && even < 100 ? <u style={{ left: `${even}%` }} /> : null}
      </span>
    </li>
  );
}

/**
 * A plan's Cell in its provider's colour, its name, and on the page, muted, its tier when that
 * isn't the name and when it renews.
 */
function Name(props: { plan: PlanReading; size: BoardSize }) {
  const { plan } = props;
  const meta = props.size === "page" ? planMeta(plan) : null;
  return (
    <header data-stemcells-plans-name="" data-named={plan.named ? "true" : "false"}>
      <svg
        viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
        style={{ color: inkOf(String(plan.account.driver), "fine") }}
        fill="currentColor"
        aria-hidden
      >
        <path d={CELL} />
      </svg>
      <span>{plan.name}</span>
      {meta === null ? null : <small>{meta}</small>}
    </header>
  );
}

/** Where new Cells start, read for a plan, and how to start them there. */
export interface NewCellsOf {
  readonly on: (plan: PlanReading) => NewCells;
  readonly use: (environmentId: string, selection: ModelSelection) => void;
}

/**
 * What else stands on a plan: the Cells on it now, whether new Cells start on it where another
 * plan could take them (`saidNewCells`), and on the card the resets it can spend; then, where new
 * Cells start on another account of its provider, the way to start them here.
 */
function Aside(props: { plan: PlanReading; size: BoardSize; newCells?: NewCellsOf | undefined }) {
  const { plan } = props;
  const credits =
    props.size === "card" ? (plan.account.limits.resetCredits?.availableCount ?? 0) : 0;
  const newCells = props.newCells?.on(plan) ?? { kind: "none" };
  const words = [
    plan.working === 0 ? null : plan.working === 1 ? "1 Cell on it" : `${plan.working} Cells on it`,
    newCells.kind === "here" ? "New Cells start here" : null,
    credits === 0 ? null : credits === 1 ? "1 reset to spend" : `${credits} resets to spend`,
  ].filter((each) => each !== null);
  if (words.length === 0 && newCells.kind !== "use") return null;
  return (
    <p data-stemcells-plans-aside="">
      {words.length > 0 ? <span>{words.join(" · ")}</span> : null}
      {newCells.kind === "use" ? (
        <button
          type="button"
          data-stemcells-plans-use=""
          onClick={() => props.newCells?.use(newCells.environmentId, newCells.selection)}
        >
          Start new Cells here
        </button>
      ) : null}
    </p>
  );
}

/** Accounts that report no limits because they are signed out, each a way to sign in again. */
function SignedOut(props: {
  accounts: ReadonlyArray<SignedOutAccount>;
  nameOf: (account: SignedOutAccount) => string;
  onSignIn: () => void;
}) {
  if (props.accounts.length === 0) return null;
  return (
    <>
      <h4>Signed out</h4>
      <ul data-stemcells-plans-signed-out="">
        {props.accounts.map((account) => (
          <li key={account.key}>
            <span>{props.nameOf(account)}</span>
            <button type="button" onClick={props.onSignIn}>
              Sign in
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Rows(props: { plan: PlanReading; clocks: Clocks; size: BoardSize }) {
  const driver = String(props.plan.account.driver);
  return (
    <ul>
      {props.plan.rows.map((row) => (
        <Row key={row.label} driver={driver} row={row} clocks={props.clocks} size={props.size} />
      ))}
    </ul>
  );
}

/**
 * Every plan, a block each: its provider's Cell, its name and tier, then a row per window (the
 * session, the week, each model's own week), each its percent and when it resets, or when the
 * pace runs it out first, over a bar with a tick where an even pace would be; then the Cells on
 * it. The ring's card and the Usage page draw the same blocks, the ring's plan first.
 */
export function PlanBoard(props: {
  plans: ReadonlyArray<PlanReading>;
  ring: PlanReading | null;
  clocks: Clocks;
  size: BoardSize;
  /** Anything under a plan's rows, as the page's reset credits. */
  renderUnder?: (plan: PlanReading) => ReactNode;
  newCells?: NewCellsOf | undefined;
}) {
  return (
    <div data-stemcells-plans="" data-size={props.size}>
      {boardOrder(props.plans, props.ring).map((plan) => (
        <section key={plan.account.key} data-stemcells-plans-plan="">
          <Name plan={plan} size={props.size} />
          <Rows plan={plan} clocks={props.clocks} size={props.size} />
          <Aside plan={plan} size={props.size} newCells={props.newCells} />
          {props.renderUnder?.(plan) ?? null}
        </section>
      ))}
    </div>
  );
}

/** The plan you're on: the dial you clicked, grown, and where it stands. */
function Current(props: { plan: PlanReading; clocks: Clocks }) {
  const { plan, clocks } = props;
  const figure = ringFigure(plan, clocks.now);
  const standing = standingOf(plan, clocks.now, clocks.clock, clocks.duration);
  const model = modelBindingOf(plan);
  return (
    <div data-stemcells-plans-current="">
      <span data-stemcells-plans-dial="" data-tone={plan.tone} data-model={model ? "" : undefined}>
        <DialSvg plan={plan} />
        <b>{figure === null ? "–" : plan.tone === "out" ? figure : `${figure}%`}</b>
      </span>
      <div>
        <Name plan={plan} size="card" />
        {standing === null ? null : (
          <p data-stemcells-plans-standing="" data-tone={standing.tone}>
            <span>{standing.lead}</span>
            {standing.detail === null ? null : <small>{standing.detail}</small>}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * The ring's card, as the phone's sheet (`apps/mobile/src/stemcells/limits/PlanSheet.tsx`): the
 * plan you're on, then every other plan, the most room first, then the way to the Usage page.
 * A chat's ring opens it on the Cell first (`above`).
 */
export function PlanCard(props: {
  plans: ReadonlyArray<PlanReading>;
  ring: PlanReading;
  clocks: Clocks;
  above?: ReactNode;
  onUsage: () => void;
  newCells?: NewCellsOf;
  signedOut?: ReadonlyArray<SignedOutAccount>;
  nameOfSignedOut?: (account: SignedOutAccount) => string;
  /** A way to add an account, above the way to the Usage page. */
  addAccount?: ReactNode;
}) {
  const { plans, ring, clocks } = props;
  const rest = boardOrder(plans, ring).slice(1);
  const newCells = props.newCells && {
    ...props.newCells,
    on: saidNewCells(props.newCells.on, plans),
  };
  return (
    <div data-stemcells-plans-card="">
      {props.above}
      <h3>Limits</h3>
      <section data-stemcells-plans-plan="" data-current="">
        <Current plan={ring} clocks={clocks} />
        <Rows plan={ring} clocks={clocks} size="card" />
        <Aside plan={ring} size="card" newCells={newCells} />
      </section>
      {rest.length > 0 ? (
        <>
          <h4>{rest.length === 1 ? "Other plan" : "Other plans"}</h4>
          <PlanBoard plans={rest} ring={null} clocks={clocks} size="card" newCells={newCells} />
        </>
      ) : null}
      <SignedOut
        accounts={props.signedOut ?? []}
        nameOf={props.nameOfSignedOut ?? ((account) => account.displayName ?? account.instanceId)}
        onSignIn={props.onUsage}
      />
      {props.addAccount ?? null}
      <button type="button" data-stemcells-plans-usage="" onClick={props.onUsage}>
        Usage
      </button>
    </div>
  );
}
