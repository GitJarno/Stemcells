// Replaces `components/Sidebar.tsx` (`plugin.ts`): upstream's sidebar slot holds the left
// column, which shows upstream's thread list when the person chose it (`rail/LeftColumn.tsx`).
import type { ComponentProps } from "react";

import UpstreamSidebar from "../../../components/Sidebar";
// The frame and the slate every page stands on, loaded with the sidebar slot
// rather than `LeftColumn.tsx` so `SidebarChrome`'s `NarrowColumnButton` import
// does not inject the fixed drag band into tests that mock `./Sidebar`.
import "../../pages/frame.css";
import { LeftColumn } from "../../rail/LeftColumn";

export * from "../../../components/Sidebar";

export default function Sidebar(props: ComponentProps<typeof UpstreamSidebar>) {
  return <LeftColumn wide={<UpstreamSidebar {...props} />} />;
}
