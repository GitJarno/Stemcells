// Lightweight context slot read by `features/threads/NewTaskRouteScreen.tsx` at its seam.
// Imports only `react` so upstream tests loading the screen directly pull in no extra modules;
// when our substitute (`substitutes/NewTaskRouteScreen.tsx`) isn't mounted, the header stays
// upstream's and `useProjectPickerGrid` returns null so upstream's list renders unchanged.

import { createContext, type ReactNode, use } from "react";

export interface ProjectPickerGridInput<TScope> {
  readonly scopes: ReadonlyArray<TScope>;
  readonly disabled: boolean;
  readonly onSelectScope: (scope: TScope) => void;
}

export interface ProjectPickerSlotValue {
  readonly trailing: ReactNode;
  readonly renderGrid: <TScope>(input: ProjectPickerGridInput<TScope>) => ReactNode | null;
}

export const ProjectPickerContext = createContext<ProjectPickerSlotValue | null>(null);

export function useProjectPickerTrailing(): ReactNode {
  return use(ProjectPickerContext)?.trailing;
}

export function useProjectPickerGrid<TScope>(
  input: ProjectPickerGridInput<TScope>,
): ReactNode | null {
  const picker = use(ProjectPickerContext);
  if (picker === null) return null;
  return picker.renderGrid(input);
}
