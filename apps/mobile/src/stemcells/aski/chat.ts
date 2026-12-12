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

type AskiReports = ReadonlyMap<string, MachineAskiIds>;

let serverAski: AskiReports = new Map();
const listeners = new Set<() => void>();

function publish(next: AskiReports): void {
  serverAski = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// An id can change without a shell change. Include this snapshot in memoized shell selectors.
export function useServerAski(): AskiReports {
  return useSyncExternalStore(subscribe, () => serverAski);
}

/** Records a machine's Aski thread id (and retired past ids) from `/api/stemcells/needs` or `/aski/*`. */
export function noteServerAski(
  environmentId: string,
  threadId: string | null,
  past: ReadonlyArray<string> = serverAski.get(environmentId)?.past ?? [],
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
  publish(new Map(serverAski).set(environmentId, { threadId, past }));
}

export function forgetServerAski(environmentId: string): void {
  const next = new Map(serverAski);
  if (next.delete(environmentId)) publish(next);
}

export function resetServerAski(): void {
  if (serverAski.size === 0) return;
  publish(new Map());
}

interface Picks {
  readonly reports: AskiReports;
  readonly scratchKey: string;
  readonly ids: ReadonlySet<string>;
  readonly byMachine: ReadonlyMap<string, ChatShell>;
}
const picks = new WeakMap<ReadonlyArray<ChatShell>, Picks>();

/** Prefer each server's report. Only older servers need recovery by provider or scratch project. */
function pickChats(
  threads: ReadonlyArray<ChatShell>,
  scratchProjectIds: ReadonlySet<string> | undefined,
  reports: AskiReports,
): Picks {
  const scratchKey =
    scratchProjectIds === undefined || scratchProjectIds.size === 0
      ? ""
      : [...scratchProjectIds].sort().join("\u0000");
  const known = picks.get(threads);
  if (known !== undefined && known.reports === reports && known.scratchKey === scratchKey) {
    return known;
  }
  const own = new Map<string, ChatShell>();
  const pinnedRank = (chat: ChatShell) => (chat.pinnedAt == null ? 1 : 0);
  for (const thread of threads) {
    if (thread.lineage.parentThreadId !== null || thread.deletedAt !== null) continue;
    if (thread.settledOverride === "settled" && thread.pinnedAt == null) continue;
    const reported = reports.get(thread.environmentId);
    // A reported null or a shell still in transit must not turn a pinned Cell into Aski.
    if (reported !== undefined) {
      if (thread.id === reported.threadId) own.set(thread.environmentId, thread);
      continue;
    }

    // Older servers omit askiThreadId. Their legacy instance takes precedence over scratch.
    const held = own.get(thread.environmentId);
    if (thread.providerInstanceId === ASKI_INSTANCE) {
      if (
        held?.providerInstanceId !== ASKI_INSTANCE ||
        pinnedRank(thread) < pinnedRank(held) ||
        (pinnedRank(thread) === pinnedRank(held) && thread.createdAt < held.createdAt)
      ) {
        own.set(thread.environmentId, thread);
      }
    } else if (
      held === undefined &&
      thread.pinnedAt != null &&
      thread.settledOverride !== "settled" &&
      thread.projectId !== undefined &&
      scratchProjectIds?.has(`${thread.environmentId}:${thread.projectId}`)
    ) {
      own.set(thread.environmentId, thread);
    }
  }

  const ids = new Set([...own.values()].map((chat) => chat.id));
  const result = { reports, scratchKey, ids, byMachine: own };
  picks.set(threads, result);
  return result;
}

export function askiChatsOf(
  threads: ReadonlyArray<ChatShell>,
  scratchProjectIds?: ReadonlySet<string>,
  reports: AskiReports = serverAski,
): ReadonlySet<string> {
  return pickChats(threads, scratchProjectIds, reports).ids;
}

/** A copied workspace can have the same thread id on two machines. */
export function askiByMachine(
  threads: ReadonlyArray<ChatShell>,
  scratchProjectIds?: ReadonlySet<string>,
  reports: AskiReports = serverAski,
) {
  return pickChats(threads, scratchProjectIds, reports).byMachine;
}

/** A Cell carries its context only to Aski on its own machine. */
export function ensureTarget(
  environmentId: string | null,
  machines: ReadonlyArray<{
    readonly environmentId: string;
    readonly isEnabled: boolean;
    readonly isRelayManaged: boolean;
    readonly connectionState: string;
  }>,
): string | null {
  const target = machines.find(
    (machine) =>
      (environmentId === null || machine.environmentId === environmentId) &&
      machine.isEnabled &&
      !machine.isRelayManaged &&
      machine.connectionState === "connected",
  );
  return target?.environmentId ?? null;
}

/** Active and retired Aski chat ids (for excluding Aski from Cell lists and creatures). */
export function allAskiChatIds(
  threads: ReadonlyArray<ChatShell>,
  scratchProjectIds?: ReadonlySet<string>,
  reports: AskiReports = serverAski,
): ReadonlySet<string> {
  const active = askiChatsOf(threads, scratchProjectIds, reports);
  let hasServerIds = false;
  for (const info of reports.values()) {
    if (info.past.length > 0 || info.threadId !== null) {
      hasServerIds = true;
      break;
    }
  }
  if (!hasServerIds) return active;
  const all = new Set(active);
  for (const info of reports.values()) {
    if (info.threadId !== null) all.add(info.threadId);
    for (const id of info.past) all.add(id);
  }
  return all;
}
