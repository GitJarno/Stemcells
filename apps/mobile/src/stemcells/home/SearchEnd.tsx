// The row a search ends on: it hands the words to Aski, in its composer for the person to send,
// and turns to its chat as Aski's button does. T3's list draws it as its footer
// (`SettledPages.tsx`, at T3's seam).

import { Pressable } from "react-native";
import { useResolveClassNames } from "uniwind";

import { askAskiAbout } from "../../../../../stemcells/words/aski.ts";
import { AskiFigure } from "../aski/AskiFigure";
import { carry } from "../aski/carried";
import { rememberBack } from "../aski/turn";
import { useAskiChat } from "../aski/useAskiChat";
import { AppText } from "../upstream/cells";
import { draftWords } from "../upstream/footSearch";
import { useHomeSidebar, useHomeThreadSelection, useWorkspaceTabs } from "../upstream/home";

/** The words in the home's search, where it is the workspace's own; none elsewhere. */
export function useSearchWords(): string {
  return useWorkspaceTabs()?.state.tabs.threads.query.trim() ?? "";
}

export function SearchEnd(props: { readonly words: string }) {
  const aski = useAskiChat(null);
  const openChat = useHomeThreadSelection();
  const sidebar = useHomeSidebar();
  const ink = useResolveClassNames("text-foreground").color;
  const ground = useResolveClassNames(sidebar ? "bg-drawer" : "bg-screen").backgroundColor;
  if (aski === null) return null;
  const label = askAskiAbout(props.words);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        draftWords(aski, props.words);
        carry({ environmentId: aski.environmentId, threadId: aski.id }, null);
        rememberBack({ kind: "home" });
        openChat(aski);
      }}
      className="flex-row items-center justify-center gap-2 px-6 py-4 active:opacity-70"
    >
      <AskiFigure height={18} ink={ink} ground={ground} />
      <AppText numberOfLines={1} className="shrink text-sm text-foreground">
        {label}
      </AppText>
    </Pressable>
  );
}
