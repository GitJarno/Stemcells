import { useSyncExternalStore } from "react";

import type { EnvironmentId } from "../upstream/disk";
import { callMachine } from "../upstream/machines";
import {
  ATTACHMENTS_OFFLOAD_EVERY_MS,
  ATTACHMENTS_OFFLOAD_PATH,
  attachmentsOffloadEnded,
  isAttachmentsOffloadAnswer,
  type AttachmentOffloadOutcome,
  type AttachmentsOffloadAnswer,
} from "./attachmentsOffload";
import { refreshDrives } from "./diskReading";

// Chat attachment offload status for a machine: polled every 15 s when idle, 1.5 s while copying.

function makeAttachmentsOffloadStore(environmentId: EnvironmentId) {
  let state: AttachmentsOffloadAnswer | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reading = false;
  const listeners = new Set<() => void>();
  const endings = new Set<(ended: AttachmentOffloadOutcome) => void>();
  const schedule = () => {
    clearTimeout(timer);
    if (listeners.size === 0) return;
    timer = setTimeout(
      () => void read(),
      state?.job ? ATTACHMENTS_OFFLOAD_EVERY_MS.active : ATTACHMENTS_OFFLOAD_EVERY_MS.idle,
    );
  };
  const take = (next: AttachmentsOffloadAnswer) => {
    const ended = attachmentsOffloadEnded(state, next);
    state = next;
    for (const listener of listeners) listener();
    if (ended !== null) {
      if (ended.ok) void refreshDrives(environmentId);
      for (const tell of endings) tell(ended);
    }
  };
  const read = async () => {
    if (reading || document.visibilityState !== "visible") return schedule();
    reading = true;
    const answer = await callMachine(environmentId, ATTACHMENTS_OFFLOAD_PATH);
    reading = false;
    if (answer.ok && answer.status === 200 && isAttachmentsOffloadAnswer(answer.body)) {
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
    onEnded: (tell: (ended: AttachmentOffloadOutcome) => void) => {
      endings.add(tell);
      return () => {
        endings.delete(tell);
      };
    },
  };
}

const stores = new Map<EnvironmentId, ReturnType<typeof makeAttachmentsOffloadStore>>();
const storeOf = (environmentId: EnvironmentId) => {
  const known = stores.get(environmentId);
  if (known !== undefined) return known;
  const store = makeAttachmentsOffloadStore(environmentId);
  stores.set(environmentId, store);
  return store;
};

const noSubscription = () => () => undefined;
const nothing = () => null;

export function useAttachmentsOffload(
  environmentId: EnvironmentId | null,
): AttachmentsOffloadAnswer | null {
  const store = environmentId === null ? null : storeOf(environmentId);
  return useSyncExternalStore(store?.subscribe ?? noSubscription, store?.state ?? nothing);
}

export const onAttachmentsOffloadEnded = (
  environmentId: EnvironmentId,
  tell: (ended: AttachmentOffloadOutcome) => void,
) => storeOf(environmentId).onEnded(tell);

export async function startAttachmentTransfer(
  environmentId: EnvironmentId,
  action: "offload" | "back",
  driveId?: string,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly reason: string | null }> {
  const answer = await callMachine(
    environmentId,
    `${ATTACHMENTS_OFFLOAD_PATH}/${action}`,
    action === "offload" ? { driveId } : {},
  );
  if (!answer.ok) return { ok: false, reason: null };
  if (answer.status === 202 && isAttachmentsOffloadAnswer(answer.body)) {
    storeOf(environmentId).take(answer.body);
    void storeOf(environmentId).read();
    return { ok: true };
  }
  const reason = (answer.body as { reason?: unknown } | null)?.reason;
  return { ok: false, reason: typeof reason === "string" ? reason : null };
}
