import { useEffect, useState } from "react";

import { currentActivity } from "../cell/activity";
import { CellBuds } from "../cell/CellBuds";
import { CellFigure } from "../cell/CellFigure";
import { CellModelFigure } from "../cell/CellModelFigure";
import { useForming } from "../cell/forming";
import { bodyLift } from "../cell/look";
import { useCellModelOn } from "../cell/modelPreview";
import { useShownActivity } from "../cell/useShownActivity";
import { useCellGround } from "../upstream/appearance";
import {
  useCellBuds,
  useCellCalls,
  useCellDeep,
  useCellLandedAt,
  useCellLanding,
  useCellSubagentsAway,
} from "../upstream/cellWork";
import { useCellLineDown } from "../upstream/lineDown";
import { useCellDriver } from "../upstream/providers";
import { useCellStatus, useCellWakesAt } from "../upstream/status";
import { activityOfStatus, moodAt, moodTurnsAt, thinkingQuietly } from "./cellMood";
import type { CellRef } from "./layout";
import { useRosterLook } from "./roster";

/** Points a sprite pixel is drawn in a tab or a pane header: small beside a label. */
const POINTS = 1;

/**
 * A chat's Cell, small, its look dealt by thread id (`roster.ts`) and its face from the chat's
 * status. Its box holds hats too, lifted so its body's weight centres on what's beside it
 * (`bodyLift`); `points` is a sprite pixel. A `stage` adds its Subcells' buds and its forming.
 */
export function CellMark(props: {
  cell: CellRef | null;
  points?: number;
  stage?: boolean;
  /**
   * A row's Cell that forms where it stands (`rail/Planned.tsx`), as a stage's does. A word is
   * the forming's own key (`cell/forming.ts`): a plan's card forms the same Cell on its own beat.
   */
  forms?: boolean | string;
  /** Its provider's driver while its chat isn't known here yet. */
  driver?: string | null | undefined;
}) {
  const status = useCellStatus(props.cell);
  const provider = useCellDriver(props.cell) ?? props.driver ?? null;
  const ground = useCellGround();
  const working = status === "Working";
  const calls = useCellCalls(props.cell, working);
  const raw = currentActivity(working, calls);
  const shown = useShownActivity(raw);
  const away = useCellSubagentsAway(props.cell);
  const activity = shown ?? activityOfStatus(status, away);
  const deep = useCellDeep(props.cell, working, thinkingQuietly(raw, shown));
  const buds = useCellBuds(props.cell, working);
  const landedAt = useCellLandedAt(props.cell);
  const wakesAt = useCellWakesAt(props.cell);
  const { strength, flexes, diff } = useCellLanding(props.cell);
  const look = useRosterLook(props.cell?.threadId);
  const forming = useForming(
    typeof props.forms === "string"
      ? props.forms
      : props.stage || props.forms
        ? props.cell?.threadId
        : undefined,
  );
  const modelled = useCellModelOn() && props.stage === true;
  const [now, setNow] = useState(Date.now);
  const turnsAt = moodTurnsAt(status, landedAt, now, wakesAt);
  const mood = moodAt(status, landedAt, now, useCellLineDown(props.cell), wakesAt);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Rerender when the mood next turns; clear the timer on change.
  useEffect(() => {
    if (turnsAt === undefined) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, turnsAt - Date.now()));
    return () => clearTimeout(timer);
  }, [turnsAt]);
  return (
    <span
      className="relative flex shrink-0"
      style={{ translate: `0 ${-bodyLift(props.points ?? POINTS)}px` }}
      data-stemcells-cell-status={status ?? "idle"}
      data-stemcells-cell-box={props.stage ? props.cell?.threadId : undefined}
    >
      {/* First, so the Cell is drawn over its buds: one steps out from behind it. */}
      {props.stage ? (
        <CellBuds subcells={buds} provider={provider} points={props.points ?? POINTS} />
      ) : null}
      {modelled ? (
        <CellModelFigure
          name={props.cell?.threadId ?? ""}
          mood={mood === "awake" && deep ? "meditating" : mood}
          activity={activity}
          provider={provider}
          look={look}
          points={props.points ?? POINTS}
          strength={strength}
        />
      ) : (
        <CellFigure
          name={props.cell?.threadId ?? ""}
          ground={ground}
          mood={mood === "awake" && deep ? "meditating" : mood}
          activity={activity}
          provider={provider}
          look={look}
          points={props.points ?? POINTS}
          strength={strength}
          flexes={flexes}
          diff={diff}
          landedAt={landedAt}
          forming={forming}
          watches={props.stage}
        />
      )}
    </span>
  );
}
