// When each machine's Claude plans renew, as the phone holds them
// (`GET /api/stemcells/plans/renewals`): read when a machine's line is, at most once a gap. A
// machine out of reach keeps what it said last; one without the endpoint has none.

import { useSyncExternalStore } from "react";

import { askMachine, type MachineConnection } from "../upstream/machines";
import { RENEWALS_GAP_MS, type RenewalsAnswer, renewalsByInstance } from "./kit";

const PATH = "/api/stemcells/plans/renewals";

let held: ReadonlyMap<string, number> = new Map();
const byMachine = new Map<string, ReadonlyMap<string, number>>();
const askedAt = new Map<string, number>();
const listeners = new Set<() => void>();

function publish(): void {
  held = new Map([...byMachine.values()].flatMap((renewals) => [...renewals]));
  for (const listener of listeners) listener();
}

/** Asks `environmentId` for its renewals once the gap since the last ask has passed. */
export async function readRenewalsOf(
  environmentId: string,
  connection: MachineConnection,
  now: number = Date.now(),
  ask: typeof askMachine = askMachine,
): Promise<void> {
  if (connection.reach !== "direct") return;
  if (now - (askedAt.get(environmentId) ?? -RENEWALS_GAP_MS) < RENEWALS_GAP_MS) return;
  askedAt.set(environmentId, now);
  try {
    const answer = await ask(environmentId, PATH);
    if (answer?.status === 404) byMachine.delete(environmentId);
    else if (answer?.ok) {
      const next = (await answer.json()) as RenewalsAnswer;
      byMachine.set(environmentId, renewalsByInstance(environmentId, next));
    } else return;
    publish();
  } catch {
    // Out of reach just now: what it said last stands.
  }
}

/** Forgets a machine the phone no longer knows. */
export function forgetRenewalsOf(environmentId: string): void {
  askedAt.delete(environmentId);
  if (byMachine.delete(environmentId)) publish();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Every machine's Claude instances' next renewal, by `environmentId:instanceId`. */
export const renewalsHeld = (): ReadonlyMap<string, number> => held;

export function useRenewals(): ReadonlyMap<string, number> {
  return useSyncExternalStore(subscribe, renewalsHeld);
}
