// Add to Chat's Originals switch (`originals.ts`): off unless the person turns it on, and kept in a
// file of ours on this phone.

import { useSyncExternalStore } from "react";

import { readKept, writeKept } from "../upstream/kept";

const FILE = "attach-originals";
const ON = "on";

let on: boolean | null = null;
const listeners = new Set<() => void>();

const read = (): boolean => {
  on ??= readKept(FILE) === ON;
  return on;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setOriginalsOn(next: boolean): void {
  on = next;
  for (const listener of listeners) listener();
  void writeKept(FILE, next ? ON : "off");
}

export function useOriginalsOn(): boolean {
  return useSyncExternalStore(subscribe, read);
}
