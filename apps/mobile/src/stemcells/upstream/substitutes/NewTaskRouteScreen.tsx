// Replaces `features/threads/NewTaskRouteScreen.tsx` (`substitutes.cjs`): the new chat's project
// list stands in what its rows of ours say, each project's Cells (`project/ProjectSignals.tsx`).
// The rows themselves are a seam in the screen.
import type { ComponentProps } from "react";

import { NewTaskRouteScreen as UpstreamScreen } from "../../../features/threads/NewTaskRouteScreen";
import { ProjectSignals } from "../../project/ProjectSignals";

export * from "../../../features/threads/NewTaskRouteScreen";

export function NewTaskRouteScreen(props: ComponentProps<typeof UpstreamScreen>) {
  return (
    <ProjectSignals>
      <UpstreamScreen {...props} />
    </ProjectSignals>
  );
}
