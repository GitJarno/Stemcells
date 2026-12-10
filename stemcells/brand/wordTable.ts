/**
 * The word table: upstream's words a build swaps for ours (Subcell, Flying, Wake, a casual chat),
 * each entry held to its file; a thread only where ours differs or the words aren't a message, as
 * every message says Cell by rule (`cellWords.ts`). Only builds and tests read this file.
 */
import { ALL_CHATS, WAKE } from "../words/awake.ts";
import { CASUAL_CHAT } from "../words/casualChat.ts";
import { CELL, FLYING } from "../words/cells.ts";
import { COPY_CELL } from "../words/copyCell.ts";
import { SUBCELL } from "../words/subcells.ts";
import { APP_NAME } from "./name.ts";

export interface Swap {
  /** Upstream's file, relative to the repository. */
  readonly file: string;
  /** Upstream's exact text, on one line: enough of it that only this place says it. */
  readonly words: string;
  /** The part of `words` that changes, said once in them. */
  readonly theirs: string;
  /** What stands in its place: words a person reads, never code. */
  readonly ours: string;
  /** How many times the file says `words`. */
  readonly times: number;
}

type InFile = Omit<Swap, "file">;

/** Where upstream says `words`, `ours` stands for the `theirs` in them. */
const within = (words: string, theirs: string, ours: string, times = 1): InFile => ({
  words,
  theirs,
  ours,
  times,
});

/** Where upstream says `words`, `ours` stands for all of them. */
const whole = (words: string, ours: string, times = 1): InFile => within(words, words, ours, times);

const inFile = (file: string, ...swaps: ReadonlyArray<InFile>): Swap[] =>
  swaps.map((swap) => ({ file, ...swap }));

const PHONE = "apps/mobile/src/features";
const CHAT = "apps/web/src/components/chat";

const OPENS_AGENT = "agent's thread";
/** A new chat's headline asks what to do, not what to build: a Cell does more than build. */
const NEW_CHAT_VERB = "do";
/** On the Mac our column stands in for upstream's sidebar, which shows only once its foot opens it. */
const IN_ALL_CHATS = `Applies to ${ALL_CHATS}.`;
/** Upstream's Un-settle and Unsnooze: both are Wake, whether the Cell settled or snoozed. */
const UN_SETTLE = "Un-settle";
/** Upstream's verb in its sentences, where ours is the verb's own: "Failed to wake thread". */
const WAKE_VERB = WAKE.toLowerCase();

