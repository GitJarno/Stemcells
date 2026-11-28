// Replaces `features/layout/useSidebarToggle.ts` (`substitutes.cjs`): on the open Duo a chat's
// bar offers no button to maximize it (`chat/header.ts`). Every other bar's is upstream's.
import { use } from "react";

import { useAdaptiveWorkspaceLayout } from "../../../features/layout/adaptive-workspace-context";
import * as Upstream from "../../../features/layout/useSidebarToggle";
import { useDeviceType } from "../../../native/native-layout-metrics";
import { ChatHeaderContext, withoutMaximize } from "../../chat/header";

export function useSidebarToggle(): ReturnType<typeof Upstream.useSidebarToggle> {
  const toggle = Upstream.useSidebarToggle();
  const chat = use(ChatHeaderContext) !== null;
  const deviceType = useDeviceType();
  const { layout } = useAdaptiveWorkspaceLayout();
  return withoutMaximize(toggle, { chat, deviceType, homeFloats: layout.variant === "medium" });
}
