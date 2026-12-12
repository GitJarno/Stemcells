// Each machine's reading, fresh without a stream: on coming to the front, each minute (a
// stuck Cell asks by the clock), and when one of its chats changes in T3's live data. A
// streaming Cell changes many times a second, so a machine is read at most once a gap, a beat
// after the change its server derives from too.

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { readKept, writeKept } from "../upstream/kept";
import { machineConnectionOf, type SavedRemoteConnection } from "../upstream/machines";
import { useSavedRemoteConnections } from "../upstream/push";
import { forgetServerAski, noteServerAski } from "../aski/chat";
import { forgetCollectionOf, readCollectionOf } from "../collection/read";
import { forgetRenewalsOf, readRenewalsOf } from "../limits/renewals";
import { SETTLE_BEAT_MS } from "../rail/tabPrewarm";
import { keptText, readingsKept, readNeeds, type Reading } from "./read";

/** After a chat changes: its machine derives the asks from the same change. */
const BEAT_MS = 400;
/** The least time between two reads of one machine. */
const GAP_MS = 1_500;

/** Each machine's last list, kept between launches, so the first screen stands as they last did. */
const KEPT = "readings.json";

function keep(map: ReadonlyMap<string, Reading>) {
  void writeKept(KEPT, keptText(map));
}

let readings: ReadonlyMap<string, Reading> = readingsKept(readKept(KEPT));
for (const [environmentId, reading] of readings) {
  if (reading.state !== "none" && reading.list?.askiThreadId !== undefined) {
    noteServerAski(environmentId, reading.list.askiThreadId, reading.list.askiPastThreadIds ?? []);
  }
}
const connections = new Map<string, SavedRemoteConnection>();
const reading = new Map<string, Promise<Reading>>();
const waiting = new Map<string, ReturnType<typeof setTimeout>>();
const lastRead = new Map<string, number>();
const listeners = new Set<() => void>();

function publish(environmentId: string, next: Reading | null) {
  const map = new Map(readings);
  if (next === null) {
    map.delete(environmentId);
    forgetServerAski(environmentId);
  } else {
    map.set(environmentId, next);
    // An unreachable machine repeats the old list, which can predate a successful Fresh Aski.
    if (next.state === "read" && next.list.askiThreadId !== undefined) {
      noteServerAski(environmentId, next.list.askiThreadId, next.list.askiPastThreadIds ?? []);
    }
  }
  readings = map;
  keep(map);
  for (const listener of listeners) listener();
}

/** Reads `environmentId` now, or joins the read under way; its reading, once in. */
export function readMachine(environmentId: string): Promise<Reading | null> {
  const under = reading.get(environmentId);
  if (under !== undefined) return under;
  const saved = connections.get(environmentId);
  if (saved === undefined) return Promise.resolve(null);
  const connection = machineConnectionOf(saved);
  const before = readings.get(environmentId);
  const last = before === undefined || before.state === "none" ? null : before.list;
  const read = readNeeds(connection, last).then((next) => {
    reading.delete(environmentId);
    lastRead.set(environmentId, Date.now());
    // Forgotten meanwhile (the connection removed): nothing to show it for.
    if (connections.has(environmentId)) publish(environmentId, next);
    // A machine with a line has a collection (what its Cells wear by the person's choice) and
    // its plans' renewals.
    if (next.state === "read") {
      void readCollectionOf(environmentId, connection);
      void readRenewalsOf(environmentId, connection);
    }
    return next;
  });
  reading.set(environmentId, read);
  return read;
}

/** Reads `environmentId` a beat from now, or once the gap since its last read has passed. */
export function readSoon(environmentId: string) {
  if (waiting.has(environmentId)) return;
  const since = Date.now() - (lastRead.get(environmentId) ?? 0);
  const timer = setTimeout(
    () => {
      waiting.delete(environmentId);
      // A change during a read is read once that read is in.
      if (reading.has(environmentId))
        void reading.get(environmentId)?.then(() => readSoon(environmentId));
      else void readMachine(environmentId);
    },
    Math.max(BEAT_MS, GAP_MS - since),
  );
  waiting.set(environmentId, timer);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useReadings(): ReadonlyMap<string, Reading> {
  return useSyncExternalStore(subscribe, () => readings);
}

/**
 * Keeps every saved machine's reading fresh while the home is in front: `chats` are the
 * machines' chats as T3 holds them, `minute` the home's clock.
 */
export function useKeepReading(
  chats: ReadonlyArray<{ readonly environmentId: string }>,
  minute: string,
  inFront: boolean,
): void {
  const { savedConnectionsById } = useSavedRemoteConnections();
  const seen = useRef(new Map<string, ReadonlyArray<unknown>>());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follow the saved connections into the reader, forgetting removed machines and reading new ones.
  useEffect(() => {
    const saved = Object.values(savedConnectionsById);
    for (const id of connections.keys())
      if (!saved.some((connection) => connection.environmentId === id)) {
        connections.delete(id);
        forgetCollectionOf(id);
        forgetRenewalsOf(id);
        publish(id, null);
      }
    for (const connection of saved) {
      const before = connections.get(connection.environmentId);
      connections.set(connection.environmentId, connection);
      if (!inFront) continue;
      if (before === undefined) void readMachine(connection.environmentId);
      // A route that just connected, or another route taken: read it through that one.
      else if (before !== connection) readSoon(connection.environmentId);
    }
  }, [savedConnectionsById, inFront]);

  // Each minute while in front; none behind a chat. Defer foreground refresh by a short settle
  // beat once initial readings exist so rapid tab switches never contend with the vertical glide.
  const tick = inFront ? minute : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read every machine on coming to the front, each minute, and on the app's return; remove the AppState listener on change.
  useEffect(() => {
    if (tick === null) return;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const readAll = () => {
      for (const id of connections.keys()) void readMachine(id);
    };
    if (lastRead.size === 0) {
      readAll();
    } else {
      settleTimer = setTimeout(readAll, SETTLE_BEAT_MS);
    }
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") readAll();
    });
    return () => {
      if (settleTimer !== undefined) clearTimeout(settleTimer);
      subscription.remove();
    };
  }, [tick]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read a machine again once one of its chats changed in T3's live data.
  useEffect(() => {
    const byMachine = new Map<string, unknown[]>();
    for (const chat of chats) {
      const list = byMachine.get(chat.environmentId) ?? [];
      list.push(chat);
      byMachine.set(chat.environmentId, list);
    }
    for (const [id, list] of byMachine) {
      const before = seen.current.get(id);
      const changed =
        before === undefined ||
        before.length !== list.length ||
        list.some((chat, index) => chat !== before[index]);
      seen.current.set(id, list);
      // The first sight is the front's own read.
      if (changed && before !== undefined && inFront) readSoon(id);
    }
  }, [chats, inFront]);
}

/**
 * Keeps a chat's machine read while the chat shows, for the ask it docks: the home reads none
 * behind a chat. An ask comes and goes as a turn starts or ends, and a stall by the `minute`.
 */
export function useKeepReadingChat(
  environmentId: string | null,
  threadId: string,
  busy: boolean,
  minute: string,
): void {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the chat's machine on opening it, as its turn starts or ends, and each minute.
  useEffect(() => {
    if (environmentId !== null) readSoon(environmentId);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- The Cell, its turn and the minute say when to read, not what.
  }, [environmentId, threadId, busy, minute]);
}
