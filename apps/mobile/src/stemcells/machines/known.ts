// The machines the phone knows, by name: what the Machines face leads among, what its list
// shows, and what a pick narrows the home to (`home/picks.ts`).

import { useMachineKinds, useSavedRemoteConnections } from "../upstream/home";

export function useKnownMachines() {
  const { savedConnectionsById } = useSavedRemoteConnections();
  const kinds = useMachineKinds();
  return Object.values(savedConnectionsById)
    .map((connection) => ({
      id: connection.environmentId,
      label: connection.environmentLabel,
      kind: kinds.get(connection.environmentId),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
