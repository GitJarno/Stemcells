// @effect-diagnostics nodeBuiltinImport:off - reads upstream's file: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import {
  pickSnoozePreset,
  resolveSnoozePresets,
} from "@t3tools/client-runtime/state/thread-settled";
import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: the capsule's menu (`chat/CellMenu.tsx`) offers the snoozes upstream resolves, each by
 * its id, and gets back the same snooze for the id a person picked. If this fails after a sync,
 * Snooze in the capsule does nothing: read the preset the way upstream's own row menu now does.
 */
describe("a snooze picked from the capsule's menu", () => {
  it("is the one upstream resolved under that id", () => {
    const now = new Date("2026-11-30T10:00:00Z");
    const shown = resolveSnoozePresets(now);
    expect(shown.length).toBeGreaterThan(0);
    for (const preset of shown) {
      const picked = pickSnoozePreset({ shown, id: preset.id, now });
      expect(picked?.snoozedUntil).toBe(preset.snoozedUntil);
      expect(Date.parse(picked?.snoozedUntil ?? "")).toBeGreaterThan(now.getTime());
    }
  });
});

/**
 * Contract: upstream's `Menu` opens on a tap unless asked to wait for a hold, so a press on the
 * capsule opens it. If this fails after a sync, the capsule opens its menu only on a long press,
 * or never: open it the way upstream's own menus now do.
 */
describe("upstream's menu", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const source = NodeFS.readFileSync(
    NodePath.resolve(here, "../../components/ui/Menu.tsx"),
    "utf8",
  );

  it("hands its trigger to the native menu, waiting for a hold only when asked", () => {
    expect(source).toContain("<MenuView {...props}");
    expect(source).toContain("if (props.shouldOpenOnLongPress && isValidElement(children))");
  });
});

/**
 * Contract: the capsule's Continue on another machine is offered, disabled while a turn runs and
 * opened as upstream's row menu does `continue-elsewhere`. If this fails after a sync, gate and
 * open it in `chat/CellMenu.tsx` the way the row now does.
 */
describe("upstream's Continue on another machine", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const row = NodeFS.readFileSync(
    NodePath.resolve(here, "../../features/threads/thread-list-v2-items.tsx"),
    "utf8",
  );

  it("is the row's gate, and opens the handoff sheet", () => {
    expect(row).toContain(
      "const canContinueElsewhere = props.canMoveThreads && threadCanStartHandoff(thread.handoff);",
    );
    expect(row).toMatch(
      /id: "continue-elsewhere",[^}]*attributes: \{ disabled: !threadCanArchive\(thread\.runtime\) \}/,
    );
    expect(row).toMatch(
      /"continue-elsewhere"\) \{\s*navigation\.navigate\("ThreadHandoff", \{\s*environmentId: thread\.environmentId,\s*threadId: thread\.id,\s*\}\);/,
    );
  });
});
