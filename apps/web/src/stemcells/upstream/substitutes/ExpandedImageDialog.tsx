// Replaces `components/chat/ExpandedImageDialog.tsx` (`plugin.ts`): a chat's preview host is our
// media viewer, which steps through every picture and video in the chat
// (`media/ChatMediaViewerHost.tsx`). The rest is upstream's, so a click still opens through
// `openExpandedImagePreview`.
import type * as Upstream from "../../../components/chat/ExpandedImageDialog";
import { ChatMediaViewerHost } from "../../media/ChatMediaViewerHost";

export * from "../../../components/chat/ExpandedImageDialog";

export const ExpandedImageDialogHost: typeof Upstream.ExpandedImageDialogHost = ChatMediaViewerHost;
