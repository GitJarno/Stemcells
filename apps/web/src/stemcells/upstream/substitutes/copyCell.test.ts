import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { threadLinkContextReferences } from "@t3tools/shared/composerContextReferences";
import { describe, expect, it } from "vite-plus/test";

import commandPalette from "../../../components/CommandPalette.tsx?raw";
import type { CommandPaletteActionItem } from "../../../components/CommandPalette.logic";
import type { ThreadActionMenuState } from "../../../components/threadActionMenu.logic";
import {
  resolveActiveReferenceCopyTarget,
  type ActiveReferenceCopyTarget,
} from "../../../lib/copyThreadReference";
import { buildRootGroups } from "./CommandPalette.logic";
import { buildSidebarThreadMenuItems, buildThreadActionMenuItems } from "./threadActionMenu.logic";
import { formatHostedThreadLink, hostedThreadLink } from "./threadLinks";
import { resolveThreadReferenceCopyTarget, threadChipCopyTarget } from "./threadReference";

const ref = { environmentId: EnvironmentId.make("env-1"), threadId: ThreadId.make("thread-1") };
const T3_APP = "https://app.t3.codes";
const CELL_LINK = "[Fix the login](t3-thread://v2/env-1/thread-1)";

const chips = (pasted: string) => threadLinkContextReferences(pasted, [], () => undefined).records;

