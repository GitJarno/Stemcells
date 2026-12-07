// Whether a machine auto-prepares a read-only cleanup Cell under its warn threshold:
// default off, kept on that machine's server (`POST /api/stemcells/disk/auto-prepare`), and read
// via the lightweight `/api/stemcells/disk/volume` endpoint (never triggers a scan).

import { useEffect, useSyncExternalStore } from "react";

import { askMachine, type MachineConnection } from "../upstream/machines";
import { createChoices, postToMachine, useChoice } from "./chosen";

const POST_PATH = "/api/stemcells/disk/auto-prepare";
const READ_PATH = "/api/stemcells/disk/volume";
const FRESH_MS = 60_000;

const chosen = createChoices<boolean>();

const fetched = new Map<string, { readonly enabled: boolean; readonly at: number }>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
let fetchedVersion = 0;

function publishFetched() {
  fetchedVersion += 1;
  for (const listener of listeners) listener();
}

function subscribeFetched(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function ensureLoaded(environmentId: string, connection: MachineConnection | null) {
  if (connection === null || inFlight.has(environmentId)) return;
  const cached = fetched.get(environmentId);
  if (cached !== undefined && Date.now() - cached.at < FRESH_MS) return;
  inFlight.add(environmentId);
  void askMachine(connection.environmentId, READ_PATH)
    .then(async (answer) => {
      if (answer?.ok !== true) return;
      const body = (await answer.json()) as { readonly autoPrepare?: boolean };
      fetched.set(environmentId, { enabled: body.autoPrepare === true, at: Date.now() });
      publishFetched();
    })
    .catch(() => {})
    .finally(() => {
      inFlight.delete(environmentId);
    });
}

/** Whether automatic cleanup preparation is on for this machine (defaults to false). */
export function useAutoPrepare(
  environmentId: string,
  connection: MachineConnection | null,
): boolean {
  const optimistic = useChoice(chosen, environmentId);
  useSyncExternalStore(subscribeFetched, () => fetchedVersion);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Synchronize auto-prepare state from the machine's volume endpoint on mount.
  useEffect(() => {
    ensureLoaded(environmentId, connection);
  }, [environmentId, connection]);
  return optimistic?.choice ?? fetched.get(environmentId)?.enabled ?? false;
}

/** Toggles automatic cleanup preparation on the machine; false when the server refused it. */
export async function chooseAutoPrepare(
  environmentId: string,
  connection: MachineConnection,
  enabled: boolean,
): Promise<boolean> {
  const taken = await chosen.choose(environmentId, enabled, () =>
    postToMachine(connection, POST_PATH, { enabled }),
  );
  if (taken) {
    fetched.set(environmentId, { enabled, at: Date.now() });
    publishFetched();
  }
  return taken;
}
