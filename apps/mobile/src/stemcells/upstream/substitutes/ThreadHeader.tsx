// Replaces `features/threads/ThreadHeader.tsx` (`substitutes.cjs`): a Cell's chat is headed by the
// Cell's name, Aski's by Aski's, as the original app heads its chats by codename. A draft has no
// title: the page under it is the new Cell. On iOS the bar draws the Cell beside its name (`AppBar.tsx`).
import * as Upstream from "../../../features/threads/ThreadHeader";
import { useIsAskiChat } from "../../aski/useAskiChat";
import { cellNameOf } from "../../cell/kit";
import { ChatHeaderContext } from "../../chat/header";
import { useChatShell } from "../cells";

export * from "../../../features/threads/ThreadHeader";

export function ThreadHeader(props: Parameters<typeof Upstream.ThreadHeader>[0]) {
  const threadId = String(props.gitControls.threadId);
  // A new chat is known from its first frame: drawn from its first message until the server has it.
  const known = useChatShell(threadId) !== undefined;
  const aski = useIsAskiChat(threadId);
  const draft = props.draft === true;
  const title = draft ? "" : !known ? props.title : aski ? "Aski" : cellNameOf(threadId);
  return (
    <ChatHeaderContext value={{ threadId, titled: known && !draft, draft }}>
      <Upstream.ThreadHeader {...props} title={title} />
    </ChatHeaderContext>
  );
}
