import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { useMachineConnection } from "../upstream/disk";
import { askMachine } from "../upstream/machines";
import { DISK_PATH, type DriveReading, type MachineDrives, STARTUP_DRIVE } from "./kit";

// A machine's drives, and one drive's reading, from that machine's own server, as the Mac's
// Settings › Disk reads them (`apps/web/src/stemcells/disk/diskReading.ts`). Read only while the
// app is in front and something shows them; reading a drive keeps its walk alive on the machine.

const ANSWER_WITHIN_MS = 8_000;

type Answer =
  | { readonly ok: true; readonly status: number; readonly body: unknown }
  | { readonly ok: false };

/** A JSON request to the machine; null `body` for a GET. */
export async function callLine(
  environmentId: string,
  path: string,
  body: object | null = null,
  search: Readonly<Record<string, string>> = {},
): Promise<Answer> {
  const query = Object.entries(search)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  const asked = `${path}${query === "" ? "" : `?${query}`}`;
  // A machine asleep mid-request would hold its reader's next tick until iOS gives up.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ANSWER_WITHIN_MS);
  try {
    const response = await askMachine(
      environmentId,
      asked,
      body === null
        ? { signal: abort.signal }
        : {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
            signal: abort.signal,
          },
    );
    if (response === null) return { ok: false };
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text === "" ? null : JSON.parse(text);
    } catch {
      parsed = null;
    }
    return { ok: true, status: response.status, body: parsed };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

const inFront = () => AppState.currentState === "active";

const NO_DRIVES: MachineDrives = { status: "unknown", drives: [] };
const DRIVES_EVERY_MS = 10_000;

/** One reader per machine, however many tiles ask. */
function makeDrivesStore(environmentId: string) {
  let state = NO_DRIVES;
  let lastBody = "";
  let timer: ReturnType<typeof setInterval> | undefined;
  let back: { remove: () => void } | undefined;
  let waiting = 0;
  let latest = 0;
  const listeners = new Set<() => void>();
  const read = async () => {
    if (!inFront()) return;
    latest += 1;
    const ticket = latest;
    waiting += 1;
    const answer = await callLine(environmentId, `${DISK_PATH}/drives`);
    waiting -= 1;
    // A failed read keeps the last; a server without the route stays unknown. An older answer
    // never overwrites one asked for since, like the read after opening a drive.
    if (ticket !== latest || !answer.ok || answer.status !== 200) return;
    const text = JSON.stringify(answer.body);
    if (text === lastBody) return;
    lastBody = text;
    const body = answer.body as Omit<MachineDrives, "status">;
    state = {
      status: "known",
      drives: body.drives,
      ...(body.warnBelow === undefined ? {} : { warnBelow: body.warnBelow }),
    };
    for (const listener of listeners) listener();
  };
  // A machine slow to answer has one question waiting, not one per tick.
  const poll = () => {
    if (waiting === 0) void read();
  };
  return {
    read,
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        poll();
        timer = setInterval(poll, DRIVES_EVERY_MS);
        // Back at the front: a reading from before is no glance at the machine now.
        back = AppState.addEventListener("change", poll);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        clearInterval(timer);
        back?.remove();
      };
    },
  };
}

const drivesStores = new Map<string, ReturnType<typeof makeDrivesStore>>();

function drivesStoreOf(environmentId: string) {
  const known = drivesStores.get(environmentId);
  if (known !== undefined) return known;
  const store = makeDrivesStore(environmentId);
  drivesStores.set(environmentId, store);
  return store;
}

const noSubscription = () => () => undefined;
const noDrives = () => NO_DRIVES;

/** A machine's drives, read every 10 s while anything shows them; unknown without a direct line. */
export function useDrives(environmentId: string | null): MachineDrives {
  const reached = useMachineConnection(environmentId)?.reach === "direct";
  const store = environmentId === null || !reached ? null : drivesStoreOf(environmentId);
  return useSyncExternalStore(store?.subscribe ?? noSubscription, store?.state ?? noDrives);
}

