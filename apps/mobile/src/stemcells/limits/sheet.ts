// Whether the plans' sheet is open, and the chat whose ring opened it. A ring sits in a native
// header, which can rebuild its items under it, so the sheet stands over the workspace
// (`pages.tsx`) and the rings only open it.

import { useSyncExternalStore } from "react";

let open = false;
let cell: string | null = null;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Opens the sheet: from a chat's ring on that Cell first, from the home's on the plans alone. */
export function showPlans(threadId: string | null) {
  open = true;
  cell = threadId;
  changed();
}

/** The Cell stays as it closes, so the sheet slides away as it stood. */
export function hidePlans() {
  if (!open) return;
  open = false;
  changed();
}

export function usePlansShown(): boolean {
  return useSyncExternalStore(subscribe, () => open);
}

export function usePlansCell(): string | null {
  return useSyncExternalStore(subscribe, () => cell);
}
