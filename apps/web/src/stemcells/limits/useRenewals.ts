// This machine's Claude plans' renewals as this window holds them
// (`GET /api/stemcells/plans/renewals`), asked at most once a gap. Another machine's plans have
// none here: each machine reads its own accounts' profiles.

import { useEffect, useSyncExternalStore } from "react";

import { getFromPrimary, usePrimaryEnvironmentId } from "../upstream/disk";
import type { InstanceKey } from "../upstream/limitAccounts";
import { RENEWALS_GAP_MS, type RenewalsAnswer, renewalsByInstance } from "./renewal";

const PATH = "/api/stemcells/plans/renewals";
const NONE: ReadonlyMap<InstanceKey, number> = new Map();

let held: RenewalsAnswer | null = null;
let askedAt = Number.NEGATIVE_INFINITY;
const listeners = new Set<() => void>();

/** Asks again once the gap has passed; an answer that fails leaves the last one standing. */
function askRenewals(now: number): void {
  if (now - askedAt < RENEWALS_GAP_MS) return;
  askedAt = now;
  void getFromPrimary(PATH)
    .then(async (response) =>
      response.status === 404
        ? { renewals: [] }
        : response.ok
          ? ((await response.json()) as RenewalsAnswer)
          : null,
    )
    .catch(() => null)
    .then((next) => {
      if (next === null) return;
      held = next;
      for (const listener of listeners) listener();
    });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** When each of this machine's Claude instances renews, by `environmentId:instanceId`. */
export function useRenewals(now: number): ReadonlyMap<InstanceKey, number> {
  const primaryId = usePrimaryEnvironmentId();
  const answer = useSyncExternalStore(subscribe, () => held);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ask the machine's server for its renewals as the clock moves, at most once a gap.
  useEffect(() => askRenewals(now), [now]);
  return answer === null || primaryId === null ? NONE : renewalsByInstance(primaryId, answer);
}
