import { useSyncExternalStore } from "react";

import type { EnvironmentId } from "../upstream/disk";
import { callMachine } from "../upstream/machines";
import { refreshDrives } from "./diskReading";
import {
  isWorktreeDriveAnswer,
  WORKTREE_DRIVE_EVERY_MS,
  WORKTREE_DRIVE_PATH,
  type WorktreeDriveAnswer,
} from "./worktreeDrive";

// Where a machine creates new worktrees, read from its own server every 10 s while visible.

function makeWorktreeDriveStore(environmentId: EnvironmentId) {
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
    if (reading || document.visibilityState !== "visible") return schedule();
    reading = true;
    const answer = await callMachine(environmentId, WORKTREE_DRIVE_PATH);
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

const stores = new Map<EnvironmentId, ReturnType<typeof makeWorktreeDriveStore>>();
const storeOf = (environmentId: EnvironmentId) => {
  const known = stores.get(environmentId);
  if (known !== undefined) return known;
  const store = makeWorktreeDriveStore(environmentId);
  stores.set(environmentId, store);
  return store;
};

const noSubscription = () => () => undefined;
const nothing = () => null;

export function useWorktreeDrive(environmentId: EnvironmentId | null): WorktreeDriveAnswer | null {
  const store = environmentId === null ? null : storeOf(environmentId);
  return useSyncExternalStore(store?.subscribe ?? noSubscription, store?.state ?? nothing);
}

/** Switches where new worktrees are created (`null` = back to the startup drive). */
export async function chooseWorktreeDrive(
  environmentId: EnvironmentId,
  driveId: string | null,
): Promise<
  | { readonly ok: true; readonly status: WorktreeDriveAnswer }
  | { readonly ok: false; readonly reason: string | null }
> {
  const answer = await callMachine(environmentId, WORKTREE_DRIVE_PATH, { driveId });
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