/** Refreshes a machine's drive list immediately (e.g. after a move finishes). */
export const refreshDrives = (environmentId: string) => drivesStoreOf(environmentId).read();

/** Opens or closes a drive to being looked inside; false when the machine didn't take it. */
export async function setLookInside(
  environmentId: string,
  id: string,
  on: boolean,
): Promise<boolean> {
  const answer = await callLine(environmentId, `${DISK_PATH}/drive/look-inside`, { id, on });
  if (!answer.ok || answer.status !== 200) return false;
  await drivesStoreOf(environmentId).read();
  return true;
}

interface CachedReading {
  readonly reading: DriveReading;
  readonly text: string;
}

/** Per-drive in-memory cache so switching drives or machines renders in 0 ms without flicker. */
const readingCache = new Map<string, CachedReading>();

interface HeldReading {
  readonly key: string;
  readonly reading: DriveReading | null;
  readonly failed: boolean;
}

/**
 * A drive, read again every few seconds while the app is in front: free space live, the
 * measurement as soon as its walk ends. Switching drives shows its cached reading immediately
 * while revalidating in the background.
 */
export function useDriveReading(environmentId: string | null, driveId: string) {
  const reached = useMachineConnection(environmentId)?.reach === "direct";
  const key = `${environmentId}/${driveId}`;
  const [held, setHeld] = useState<HeldReading | null>(() => {
    const cached = readingCache.get(key);
    return cached === undefined ? null : { key, reading: cached.reading, failed: false };
  });
  const readNow = useRef<{ readonly key: string; readonly read: (again: boolean) => void } | null>(
    null,
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Poll the drive while the app is in front, faster during a walk, and stop on unmount or a change of drive.
  useEffect(() => {
    if (environmentId === null || !reached) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest = 0;
    const cached = readingCache.get(key);
    let lastText = cached?.text ?? "";
    const read = async (again: boolean) => {
      clearTimeout(timer);
      latest += 1;
      const ticket = latest;
      let scanning = false;
      if (inFront() || again) {
        const measure: Record<string, string> = again ? { measure: "again" } : {};
        const answer =
          driveId === STARTUP_DRIVE
            ? await callLine(environmentId, DISK_PATH, null, measure)
            : await callLine(environmentId, `${DISK_PATH}/drive`, null, {
                id: driveId,
                ...measure,
              });
        // A read overtaken by a newer one neither shows nor starts a second chain of reads.
        if (stopped || ticket !== latest) return;
        const next = answer.ok && answer.status === 200 ? (answer.body as DriveReading) : null;
        if (next !== null) scanning = next.scanning;
        if (next === null) {
          lastText = "";
          setHeld((last) => ({
            key,
            reading: last?.key === key ? last.reading : (readingCache.get(key)?.reading ?? null),
            failed: true,
          }));
        } else {
          // The same answer again keeps the reading it was, so the field has nothing to redraw.
          const text = JSON.stringify(next);
          if (text !== lastText) {
            lastText = text;
            readingCache.set(key, { reading: next, text });
            setHeld({ key, reading: next, failed: false });
          }
        }
      }
      // Faster while a walk runs, so live progressive bands and completion show promptly.
      if (!stopped) timer = setTimeout(() => void read(false), scanning ? 1_200 : 5_000);
    };
    readNow.current = { key, read: (again) => void read(again) };
    void read(false);
    const back = AppState.addEventListener("change", (state) => {
      if (state === "active") void read(false);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      back.remove();
      readNow.current = null;
    };
  }, [key, environmentId, driveId, reached]);

  const current =
    held?.key === key
      ? held
      : readingCache.has(key)
        ? { key, reading: readingCache.get(key)!.reading, failed: false }
        : null;
  return {
    reading: current?.reading ?? null,
    failed: current?.failed ?? false,
    /** Measures the drive again; given the key it was asked for, only while that drive shows. */
    measureAgain: (forKey: string = key) => {
      if (readNow.current?.key === forKey) readNow.current.read(true);
    },
  };
}
