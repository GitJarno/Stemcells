/**
 * What the line over a Cell's composer relies on in upstream, as it does the chat header's
 * jobs (`chatHeader.ts`) and steps down by pane width (`composer-line.css`). A failure after a
 * sync names the contract that moved: the menu, rename, new chat, parent or where it runs
 * drifted from upstream's header, or a rung no longer reaches the composer control it hides.
 */
import { describe, expect, it } from "vite-plus/test";

import branchToolbar from "../../components/BranchToolbar.tsx?raw";
import branchToolbarLogic from "../../components/BranchToolbar.logic.ts?raw";
import chatComposer from "../../components/chat/ChatComposer.tsx?raw";
import attachmentStrip from "../../components/chat/ComposerAttachmentStrip.tsx?raw";
import chatHeader from "../../components/chat/ChatHeader.tsx?raw";
import composerControlsBar from "../../components/chat/ComposerControlsBar.tsx?raw";
import providerModelPicker from "../../components/chat/ProviderModelPicker.tsx?raw";
import chatView from "../../components/ChatView.tsx?raw";

describe("the line's contracts with upstream's chat header", () => {
  it("the header's title opens the thread menu, opens it at once, and renames through one commit rule", () => {
    expect(chatHeader).toContain("export function resolveRenameCommit(");
    expect(chatHeader).toMatch(
      /useThreadActionMenu\(\{\s*threadRef: isServerThread \? activeThreadRef : null,\s*projectCwd: activeProjectCwd,\s*onStartRename: startRename,\s*onFind: onFindInThread,\s*canShareWithGuest,\s*shortcutLabel: \(command\) => shortcutLabelForCommand\(keybindings, command\),?\s*\}\)/,
    );
    // `useCellThreadMenu` offers "Find in thread" and "Share with guest" by the same rules.
    expect(chatView).toContain(
      "const threadFindEnabled = isServerThread && serverConfig?.threadFind === true;",
    );
    expect(chatView).toContain(
      "{...(threadFindEnabled ? { onFindInThread: openThreadFindStable } : {})}",
    );
    expect(chatHeader).toContain(
      "const canShareWithGuest = useAtomValue(canShareWithGuestAtom(activeThreadEnvironmentId));",
    );
    // A click opens the menu at once, past a double-click's trailing click; `useCellThreadMenu` too.
    expect(chatHeader).toMatch(
      /const openMenuFromTitle = \(event: ReactMouseEvent<HTMLButtonElement>\) => \{\s*if \(isTrailingDoubleClick\(event\.detail\)\) return;\s*const rect = event\.currentTarget\.getBoundingClientRect\(\);\s*openMenu\(\{ x: rect\.left, y: rect\.bottom \+ 4 \}, contextMenuSourceOf\(event\)\);\s*\};/,
    );
    expect(chatHeader).not.toContain("setTimeout");
    expect(chatHeader).toContain("threadEnvironment.updateMetadata");
  });

  it("the header's project starts a new chat in it, with the new-thread handler", () => {
    expect(chatHeader).toMatch(
      /aria-label=\{gt`New thread in \$\{\{ project: activeProjectName \}\}`\}\s*onClick=\{onNewThreadInProject\}/,
    );
    expect(chatView).toContain("const handleNewThread = useNewThreadHandler();");
    expect(chatView).toMatch(
      /const handleNewThreadInActiveProject = \(\) => \{\s*startNewThreadForProject\(activeProjectRef, handleNewThread\);/,
    );
  });

  it("the header links a subagent's chat to its parent", () => {
    expect(chatView).toMatch(
      /activeThread\?\.lineage\.relationshipToParent === "subagent"\s*\?\s*activeThread\.lineage\.parentThreadId/,
    );
    expect(chatView).toContain("parentThreadLink={parentThreadLink}");
  });
});

describe("where the line says a Cell runs, as upstream's context strip says it", () => {
  it("the strip names the machine by one rule, from the project's machines", () => {
    expect(chatView).toMatch(
      /useLogicalProjectEnvironments\(\s*activeProject,\s*activeProjectIsScratch && draftId !== null,?\s*\)/,
    );
    expect(chatView).toMatch(
      /shouldShowEnvironmentIndicator\(\{\s*activeEnvironment: activeEnvironmentOption,\s*canPickEnvironment: hasMultipleEnvironments,\s*\}\)/,
    );
    expect(chatView).toContain(
      "const hasMultipleEnvironments = logicalProjectEnvironments.length > 1;",
    );
  });

  it("a sent chat in a worktree wears the new-worktree folder, and the strip shows under a sent chat only when kept", () => {
    expect(chatView).toMatch(
      /resolveEffectiveEnvMode\(\{\s*activeWorktreePath,\s*hasServerThread: isServerThread,/,
    );
    expect(branchToolbarLogic).toContain(
      'return activeWorktreePath || preparingWorktree ? "worktree" : "local";',
    );
    expect(branchToolbar).toMatch(/effectiveEnvMode === "worktree"\s*\?\s*FolderGit2Icon/);
    expect(branchToolbarLogic).toMatch(
      /\(input\.isDraftHeroState \|\|\s*\(input\.persistInActiveThreads && \(input\.isGitRepo \|\| input\.showEnvironmentIndicator\)\)\)/,
    );
    expect(chatView).toContain("persistInActiveThreads: settings.persistComposerContextStrip,");
  });
});

describe("the composer controls the ladder steps down", () => {
  it("the model picker's trigger and label, and the attach button, carry the marks the ladder hides them by", () => {
    expect(providerModelPicker).toContain('data-chat-provider-model-picker="true"');
    expect(providerModelPicker).toContain('"data-chat-provider-model-picker-label": "true",');
    expect(providerModelPicker).toContain("<span {...triggerTextProps}>{triggerText}</span>");
    expect(chatComposer).toContain('data-chat-composer-footer="true"');
    // Each attach button (files, or files and a folder) is the one whose child is the paperclip, a
    // lucide icon (`.lucide-paperclip`): `SharedTooltipTrigger` hands its children to the button.
    expect(attachmentStrip).toMatch(/const icon = <PaperclipIcon [^>]*\/>;/);
    expect(
      attachmentStrip.match(
        /aria-label=\{gt`Attach files(?: or a folder)?`\}\s*\/>\s*(?:\}\s*\/>\s*)?\}\s*label=\{[^}]*\}\s*>\s*\{icon\}\s*<\/SharedTooltipTrigger>/g,
      ),
    ).toHaveLength(2);
    // The picker keeps a minimum width the narrowest rung lets go.
    expect(composerControlsBar).toContain(
      'composerControlsCollapsed ? "min-w-13 shrink text-xs!" : "min-w-13",',
    );
  });
});
