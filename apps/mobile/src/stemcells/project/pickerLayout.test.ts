import { describe, expect, it } from "vite-plus/test";

import { BANNER_MOTIFS, hashProjectSeed, projectBannerOf } from "./bannerArt";
import {
  parsePickerViewMode,
  projectGridColumns,
  projectGridMetrics,
  projectPulseFromCells,
} from "./pickerLayout";

describe("project picker view mode", () => {
  it("defaults to grid when unset or unrecognised", () => {
    expect(parsePickerViewMode(null)).toBe("grid");
    expect(parsePickerViewMode("")).toBe("grid");
    expect(parsePickerViewMode("invalid")).toBe("grid");
    expect(parsePickerViewMode(JSON.stringify("grid"))).toBe("grid");
  });

  it("reads persisted list mode", () => {
    expect(parsePickerViewMode("list")).toBe("list");
    expect(parsePickerViewMode(JSON.stringify("list"))).toBe("list");
  });
});

describe("project grid layout metrics", () => {
  it("uses 3 columns on phones and Duo, scaling down only for narrow panes and up for tablets", () => {
    expect(projectGridColumns(300)).toBe(2);
    expect(projectGridColumns(319)).toBe(2);
    expect(projectGridColumns(320)).toBe(3);
    expect(projectGridColumns(362)).toBe(3);
    expect(projectGridColumns(560)).toBe(3);
    expect(projectGridColumns(680)).toBe(4);
    expect(projectGridColumns(960)).toBe(5);
  });

  it("fits tiles cleanly inside the measured width without overflow", () => {
    for (const width of [300, 362, 480, 560, 740, 1020]) {
      const metrics = projectGridMetrics(width);
      const total = metrics.cardWidth * metrics.columns + metrics.gap * (metrics.columns - 1);
      expect(total).toBeLessThanOrEqual(width);
      expect(metrics.cardWidth).toBeGreaterThan(0);
      expect(metrics.bannerHeight).toBeGreaterThan(0);
    }
    expect(projectGridMetrics(0).cardWidth).toBe(0);
  });
});

describe("project banner art", () => {
  it("is deterministic for a project title and uses the mark color for made marks", () => {
    const first = projectBannerOf({
      title: "Atlas",
      look: { kind: "made", fill: "#4F46E5", letters: "AS", icon: null },
    });
    const second = projectBannerOf({
      title: "Atlas",
      look: { kind: "made", fill: "#4F46E5", letters: "AS", icon: null },
    });
    expect(first).toEqual(second);
    expect(first.baseColor).toBe("#4F46E5");
    expect(first.isOwn).toBe(false);
    expect(BANNER_MOTIFS).toContain(first.motif);
    expect(first.variant).toBeGreaterThanOrEqual(0);
    expect(first.variant).toBeLessThanOrEqual(1);
  });

  it("derives a stable hue for brand and emoji marks and dark ink styling for own projects", () => {
    const brand = projectBannerOf({ title: "Echo Audio", look: { kind: "brand" } });
    expect(brand.baseColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(brand.isOwn).toBe(false);

    const own = projectBannerOf({ title: "Disk", look: { kind: "own", own: "disk" } });
    expect(own.isOwn).toBe(true);
    expect(own.inkColor).toBe("#EDE9E0");
    expect(hashProjectSeed("Atlas")).not.toBe(hashProjectSeed("Beacon"));
  });
});

describe("project pulse aggregation", () => {
  const age = (ms: number) => `${ms}m`;

  it("returns an empty pulse for a project with no Cells", () => {
    expect(projectPulseFromCells([], age)).toEqual({
      awake: 0,
      activeLabel: null,
      age: null,
      mood: null,
      signal: null,
    });
  });

  it("prioritises needs-you over working over awake and tracks newest usage", () => {
    const pulse = projectPulseFromCells(
      [
        { awake: true, usedAt: 5, mood: "awake" },
        { awake: true, usedAt: 12, mood: "working" },
        { awake: false, usedAt: 20, mood: null },
      ],
      age,
    );
    expect(pulse).toEqual({
      awake: 2,
      activeLabel: "2 active",
      age: "20m",
      mood: "working",
      signal: "2 active · 20m",
    });

    const urgent = projectPulseFromCells(
      [
        { awake: true, usedAt: 3, mood: "working" },
        { awake: true, usedAt: 1, mood: "needs-you" },
      ],
      age,
    );
    expect(urgent.mood).toBe("needs-you");
    expect(urgent.activeLabel).toBe("2 active");
    expect(urgent.age).toBe("3m");
  });

  it("reports recency alone when all Cells are asleep", () => {
    const idle = projectPulseFromCells([{ awake: false, usedAt: 4, mood: null }], age);
    expect(idle).toEqual({
      awake: 0,
      activeLabel: null,
      age: "4m",
      mood: null,
      signal: "4m",
    });
  });
});
