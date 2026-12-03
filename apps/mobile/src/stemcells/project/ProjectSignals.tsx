// What the new chat's project list's rows of ours say (`ProjectRowEnd.tsx`), read from every
// chat the phone knows once for the whole list. The list's screen stands in it
// (`upstream/substitutes/NewTaskRouteScreen.tsx`).

import type { ReactNode } from "react";

import { useProjectShells, useRowChevronSize } from "../upstream/projectShells";
import { type ProjectRefs, projectSignalOf } from "../upstream/projectUse";
import { ProjectRowsContext } from "./ProjectRowEnd";

export function ProjectSignals(props: { readonly children: ReactNode }) {
  const { shells, nowMs } = useProjectShells();
  const chevronSize = useRowChevronSize();
  const rows = {
    signalOf: (refs: ProjectRefs) => projectSignalOf(shells, refs, nowMs),
    chevronSize,
  };
  return <ProjectRowsContext value={rows}>{props.children}</ProjectRowsContext>;
}
