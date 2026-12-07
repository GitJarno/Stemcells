// Keeps this window's collection current, and delivers unified 3-tier celebration pills:
// read when the workspace comes up, a beat after any run starts or ends, and on tab return.

import { useEffect, useRef, useState } from "react";

import { useMinute } from "../rail/clock";
import { useMomentChats } from "../upstream/askiMoments";
import { FeatCard } from "./FeatCard";
import { type Celebration, celebrationOf } from "./fresh";
import { baselineHeld, readCollection, useCollection } from "./read";

/** The ledger keeps a landing well inside a second; this long after a run changes, it is read. */
const LEDGER_WRITES_WITHIN = 2_500;

export function CollectionWatch() {
  const collection = useCollection();
  const minute = useMinute();
  const chats = useMomentChats(null, new Date(minute).toISOString());
  const runs = chats.map((chat) => `${chat.threadId}:${chat.run?.id}:${chat.run?.ended}`).join();
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [showing, setShowing] = useState<Celebration | null>(null);
  const read = useRef(runs);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the machine's collection a beat after any run starts or ends, clearing the timer on change.
  useEffect(() => {
    if (read.current === runs) return;
    read.current = runs;
    const soon = setTimeout(() => void readCollection(), LEDGER_WRITES_WITHIN);
    return () => clearTimeout(soon);
  }, [runs]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the machine's collection as the workspace comes up and whenever the window comes back into view.
  useEffect(() => {
    void readCollection();
    const shown = () => {
      if (document.visibilityState === "visible") void readCollection();
    };
    document.addEventListener("visibilitychange", shown);
    return () => document.removeEventListener("visibilitychange", shown);
  }, []);
  if (collection === null) return null;
  const next = celebrationOf(showing, baselineHeld(), collection, dismissed);
  if (showing === null && next !== null) setShowing(next);
  if (showing !== null && next === null) setShowing(null);
  if (showing === null || next === null) return null;
  const threadId =
    next.kind === "feat"
      ? (next.standing.state.earned?.threadId ?? null)
      : next.kind === "notice"
        ? next.notice.threadId
        : next.top.threadId;
  return (
    <FeatCard
      key={next.id}
      celebration={next}
      worn={threadId === null ? [] : (collection.worn[threadId] ?? [])}
      onDone={() => {
        setDismissed((before) => {
          const updated = new Set(before);
          updated.add(next.id);
          if (next.kind === "rollup") {
            for (const id of next.ids) updated.add(id);
          }
          return updated;
        });
        setShowing(null);
      }}
    />
  );
}