export const WORD_TABLE: ReadonlyArray<Swap> = [
  // The phone.
  ...inFile(
    `${PHONE}/connection/ConnectionsNewRouteScreen.tsx`,
    // The command goes in as a variable: "Scan the code from Settings › Your devices in …".
    within('${{ command: "t3 pair" }}', "t3 pair", "Settings › Your devices"),
    within(
      "}} or desktop Connections settings`",
      "or desktop Connections settings",
      `in ${APP_NAME} on your computer`,
    ),
  ),
  ...inFile(
    `${PHONE}/home/ThreadUndoNotice.tsx`,
    within("gt`Unpinned thread`", "thread", `1 ${CELL.one}`),
  ),
  ...inFile(
    `${PHONE}/threads/LinkedThreadSheet.tsx`,
    within("via ${{ via }} · Working`", "Working", FLYING),
  ),
  ...inFile(
    `${PHONE}/threads/NewTaskDraftScreen.tsx`,
    whole("What should we work on?", CASUAL_CHAT.headline),
    // A Cell does more than build.
    within("gt`What should we build in ${{", "build", NEW_CHAT_VERB),
  ),
  ...inFile(
    `${PHONE}/threads/NewTaskRouteScreen.tsx`,
    within("title={gt`No project`}", "No project", CASUAL_CHAT.title),
    within("accessibilityLabel={gt`No project`}", "No project", CASUAL_CHAT.title),
    within("<T>No project</T>", "No project", CASUAL_CHAT.title),
    // The iOS row's subtitle and Android's line under its title.
    whole("Start a task without a project", CASUAL_CHAT.detail, 2),
    within("label={gt`Start without a project`}", "Start without a project", CASUAL_CHAT.start, 2),
  ),
  ...inFile(
    `${PHONE}/threads/ProviderSubagentBar.tsx`,
    within("${{ modelDescription }} subagent, ${{", "subagent", SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/keyboard/CommandPalette.tsx`,
    within('["agents", gt`Agents`,', "Agents", SUBCELL.many),
  ),
  ...inFile(
    `${PHONE}/threads/SubagentStopButton.tsx`,
    within("props.childShell?.title?.trim() || gt`Subagent`", "Subagent", SUBCELL.one),
    within("gt`Could not stop agent`", "agent", SUBCELL.one),
    within("gt`Stopping agent ${{", "agent", SUBCELL.one),
    within("gt`Stop agent ${{", "agent", SUBCELL.one),
    within("gt`Stop agent?`", "agent", SUBCELL.one),
    within("gt`Every running agent in ${{", "agent", SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadAgentsSheet.tsx`,
    within("No agents yet", "agents", SUBCELL.many),
    within("<AppBar title={gt`Agents`}", "Agents", SUBCELL.many),
    within("<SheetHeader title={gt`Agents`}", "Agents", SUBCELL.many),
    within("gt`Provider-managed agent. Its work appears in the transcript.`", "agent", SUBCELL.one),
    within("? gt`Opens this agent's thread`", OPENS_AGENT, SUBCELL.one),
    within("gt`Opens a read-only view of this agent's thread on ${{", OPENS_AGENT, SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadHeader.tsx`,
    within("accessibilityLabel: gt`Agents`", "Agents", SUBCELL.many),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadBackgroundWorkSheet.tsx`,
    within('subagent: msg("Subagent"),', "Subagent", SUBCELL.one),
    within("gt`Open subagent ${{", "subagent", SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadFeed.tsx`,
    // The live timer at the end of a turn's fold.
    within("gt`Working for ${{", "Working", FLYING),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadRouteScreen.tsx`,
    within("gt`Subagent of ${{", "Subagent", SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadWorkflowGroup.tsx`,
    within("No agents yet", "agents", SUBCELL.many),
    within("gt`Opens this agent's thread`", OPENS_AGENT, SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/floating-working-control.tsx`,
    within("gt`Open agents, ${{", "Open agents", `Open ${SUBCELL.many}`),
    within("accessibilityHint={gt`Opens this turn's subagents`}", "subagents", SUBCELL.many),
  ),
  ...inFile(
    "packages/client-runtime/src/state/threadOrder.ts",
    // What a drag off the Settled shelf says it does, on the phone and the Mac.
    within('resolve(msg({ context: "verb, thread action" })`Unsettle`)', "Unsettle", WAKE),
    within('resolve(msg({ context: "verb, thread action" })`Unsnooze`)', "Unsnooze", WAKE),
  ),
  ...inFile(
    `${PHONE}/threads/ThreadDetailScreen.tsx`,
    // A settled chat's status line: Wake, and its wait.
    within('? gt({ context: "verb, thread action" })`Un-settle`', UN_SETTLE, WAKE),
    within("? gt`Un-settling...`", "Un-settling", "Waking"),
  ),
  ...inFile(
    `${PHONE}/threads/thread-list-v2-items.tsx`,
    // The card's menu and swipe: Un-settle is Wake; Settle and Snooze stay upstream's.
    within('title: msg({ context: "verb, thread action" })`Un-settle`', UN_SETTLE, WAKE),
    within('label: gt({ context: "verb, thread action" })`Un-settle`', UN_SETTLE, WAKE),
    within("gt`Un-settle ${{", UN_SETTLE, WAKE),
    within("Swipe left to un-settle.`", "un-settle", WAKE_VERB),
    within("Swipe left for un-settle and snooze actions.`", "un-settle", WAKE_VERB),
    within("title: gt`Copy thread`,", "Copy thread", COPY_CELL.action),
    within("title: gt`Copy thread ID`", "thread ID", COPY_CELL.menuId),
  ),
  ...inFile(
    `${PHONE}/threads/thread-subagent-group.tsx`,
    within("one: part`${{ count: agents.length }} subagent`", "subagent", SUBCELL.one),
    within("other: part`${{ count: agents.length }} subagents`", "subagents", SUBCELL.many),
    within("? gt`Opens this agent's thread`", OPENS_AGENT, SUBCELL.one),
    within("gt`Opens a read-only view of this agent's thread on ${{", OPENS_AGENT, SUBCELL.one),
    within("? gt`Provider-managed agent`", "agent", SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/thread-work-log.tsx`,
    within("? gt`Opens this agent's thread. Long press to copy.`", OPENS_AGENT, SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/thread-workflow-opening.tsx`,
    within("gt`Opens this agent's thread`", OPENS_AGENT, SUBCELL.one),
  ),
  ...inFile(
    `${PHONE}/threads/threadAgentsPresentation.ts`,
    within('return resolve(msg("Subagent"));', "Subagent", SUBCELL.one),
    within('msg({ context: "agent status" })`Working`', "Working", FLYING),
    within('? resolve(msg("Agents"))', "Agents", SUBCELL.many),
  ),
  // The web and the phone: the window's title, the list's status and what a screen reader hears.
  ...inFile(
    "packages/client-runtime/src/state/threadActivityAnnouncement.ts",
    within('working: msg("Working"),', "Working", FLYING),
  ),
  // A chat's work log: "Thought ×3", the count without brackets.
  ...inFile(
    "packages/client-runtime/src/work-log/presentation.ts",
    within("msg`Thought (×${{", "Thought (×", "Thought ×"),
    within("count: entries.length }})`", ")", ""),
  ),
  // The web.
  ...inFile(
    "apps/web/src/components/ChatView.tsx",
    within("gt`Subagent threads cannot start", "Subagent threads", SUBCELL.many),
  ),
  ...inFile(
    "apps/web/src/components/CommandPalette.tsx",
    within("title: gt`Show subagents`,", "subagents", SUBCELL.many),
  ),
  ...inFile(
    "apps/web/src/components/RightPanelTabs.tsx",
    within('msg("This thread has no subagents yet.")', "subagents", SUBCELL.many),
    within('msg("No subagents in this thread yet.")', "subagents", SUBCELL.many),
    within(
      'description: msg("Watch and open subagents running for this thread."),',
      "subagents",
      SUBCELL.many,
    ),
    within('label: msg("Subagents"),', "Subagents", SUBCELL.many, 2),
    within('return resolve(msg("Subagents"));', "Subagents", SUBCELL.many),
  ),
  ...inFile(
    "apps/web/src/components/NoProjectsHero.tsx",
    whole("Start without a project", CASUAL_CHAT.start),
  ),
  // Settings that arrange upstream's sidebar say where it is.
  ...inFile(
    "apps/web/src/components/settings/SidebarRowLayoutRow.tsx",
    within("thread cards show, and where.`}", "and where.", `and where. ${IN_ALL_CHATS}`),
  ),
  ...inFile(
    "apps/web/src/components/settings/LabsSettingsPanel.tsx",
    within(
      "Snoozed and Settled stay below the folders.`}",
      "below the folders.",
      `below the folders. ${IN_ALL_CHATS}`,
    ),
    within(
      "sidebar thread card in Appearance.`}",
      "in Appearance.",
      `in Appearance. ${IN_ALL_CHATS}`,
    ),
  ),
  // The web's Un-settle, in a Cell's menu, row, status line and failures: Wake, as for a snooze.
  ...inFile(
    "apps/web/src/components/threadActionMenu.logic.ts",
    within('resolve(msg("Un-settle thread"))', UN_SETTLE, WAKE),
  ),
  ...inFile(
    "apps/web/src/hooks/useThreadActionMenu.ts",
    within('msg("Failed to un-settle thread")', "un-settle", WAKE_VERB),
  ),
  ...inFile(
    "apps/web/src/components/Sidebar.tsx",
    within("gt`Failed to un-settle thread`", "un-settle", WAKE_VERB, 2),
  ),
  ...inFile(
    "apps/web/src/components/sidebar/SidebarThreadRow.tsx",
    within("<T>Un-settle</T>", UN_SETTLE, WAKE),
    within("aria-label={gt`Un-settle thread`}", UN_SETTLE, WAKE),
    within("<T>Un-settle thread</T>", UN_SETTLE, WAKE),
  ),
  ...inFile(
    `${CHAT}/useThreadLifecycle.tsx`,
    within('msg("Failed to un-settle thread")', "un-settle", WAKE_VERB),
    within("? gt`Un-settling...`", "Un-settling", "Waking"),
    within(": gt`Un-settle`}", UN_SETTLE, WAKE),
  ),
  ...inFile(
    `${CHAT}/BackgroundWorkDetails.tsx`,
    within('"kind of background work" })`subagent`', "subagent", SUBCELL.one),
    within("<T>Open subagent</T>", "Open subagent", SUBCELL.open, 2),
  ),
  ...inFile(
    `${CHAT}/DraftHeroProjectHeading.tsx`,
    within("gt`What should we build in ${{", "build", NEW_CHAT_VERB),
    within("gt`What should we build?`", "build", NEW_CHAT_VERB),
  ),
  ...inFile(
    `${CHAT}/DraftHeroHeadline.tsx`,
    whole("or start without a project", CASUAL_CHAT.start),
    whole("What should we work on?", CASUAL_CHAT.headline),
  ),
  ...inFile(
    "apps/web/src/components/settings/SettingsPanels.tsx",
    within("gt`Any new activity un-settles a thread", "un-settles", `${WAKE_VERB}s`),
    within("[gt`Open subagents and side chats in`]", "subagents", SUBCELL.many),
    within("aria-label={gt`Open subagents and", "subagents", SUBCELL.many),
    within("title={gt`Subagents and side chats`}", "Subagents", SUBCELL.many),
    within("gt`Reset where subagents and side chats open", "subagents", SUBCELL.many),
    within(
      "opens a subagent, a side chat, or a thread on a linked environment.",
      "a subagent, a side chat, or a thread",
      `a ${SUBCELL.one}, a side chat, or a ${CELL.one}`,
      2,
    ),
    within(
      "gt`Open subagents, pull requests, and changes panels proactively`",
      "subagents",
      SUBCELL.many,
      2,
    ),
    within(
      "description={gt`Open active subagents and linked pull requests first.",
      "subagents",
      SUBCELL.many,
    ),
  ),
  ...inFile(
    "apps/web/src/components/settings/settingsSearch.ts",
    within('msg("Open subagents and side chats in")', "subagents", SUBCELL.many),
    within(
      'msg("Open subagents, pull requests, and changes panels proactively")',
      "subagents",
      SUBCELL.many,
    ),
  ),
  ...inFile(`${CHAT}/LinkedThreadPane.tsx`, within("via ${{ via }} · Working`", "Working", FLYING)),
  ...inFile(
    `${CHAT}/ProviderSubagentBar.tsx`,
    within("modelDescription }} subagent: ${{", "subagent", SUBCELL.one),
  ),
  ...inFile(
    `${CHAT}/SideThreadPane.tsx`,
    within(": gt`Subagent`", "Subagent", SUBCELL.one),
    within("label={gt`Back to subagents`}", "subagents", SUBCELL.many, 2),
    within(": gt`Could not stop subagent`,", "subagent", SUBCELL.one),
    within(": gt`Stop subagent`", "subagent", SUBCELL.one),
    within("<T>Stop subagent</T>", "subagent", SUBCELL.one),
  ),
  ...inFile(
    `${CHAT}/ThreadLineageWorkflowRow.tsx`,
    within("phase.members.length }} agent`", "agent", SUBCELL.one),
    within("phase.members.length }} agents`", "agents", SUBCELL.many),
    within("<T>No agents yet</T>", "agents", SUBCELL.many),
  ),
  ...inFile(
    `${CHAT}/ThreadRelationshipsControl.tsx`,
    within('msg("Open subagent")', "subagent", SUBCELL.one),
    within('msg("Open parent agent in this chat")', "agent", CELL.one),
    within("props.agent.title ?? gt`Subagent`", "Subagent", SUBCELL.one),
    within("gt`Open parent agent on ${{", "agent", CELL.one),
    within("label: gt`Previous agents`", "agents", SUBCELL.many),
    within("title: gt`Could not stop subagent`", "subagent", SUBCELL.one),
    within("aria-label={gt`Stop subagent ${{", "subagent", SUBCELL.one),
    within("<T>Stop subagent</T>", "subagent", SUBCELL.one),
    within("label={gt`Open subagents in panel`}", "subagents", SUBCELL.many, 2),
  ),
  ...inFile(
    `${CHAT}/ThreadSubagentsPanel.tsx`,
    within(": gt`Stop subagent ${{ threadTitle: title }}`", "subagent", SUBCELL.one),
    within("<T>Stop subagent</T>", "subagent", SUBCELL.one),
    within(": gt`Could not stop subagent`,", "subagent", SUBCELL.one),
    within("<T>Could not load subagents</T>", "subagents", SUBCELL.many, 2),
    within("<T>No subagents yet</T>", "subagents", SUBCELL.many),
    within("<ul aria-label={gt`Subagents`}", "Subagents", SUBCELL.many),
    within("one: part`${{ count: overview.totalCount }} subagent`,", "subagent", SUBCELL.one),
    within("other: part`${{ count: overview.totalCount }} subagents`,", "subagents", SUBCELL.many),
  ),
  ...inFile(
    `${CHAT}/TimelineV2EventRow.tsx`,
    within("one: part`${{ count: members.length }} subagent`", "subagent", SUBCELL.one),
    within("other: part`${{ count: members.length }} subagents`", "subagents", SUBCELL.many),
  ),
  ...inFile(
    `${CHAT}/TimelineWorkEntryRow.tsx`,
    within("aria-label={gt`Open subagent thread`}", "Open subagent thread", SUBCELL.open),
    within("<T>Open subagent</T>", "Open subagent", SUBCELL.open),
  ),
  // Words outside a message (`cellWords.ts` renames thread in every one), still read by a person.
  ...inFile(
    "apps/web/src/components/CommandPaletteResults.tsx",
    // What a Cell dragged from the palette is called, until its title loads.
    within('? props.item.title : "Thread"),', "Thread", CELL.one),
  ),
  ...inFile(
    `${CHAT}/timelineMinimapItems.ts`,
    // A link to another Cell, in the minimap's line for its message.
    within('? "a thread"', "thread", CELL.one),
  ),
  ...inFile(
    "apps/web/src/lib/threadContextAttachment.ts",
    // The name of a Cell's transcript in the composer when it has no title.
    within(': 64) || "Thread";', "Thread", CELL.one),
  ),
  ...inFile(
    "apps/web/src/desktopAppActivation.ts",
    // What the app's launcher says when it couldn't open a new Cell.
    within("could not open a new thread for the project.", "thread", CELL.one, 2),
  ),
  ...inFile(
    "packages/client-runtime/src/state/archivedThreads.ts",
    within('error = "Failed to load archived threads.";', "threads", CELL.many),
  ),
  ...inFile(
    "apps/desktop/src/ipc/methods/notificationBadge.ts",
    // The taskbar's badge, as Windows reads it out.
    within("`${count} threads with new notifications`", "threads", CELL.many),
  ),
];
