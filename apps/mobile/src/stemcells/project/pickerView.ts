// The project picker's view mode (grid by default, switchable to list), persisted in a small file
// of ours on the phone so the person's preference holds across launches (`upstream/kept.ts`).

import { useSyncExternalStore } from "react";

import { readKept, writeKept } from "../upstream/kept";
import { parsePickerViewMode, type ProjectPickerViewMode } from "./pickerLayout";

const FILE = "project-picker-view.json";

let mode: ProjectPickerViewMode | null = null;
const listeners = new Set<() => void>();

const read = (): ProjectPickerViewMode => {
  mode ??= parsePickerViewMode(readKept(FILE));
  return mode;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setProjectPickerViewMode(next: ProjectPickerViewMode): void {
  if (read() === next) return;
  mode = next;
  for (const listener of listeners) listener();
  void writeKept(FILE, JSON.stringify(next));
}

export function useProjectPickerViewMode(): ProjectPickerViewMode {
  return useSyncExternalStore(subscribe, read);
}
