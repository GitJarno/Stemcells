// Whether the plans' sheet is open, and the chat whose ring opened it. A ring sits in a native
// header, which can rebuild its items under it, so the sheet stands over the workspace
// (`pages.tsx`) and the rings only open it.

import { useSyncExternalStore } from "react";

let open = false;
let cell: string | null = null;
let focus: string | null = null;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Opens the sheet: from a chat's disc on that Cell first, or from a tapped plan disc in the home
 * capsule focused on that plan's account key.
 */
export function showPlans(threadId: string | null, planKey: string | null = null) {
  open = true;
  cell = threadId;
  focus = planKey;
  changed();
}

/** The Cell and focus stay as it closes, so the sheet slides away as it stood. */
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

export function usePlansFocus(): string | null {
  return useSyncExternalStore(subscribe, () => focus);
}
