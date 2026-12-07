// A chat's Cell on the phone: its face from its chat's status, what it was
// dealt with the crew, its provider's colours, on the theme's ground.

import { useEffect, useState } from "react";

import {
  type EnvironmentThreadShell,
  resolveThreadListV2Status,
  useEnvironmentProvidersSelected,
  useThemeAppearance,
} from "../upstream/cells";
import { CellFigure } from "./CellFigure";
import { CellModelFigure } from "./CellModelFigure";
import { useCellModelOn } from "./modelPreview";
import type { Notch } from "./notch";
import { faceOf, faceTurnsAt } from "./mood";
import { useCellLook } from "./roster";

/** The provider instance a chat runs on. */
export function instanceOf(thread: EnvironmentThreadShell): string {
  return thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId;
}

/** The driver of the provider a chat runs on (`claudeAgent`, `codex`, …), as its machine names it. */
export function useDriverOf(thread: EnvironmentThreadShell): string | null {
  const instanceId = instanceOf(thread);
  return useEnvironmentProvidersSelected((byEnvironment) => {
    const providers = byEnvironment.get(thread.environmentId);
    return providers?.find((provider) => provider.instanceId === instanceId)?.driver ?? null;
  });
}

export function ThreadCell(props: {
  readonly thread: EnvironmentThreadShell;
  /** Points a cell of the miniature is drawn. */
  readonly points?: number;
  /** Acts out its scene while it works or cheers; otherwise, and by default, held still, it only blinks. */
  readonly plays?: boolean;
  /** Put away (settled or snoozed): it sleeps. */
  readonly away?: boolean;
  /** Its machine is out of reach: it peers. */
  readonly lineDown?: boolean;
  /** When it forms, if the view showing it is where it's first seen (`forming.ts`). */
  readonly formingFrom?: number | undefined;
  /** Out of sight: it stands still and reads no clock (`CellFigure`). */
  readonly held?: boolean;
  /** It heads its chat: drawn from its model while that preview is on (`modelPreview.ts`). */
  readonly stage?: boolean;
  /** Cut around a mark that stands over it (`notch.tsx`). */
  readonly notch?: Notch;
}) {
  const { thread } = props;
  const driver = useDriverOf(thread);
  const look = useCellLook(thread.id);
  const ground = useThemeAppearance() === "light" ? "light" : "black";
  const modelled = useCellModelOn() && props.stage === true;
  const [now, setNow] = useState(Date.now);
  const face = faceOf(thread, resolveThreadListV2Status(thread), {
    now,
    driver,
    away: props.away,
    lineDown: props.lineDown,
  });
  const turnsAt = faceTurnsAt(thread, driver, now);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Rerender when the face next turns; clear the timer on change.
  useEffect(() => {
    if (turnsAt === undefined) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, turnsAt - Date.now()));
    return () => clearTimeout(timer);
  }, [turnsAt]);
  const run = thread.latestRun;
  const landedAt =
    run?.status === "completed" && run.completedAt !== null
      ? Date.parse(run.completedAt)
      : undefined;
  if (modelled)
    return (
      <CellModelFigure
        name={thread.id}
        mood={face.mood}
        activity={face.activity}
        provider={driver}
        look={look}
        points={props.points}
        held={props.held}
        notch={props.notch}
      />
    );
  return (
    <CellFigure
      name={thread.id}
      mood={face.mood}
      activity={face.activity}
      provider={driver}
      look={look}
      points={props.points}
      plays={props.plays === true && (face.activity !== undefined || face.mood === "pleased")}
      ground={ground}
      formingFrom={props.formingFrom}
      held={props.held}
      landedAt={landedAt}
      notch={props.notch}
    />
  );
}
