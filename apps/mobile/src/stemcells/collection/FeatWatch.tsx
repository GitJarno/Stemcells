// Keeps each machine's collection current while the app is in front and delivers unified
// 3-tier Liquid Glass celebrations (Colony stages, Weekly Bloom, Autonomy moments, and Feats).
// Top-anchored pills clear asks and composers, so background asks no longer swallow moments.

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState } from "react-native";

import { useThreadShellsSelected } from "../upstream/cells";
import { OverlayPortal } from "../upstream/collection";
import { askMachine, machineConnectionOf, type SavedRemoteConnection } from "../upstream/machines";
import { useSavedRemoteConnections } from "../upstream/push";
import { FeatMoment } from "./FeatMoment";
import { celebrationKey, type MachineCelebration, nextCelebration } from "./moments";
import { baselinesHeld, readCollectionOf, useCollections } from "./read";

/** The ledger keeps a landing well inside a second; this long after a run changes, it is read. */
const LEDGER_WRITES_WITHIN = 2_500;

function readEach(saved: ReadonlyArray<SavedRemoteConnection>): void {
  for (const each of saved)
    void readCollectionOf(
      each.environmentId,
      machineConnectionOf(each),
      Date.now(),
      askMachine,
      true,
    );
}

export function FeatWatch() {
  const collections = useCollections();
  const { savedConnectionsById } = useSavedRemoteConnections();
  const runs = useThreadShellsSelected((threads) =>
    threads
      .flatMap((thread) =>
        thread.latestRun === null ||
        thread.archivedAt !== null ||
        thread.lineage.relationshipToParent === "subagent"
          ? []
          : [`${thread.id}:${thread.latestRun.runId}:${thread.latestRun.completedAt !== null}`],
      )
      .join(),
  );
  const [showing, setShowing] = useState<MachineCelebration | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());

  const readAll = useEffectEvent(() => readEach(Object.values(savedConnectionsById)));
  const read = useRef(runs);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read each machine's collection a beat after any run starts or ends, clearing the timer on change.
  useEffect(() => {
    if (read.current === runs) return;
    read.current = runs;
    const soon = setTimeout(() => readAll(), LEDGER_WRITES_WITHIN);
    return () => clearTimeout(soon);
  }, [runs]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read each machine's collection as the app starts and on each return to the front; remove the AppState listener on change.
  useEffect(() => {
    const saved = Object.values(savedConnectionsById);
    readEach(saved);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") readEach(saved);
    });
    return () => subscription.remove();
  }, [savedConnectionsById]);

  const held = showing === null ? undefined : collections.get(showing.environmentId);
  if (showing !== null && held === undefined) {
    setShowing(null);
  } else if (showing === null) {
    const next = nextCelebration(collections, baselinesHeld(), shown);
    if (next !== null) setShowing(next);
  }
  if (showing === null || held === undefined) return null;

  const saved = Object.values(savedConnectionsById).find(
    (each) => each.environmentId === showing.environmentId,
  );
  const threadId =
    showing.celebration.kind === "feat"
      ? (showing.celebration.standing.state.earned?.threadId ?? null)
      : showing.celebration.kind === "notice"
        ? showing.celebration.notice.threadId
        : showing.celebration.top.threadId;

  return (
    <OverlayPortal>
      <FeatMoment
        key={celebrationKey(showing)}
        environmentId={showing.environmentId}
        connection={saved === undefined ? null : machineConnectionOf(saved)}
        celebration={showing.celebration}
        worn={threadId === null ? [] : (held.worn[threadId] ?? [])}
        onDone={() => {
          setShown((before) => new Set(before).add(celebrationKey(showing)));
          setShowing(null);
        }}
      />
    </OverlayPortal>
  );
}
