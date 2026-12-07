// What the new chat's project picker of ours renders and reads (`ProjectGrid.tsx`,
// `ProjectViewToggle.tsx`, `ProjectRowEnd.tsx`), read from every chat the phone knows once for
// the whole screen. Mounted around upstream's screen by `upstream/substitutes/NewTaskRouteScreen.tsx`.

import { type ReactNode, useState } from "react";

import { type HomeProjectScope, useNewTaskFlow } from "../upstream/projectPicker";
import { useProjectShells, useRowChevronSize } from "../upstream/projectShells";
import { projectPulseOf, type ProjectRefs, projectSignalOf } from "../upstream/projectUse";
import type { ProjectPickerViewMode } from "./pickerLayout";
import { setProjectPickerViewMode, useProjectPickerViewMode } from "./pickerView";
import { ProjectGrid } from "./ProjectGrid";
import { ProjectPickerContext, type ProjectPickerGridInput } from "./ProjectPickerSlot";
import { ProjectRowsContext } from "./ProjectRowEnd";
import { projectViewToggleElement } from "./ProjectViewToggle";

export function ProjectSignals(props: { readonly children: ReactNode }) {
  const { shells, nowMs } = useProjectShells();
  const chevronSize = useRowChevronSize();
  const viewMode = useProjectPickerViewMode();
  const { selectedProject } = useNewTaskFlow();
  const [hasToggled, setHasToggled] = useState(false);

  const selectedProjectId = selectedProject ? String(selectedProject.id) : null;
  const selectedEnvironmentId = selectedProject ? String(selectedProject.environmentId) : null;

  const handleModeChange = (next: ProjectPickerViewMode) => {
    setHasToggled(true);
    setProjectPickerViewMode(next);
  };

  const rows = {
    signalOf: (refs: ProjectRefs) => projectSignalOf(shells, refs, nowMs),
    chevronSize,
  };

  const picker = {
    trailing: projectViewToggleElement({ mode: viewMode, onChange: handleModeChange }),
    renderGrid: <TScope,>(input: ProjectPickerGridInput<TScope>) => {
      if (viewMode !== "grid") return null;
      return (
        <ProjectGrid
          scopes={input.scopes as ReadonlyArray<HomeProjectScope>}
          disabled={input.disabled}
          selectedProjectId={selectedProjectId}
          selectedEnvironmentId={selectedEnvironmentId}
          pulseOf={(refs) => projectPulseOf(shells, refs, nowMs)}
          onSelectScope={(scope) => input.onSelectScope(scope as unknown as TScope)}
          animateEnter={hasToggled}
        />
      );
    },
  };

  return (
    <ProjectRowsContext value={rows}>
      <ProjectPickerContext value={picker}>{props.children}</ProjectPickerContext>
    </ProjectRowsContext>
  );
}
