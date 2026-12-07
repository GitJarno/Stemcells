import { describe, expect, it } from "vite-plus/test";

import { settingsReport, settingsSearchReport, type MachineSettings } from "./report.ts";

const machine: MachineSettings = {
  server: (key) =>
    key === "sidebarAutoSettleOnMerge"
      ? { ast: { _tag: "Boolean" }, value: false }
      : key === "responseStreamingMode"
        ? {
            ast: {
              _tag: "Union",
              types: [
                { _tag: "Literal", literal: "turn" },
                { _tag: "Literal", literal: "paragraph" },
              ],
            },
            value: "paragraph",
          }
        : null,
  providers: [
    {
      instanceId: "antigravity",
      driver: "antigravity",
      enabled: true,
      installed: true,
      status: "ready",
      auth: { status: "authenticated", label: "Google AI Pro" },
      models: [{ name: "Neon" }, { name: "Argon" }],
    },
  ],
};

describe("what stemcells_settings answers", () => {
  it("reads each path as a card does, and says what it's set to here", () => {
    expect(
      settingsReport(
        [
          "Cells › Auto-settle merged Cells",
          "Settings › Cells › Response streaming",
          "Providers › Antigravity",
          "Providers › Codex",
          "Appearance › Theme",
          "Cells",
          "System Settings › General",
        ],
        machine,
      ).split("\n"),
    ).toEqual([
      "Settings › Cells › Auto-settle merged Cells: Off.",
      "Settings › Cells › Response streaming: Paragraph.",
      "Settings › Providers › Antigravity: Signed in · Google AI Pro; models: Neon, Argon.",
      "Settings › Providers › Codex: not on this machine.",
      "Settings › Appearance › Themes: kept on the person's own device, which only their app reads; a setting fence shows it live.",
      "Settings › Cells: a page; name a setting on it.",
      "System Settings › General: no place in Settings reads so.",
    ]);
  });

  it("searches settings by topic or synonym and includes options for server controls", () => {
    const out = settingsSearchReport("auto-settle", machine);
    expect(out).toContain("Settings › Cells › Auto-settle merged Cells: Off (options: On, Off).");
    const streaming = settingsSearchReport("streaming", machine);
    expect(streaming).toContain(
      "Settings › Cells › Response streaming: Paragraph (options: Turn, Paragraph).",
    );
    expect(settingsSearchReport("zzzz-nonexistent", machine)).toBe(
      'No settings matched "zzzz-nonexistent".',
    );
  });
});
