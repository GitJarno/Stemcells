// What the home's search takes from upstream: T3's own way into its search, the glass its button
// stands on, and a chat's draft, where the words go when they're handed to Aski.

import { type EnvironmentId, ThreadId } from "@t3tools/contracts";

import { dispatchHardwareKeyboardCommand } from "../../features/keyboard/hardwareKeyboardCommands";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { getComposerDraftSnapshot, setComposerDraftText } from "../../state/use-composer-drafts";

export { GlassSurface } from "../../components/ui/GlassSurface";
export { SymbolView } from "../../components/ui/AppSymbol";

/** Opens the list in front's search as ⌘F does: the toolbar's own `focusSearch` (`WorkspaceToolbar.tsx`). */
export const openSearch = (): boolean => dispatchHardwareKeyboardCommand("focusSearch");

/** Puts `words` in a chat's composer, after what it already holds unsent; once, however often asked. */
export function draftWords(
  chat: { readonly environmentId: string; readonly id: string },
  words: string,
): void {
  const key = scopedThreadKey(chat.environmentId as EnvironmentId, ThreadId.make(chat.id));
  const held = getComposerDraftSnapshot(key).text.trim();
  if (held.split("\n").includes(words)) return;
  setComposerDraftText(key, held === "" ? words : `${held}\n${words}`);
}
