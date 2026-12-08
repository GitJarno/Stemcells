import { useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { useMachineConnection } from "../upstream/disk";
import { callLine, refreshDrives } from "./drives";
import {
  isWorktreeDriveAnswer,
  WORKTREE_DRIVE_EVERY_MS,
  WORKTREE_DRIVE_PATH,
  type WorktreeDriveAnswer,
} from "./kit";

// Where a machine creates new worktrees, read from its own server when reachable directly.

function makeWorktreeDriveStore(environmentId: string) {
  let state: WorktreeDriveAnswer | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reading = false;
  const listeners = new Set<() => void>();
  const schedule = () => {
    clearTimeout(timer);
    if (listeners.size === 0) return;
    timer = setTimeout(() => void read(), WORKTREE_DRIVE_EVERY_MS);
  };
  const take = (next: WorktreeDriveAnswer) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const read = async () => {
    if (reading || AppState.currentState !== "active") return schedule();
    reading = true;
    const answer = await callLine(environmentId, WORKTREE_DRIVE_PATH);
    reading = false;
    if (answer.ok && answer.status === 200 && isWorktreeDriveAnswer(answer.body)) {
      take(answer.body);
    }
    schedule();
  };
  return {
    state: () => state,
    take,
    read,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      if (listeners.size === 1) void read();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) clearTimeout(timer);
      };
    },
  };
}

const stores = new Map<string, ReturnType<typeof makeWorktreeDriveStore>>();
const storeOf = (environmentId: string) => {
  const known = stores.get(environmentId);
  if (known !== undefined) return known;
  const store = makeWorktreeDriveStore(environmentId);
  stores.set(environmentId, store);
  return store;
};

const noSubscription = () => () => undefined;
const nothing = () => null;

/** Where a machine creates new worktrees; null without a direct line to it. */
export function useWorktreeDrive(environmentId: string): WorktreeDriveAnswer | null {
  const reached = useMachineConnection(environmentId)?.reach === "direct";
  const store = reached ? storeOf(environmentId) : null;
  return useSyncExternalStore(store?.subscribe ?? noSubscription, store?.state ?? nothing);
}

/** Switches where new worktrees are created (`null` = back to the startup drive). */
export async function chooseWorktreeDrive(
  environmentId: string,
  driveId: string | null,
): Promise<
  | { readonly ok: true; readonly status: WorktreeDriveAnswer }
  | { readonly ok: false; readonly reason: string | null }
> {
  const answer = await callLine(environmentId, WORKTREE_DRIVE_PATH, { driveId });
  if (!answer.ok) return { ok: false, reason: null };
  if (answer.status === 200 && isWorktreeDriveAnswer(answer.body)) {
    const status = answer.body;
    storeOf(environmentId).take(status);
    void refreshDrives(environmentId);
    return { ok: true, status };
  }
  const reason = (answer.body as { reason?: unknown } | null)?.reason;
  return { ok: false, reason: typeof reason === "string" ? reason : null };
}
