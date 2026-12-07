// Aski's own chat on each machine: read first from the server's Needs reading (`askiThreadId`,
// decoupled from `providerInstanceId` so Aski can run on any provider or model), falling back to
// the legacy `"aski"` provider instance or a pinned unsettled chat in the scratch project for
// older servers that haven't reported `askiThreadId` yet.

import { useSyncExternalStore } from "react";

import type { EnvironmentThreadShell } from "../upstream/threads";

/** Legacy provider instance id for older servers and historical chats. */
export const ASKI_INSTANCE = "aski";

type ChatShell = Pick<
  EnvironmentThreadShell,
  "id" | "environmentId" | "providerInstanceId" | "lineage" | "pinnedAt" | "createdAt" | "deletedAt"
> & {
  readonly projectId?: string;
  readonly settledOverride?: EnvironmentThreadShell["settledOverride"];
};

export interface MachineAskiIds {
  readonly threadId: string | null;
  readonly past: ReadonlyArray<string>;
}

const serverAski = new Map<string, MachineAskiIds>();
let version = 0;
const listeners = new Set<() => void>();

function notify(): void {
  version += 1;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Re-renders hooks whenever any machine's server-reported Aski id changes. */
export function useAskiVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/** Records a machine's Aski thread id (and retired past ids) from `/api/stemcells/needs` or `/aski/*`. */
export function noteServerAski(
  environmentId: string,
  threadId: string | null,
  past: ReadonlyArray<string> = [],
): void {
  const prev = serverAski.get(environmentId);
  if (
    prev !== undefined &&
    prev.threadId === threadId &&
    prev.past.length === past.length &&
    prev.past.every((id, index) => id === past[index])
  ) {
    return;
  }
  serverAski.set(environmentId, { threadId, past });
  notify();
}

export function forgetServerAski(environmentId: string): void {
  if (!serverAski.delete(environmentId)) return;
  notify();
}

export function resetServerAski(): void {
  if (serverAski.size === 0) return;
  serverAski.clear();
  notify();
}

const picks = new WeakMap<
  ReadonlyArray<ChatShell>,
  { readonly version: number; readonly scratchKey: string; readonly ids: ReadonlySet<string> }
>();

/**
 * The ids of Aski's active chats among `threads`, one a machine at most.
 * Uses server-reported `askiThreadId` first, then falls back for older servers to the legacy
 * `"aski"` provider instance or a pinned unsettled chat in `scratchProjectIds`.
 */
export function askiChatsOf(
  threads: ReadonlyArray<ChatShell>,
  scratchProjectIds?: ReadonlySet<string>,
): ReadonlySet<string> {
  const scratchKey =
    scratchProjectIds === undefined || scratchProjectIds.size === 0
      ? ""
      : [...scratchProjectIds].sort().join("\u0000");
  const known = picks.get(threads);
  if (known !== undefined && known.version === version && known.scratchKey === scratchKey) {
    return known.ids;
  }
  const own = new Map<string, ChatShell>();
  const resolved = new Set<string>();

  // 1. Authoritative server-reported active Aski thread per machine (skip if settled & unpinned).
  for (const [environmentId, info] of serverAski) {
    if (info.threadId === null) continue;
    const match = threads.find(
      (thread) =>
        thread.environmentId === environmentId &&
        thread.id === info.threadId &&
        thread.lineage.parentThreadId === null &&
        thread.deletedAt === null &&
        !(thread.settledOverride === "settled" && thread.pinnedAt == null),
    );
    if (match !== undefined) {
      own.set(environmentId, match);
      resolved.add(environmentId);
    }
  }

  // 2. Fallback for older servers (or before the first needs read): legacy `"aski"` instance.
  const pinnedRank = (chat: ChatShell) => (chat.pinnedAt == null ? 1 : 0);
  for (const thread of threads) {
    if (resolved.has(thread.environmentId)) continue;
    if (thread.providerInstanceId !== ASKI_INSTANCE) continue;
    if (thread.lineage.parentThreadId !== null || thread.deletedAt !== null) continue;
    if (thread.settledOverride === "settled" && thread.pinnedAt == null) continue;
    const held = own.get(thread.environmentId);
    if (
      held === undefined ||
      pinnedRank(thread) < pinnedRank(held) ||
      (pinnedRank(thread) === pinnedRank(held) && thread.createdAt < held.createdAt)
    ) {
      own.set(thread.environmentId, thread);
    }
  }

  // 3. Recovery fallback when a machine's Aski thread was switched off `"aski"` before the
  //    server upgraded: a pinned, unsettled top-level thread in that machine's scratch project.
  if (scratchProjectIds !== undefined && scratchProjectIds.size > 0) {
    for (const thread of threads) {
      if (own.has(thread.environmentId)) continue;
      if (thread.lineage.parentThreadId !== null || thread.deletedAt !== null) continue;
      if (thread.pinnedAt == null || thread.settledOverride === "settled") continue;
      if (
        thread.projectId === undefined ||
        !scratchProjectIds.has(`${thread.environmentId}:${thread.projectId}`)
      ) {
        continue;
      }
      const held = own.get(thread.environmentId);
      if (held === undefined || thread.createdAt < held.createdAt) {
        own.set(thread.environmentId, thread);
      }
    }
  }

  const picked = new Set([...own.values()].map((chat) => chat.id));
  picks.set(threads, { version, scratchKey, ids: picked });
  return picked;
}

/** Active and retired Aski chat ids (for excluding Aski from Cell lists and creatures). */
export function allAskiChatIds(
  threads: ReadonlyArray<ChatShell>,
  scratchProjectIds?: ReadonlySet<string>,
): ReadonlySet<string> {
  const active = askiChatsOf(threads, scratchProjectIds);
  let hasServerIds = false;
  for (const info of serverAski.values()) {
    if (info.past.length > 0 || info.threadId !== null) {
      hasServerIds = true;
      break;
    }
  }
  if (!hasServerIds) return active;
  const all = new Set(active);
  for (const info of serverAski.values()) {
    if (info.threadId !== null) all.add(info.threadId);
    for (const id of info.past) all.add(id);
  }
  return all;
}