describe("Copy Cell", () => {
  it("copies the Cell's name and its link, never a link to T3's hosted app", () => {
    const fromMenu = threadChipCopyTarget(ref, "Fix the login", T3_APP);
    const fromPalette = resolveThreadReferenceCopyTarget({
      threadRef: ref,
      title: "Fix the login",
      hostedAppUrl: T3_APP,
    });
    expect(fromMenu).toMatchObject({
      value: CELL_LINK,
      successTitle: "Cell copied",
      failureTitle: "Failed to copy Cell",
    });
    expect(fromPalette).toEqual(fromMenu);
    // A Cell's chip in a message, and the phone's Copy link on one.
    expect(formatHostedThreadLink(ref, "Fix the login", T3_APP)).toBe(CELL_LINK);
    expect(hostedThreadLink(ref, T3_APP)).toBe("<t3-thread://v2/env-1/thread-1>");
  });

  it("a Cell with a pull request still copies the pull request's link", () => {
    const target = resolveThreadReferenceCopyTarget({
      threadRef: ref,
      title: "Fix the login",
      linkedPullRequestUrl: "https://example.com/pull/1",
    });
    expect(target).toMatchObject({ kind: "pull-request", value: "https://example.com/pull/1" });
  });

  it("pasted as text alone, the copy is the Cell's chip, and so is a pasted T3 link", () => {
    for (const pasted of [
      threadChipCopyTarget(ref, "Fix the login").value,
      hostedThreadLink(ref),
      `${T3_APP}/threads/env-1/thread-1`,
    ]) {
      expect(chips(pasted)).toEqual([expect.objectContaining({ kind: "thread", ...ref })]);
    }
    expect(chips(CELL_LINK)[0]?.title).toBe("Fix the login");
  });

  it("the header and sidebar keep shortcuts and Copy Cell but leave pop-out to Stemcells", () => {
    const state: ThreadActionMenuState = {
      ...MENU_STATE,
      supports: { ...MENU_STATE.supports, pinning: true },
      shortcutLabel: (command) => (command === "thread.pin" ? "⌘P" : null),
      canPopout: true,
      isPoppedOut: false,
    };
    for (const items of [
      buildThreadActionMenuItems(state),
      buildSidebarThreadMenuItems({ ...state, confirmsDelete: true }),
    ]) {
      const copy = items.find((item) => item.id === "copy");
      expect(copy?.children?.map((item) => [item.id, item.label])).toEqual(
        expect.arrayContaining([
          ["copy-thread", "Cell"],
          ["copy-thread-id", "Cell ID"],
        ]),
      );
      expect(items.some((item) => item.id === "popout")).toBe(false);
      expect(items.find((item) => item.id === "pin")?.detail).toBe("⌘P");
    }
  });

  it("copies a local Cell link from an empty browser tab and the target machine's link from a linked tab", () => {
    const thread = { threadRef: ref, title: "Fix the login" };
    expect(
      resolveActiveReferenceCopyTarget({
        activeSurface: { id: "browser:new", kind: "preview", resourceId: null },
        browserUrl: null,
        thread,
      }),
    ).toMatchObject({ kind: "thread", value: CELL_LINK, successTitle: "Cell copied" });
    expect(
      resolveActiveReferenceCopyTarget({
        activeSurface: {
          id: "linked-thread:env-1:env-2:remote",
          kind: "linked-thread",
          viaEnvironmentId: ref.environmentId,
          environmentId: EnvironmentId.make("env-2"),
          threadId: ThreadId.make("remote"),
          label: "Studio",
          title: "Read the notes",
        },
        thread,
      }),
    ).toMatchObject({
      kind: "thread",
      value: "[Read the notes](t3-thread://v2/env-2/remote)",
      successTitle: "Cell copied",
    });
  });

  it("the shortcut and palette copy the active panel first, then the Cell or its PR", () => {
    expect(commandPalette).toMatch(
      /value: "action:copy-thread-reference",\s*searchTerms: \[\.\.\.activeThreadReferenceCopyTarget\.paletteSearchTerms\],\s*title: activeThreadReferenceCopyTarget\.paletteTitle,/,
    );
    const title = (target: ActiveReferenceCopyTarget) =>
      buildRootGroups({
        actionItems: [
          action("action:copy-thread-reference", target.paletteTitle, [
            ...target.paletteSearchTerms,
          ]),
        ],
        recentThreadItems: [],
      })[0]!.items[0]!.title;
    const thread = { threadRef: ref, title: "Fix the login" };
    const main = resolveActiveReferenceCopyTarget({
      activeSurface: null,
      thread,
      hostedAppUrl: T3_APP,
    })!;
    expect(main.value).toBe(CELL_LINK);
    expect(title(main)).toBe("Copy Cell");

    const linkedPullRequestUrl = "https://github.com/acme/widgets/pull/1";
    const linked = { ...thread, linkedPullRequestUrl };
    const pr = resolveActiveReferenceCopyTarget({ activeSurface: null, thread: linked })!;
    expect(pr.value).toBe(linkedPullRequestUrl);
    expect(title(pr)).toBe("Copy PR link");

    const side = resolveActiveReferenceCopyTarget({
      activeSurface: { id: "thread:side", kind: "thread", threadId: ThreadId.make("side") },
      sideThreadTitle: "Check cookies",
      panelEnvironmentId: ref.environmentId,
      thread: linked,
      hostedAppUrl: T3_APP,
    })!;
    expect(side.value).toBe("[Check cookies](t3-thread://v2/env-1/side)");
    expect(title(side)).toBe("Copy Cell");

    const preview = resolveActiveReferenceCopyTarget({
      activeSurface: { id: "browser:tab", kind: "preview", resourceId: "tab" },
      browserUrl: "https://example.com/",
      thread: linked,
    })!;
    expect(preview.value).toBe("https://example.com/");
    expect(title(preview)).toBe("Copy browser URL");
  });
});

const MENU_STATE: ThreadActionMenuState = {
  canOperate: true,
  branch: null,
  isPinned: false,
  isSettled: false,
  autoSettleEnabled: false,
  isSnoozed: false,
  canSnoozeNow: false,
  isRegeneratingTitle: false,
  isRunning: false,
  hasCompletedRun: false,
  supports: {
    settlement: false,
    autoSettleOptOut: false,
    snooze: false,
    pinning: false,
    titleRegeneration: false,
  },
  snoozePresets: [],
};

function action(value: string, title: string, searchTerms: string[]): CommandPaletteActionItem {
  return { kind: "action", value, title, searchTerms, icon: null, run: async () => {} };
}
