// @effect-diagnostics nodeBuiltinImport:off - reads upstream's composer sources.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

import { COMPOSER } from "./composerMeasure";

/**
 * Contract: the dock over a chat's composer (`dock/Dock.tsx`) is drawn from the composer's own
 * measures, which `COMPOSER` restates from upstream's views. A failure after a sync: upstream
 * redrew its composer; take its new numbers into `COMPOSER`, and the dock follows.
 */

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const read = (file: string) => NodeFS.readFileSync(NodePath.resolve(here, "../..", file), "utf8");

describe("the composer the dock is drawn from", () => {
  it("draws its send button as a circle in a box a finger wide, wider for large controls", () => {
    const toolbar = read("components/ComposerToolbar.tsx");
    expect(toolbar).toContain(
      `const circleSize = Math.round((props.size === "large" ? ${COMPOSER.large.send} : ${COMPOSER.regular.send}) * scale);`,
    );
    expect(toolbar).toContain(
      `className="size-[${COMPOSER.regular.sendBox}px] shrink-0 items-center justify-center active:opacity-70"`,
    );
    expect(toolbar).toContain(
      `style={props.size === "large" ? { width: ${COMPOSER.large.sendBox} } : undefined}`,
    );
  });

  it("sends from that button", () => {
    const composer = read("features/threads/ThreadComposer.tsx");
    expect(composer).toMatch(/function SendActionButton[\s\S]*?<ComposerActionButton/);
  });

  it("rounds and pads its capsule as the dock reads it", () => {
    const surface = read("components/ComposerSurface.tsx");
    expect(surface).toContain(
      `borderRadius: usesLargeControls ? ${COMPOSER.large.radius} : ${COMPOSER.regular.radius},`,
    );
    expect(surface).toContain(
      `paddingVertical: usesLargeControls ? ${COMPOSER.large.padding} : floatingSidebarComposer ? 6 : ${COMPOSER.regular.padding},`,
    );
  });

  it("insets its capsule in the column as the dock reads it", () => {
    const composer = read("features/threads/ThreadComposer.tsx");
    expect(composer).toContain(`className="px-[${COMPOSER.regular.inset.side}px]"`);
    expect(composer).toContain(`paddingTop: ${COMPOSER.regular.inset.top},`);
  });

  it("stacks the floating controls on the composer's column, as the dock expects to sit", () => {
    const screen = read("features/threads/ThreadDetailScreen.tsx");
    expect(screen).toMatch(/<FloatingWorkingControl[\s\S]*?\/>\s*<ComposerPanels/);
  });
});
