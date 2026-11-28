// What the Machines face takes from upstream: every machine's host resources, read once per
// machine however many ask (`disk.ts`), and a deadline's clock.

import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, HostResourcesSnapshot } from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";
import { useContext, useEffect } from "react";

import { serverEnvironment } from "~/state/server";
import { readEvery } from "./disk";

export { useDeadlinePassed } from "~/hooks/useDeadline";

const SEPARATOR = "\n";

const idsOf = (key: string) => (key === "" ? [] : (key.split(SEPARATOR) as EnvironmentId[]));

const snapshotsOf = Atom.family((key: string) =>
  Atom.make((get) =>
    idsOf(key).map((environmentId) => {
      const result = get(serverEnvironment.hostResources({ environmentId, input: {} }));
      const snapshot: HostResourcesSnapshot | null | undefined =
        result._tag === "Initial" ? undefined : Option.getOrNull(AsyncResult.value(result));
      return { environmentId, snapshot };
    }),
  ),
);

/**
 * These machines' host resources: each snapshot undefined until its first answer, null when it
 * gave none. Read on mount and every 30 s while the window is visible.
 */
export function useMachineSnapshots(environmentIds: ReadonlyArray<EnvironmentId>) {
  const registry = useContext(RegistryContext);
  const key = environmentIds.join(SEPARATOR);
  const snapshots = useAtomValue(snapshotsOf(key));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep these machines' resources read on an interval while anything shows them.
  useEffect(() => {
    const stops = idsOf(key).map((environmentId) => readEvery(registry, environmentId));
    return () => {
      for (const stop of stops) stop();
    };
  }, [registry, key]);
  return snapshots;
}
