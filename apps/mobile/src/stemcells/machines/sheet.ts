// Whether the machines' sheet is open. Its face sits in a native header, which can rebuild its
// items under it, so the sheet stands over the workspace (`pages.tsx`) and the face only opens
// it, as the plan ring does its own (`limits/sheet.ts`).

import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const showMachines = () => set(true);
export const hideMachines = () => set(false);

export function useMachinesShown(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
}
