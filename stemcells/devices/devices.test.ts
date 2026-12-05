import { describe, expect, it } from "vite-plus/test";

import {
  deviceOf,
  isPersons,
  namerOf,
  summarize,
  type DeviceKind,
  type SentRow,
} from "./devices.ts";

describe("deviceOf", () => {
  it("names a phone by the model its app reports, and a computer by its system", () => {
    expect(
      deviceOf({
        surface: "mobile",
        clientOs: "iOS",
        clientDeviceType: "phone",
        deviceModel: "Phone A",
      }),
    ).toEqual({ device: "Phone A", kind: "mobile", surface: "mobile" });
    expect(
      deviceOf({ surface: "desktop", clientOs: "macOS", clientDeviceType: "desktop" }),
    ).toEqual({
      device: "Mac",
      kind: "computer",
      surface: "desktop",
    });
    // A browser on a computer is that computer, whichever app the person typed in.
    expect(deviceOf({ surface: "web", clientOs: "macOS" })?.device).toBe("Mac");
  });

  it("falls back to the kind of handheld when no model came, and a browser on a phone is a phone", () => {
    expect(
      deviceOf({ surface: "mobile", clientOs: "iOS", clientDeviceType: "tablet" })?.device,
    ).toBe("iPad");
    expect(deviceOf({ surface: "web", clientOs: "Android", clientDeviceType: "phone" })).toEqual({
      device: "Android phone",
      kind: "mobile",
      surface: "web",
    });
  });

  it("hears nothing from the command line or a client that said nothing", () => {
    expect(deviceOf({ surface: "cli", clientOs: "macOS" })).toBeNull();
    expect(deviceOf({})).toBeNull();
  });
});

describe("isPersons", () => {
  it("counts what the person typed, steers and continues included", () => {
    expect(isPersons({ createdBy: "user" })).toBe(true);
    expect(isPersons({})).toBe(true);
  });

  it.each([
    ["a Cell's mail", { senderThreadId: "thread-b" }],
    ["a schedule", { scheduledTaskId: "task" }],
    ["an app notice", { notification: { kind: "monitor" } }],
    ["a delegate's report", { delegatedCompletion: { parentRunId: "run" } }],
    ["a resend after a usage limit", { usageLimitContinuationOfRunId: "run" }],
    ["a guest's message let through", { guestMessageId: "guest" }],
    [
      "a guest's message as kept",
      { context: { version: 1, guest: { name: "Guest" }, records: [] } },
    ],
    ["an agent's", { createdBy: "agent" }],
  ])("leaves out %s", (_, marks) => {
    expect(isPersons(marks)).toBe(false);
  });
});

const row = (at: string, kind: DeviceKind, device: string | null = null): SentRow => ({
  at,
  kind,
  device,
});

describe("namerOf", () => {
  const heard = new Map<DeviceKind, Set<string>>([
    ["computer", new Set(["Mac"])],
    ["mobile", new Set(["Phone B"])],
  ]);

  it("names an earlier message by the person's entry it falls before, else the one device heard", () => {
    const name = namerOf(heard, [
      { kind: "mobile", until: "2026-11-26T14:00:00Z", device: "Phone A" },
    ]);
    expect(name(row("2026-11-20T10:00:00Z", "mobile"))).toBe("Phone A");
    expect(name(row("2026-11-27T10:00:00Z", "mobile"))).toBe("Phone B");
    expect(name(row("2026-11-20T10:00:00Z", "computer"))).toBe("Mac");
    expect(name(row("2026-11-20T10:00:00Z", "mobile", "Phone C"))).toBe("Phone C");
  });

  it("names by kind when two devices of it were heard and no entry says which", () => {
    const name = namerOf(new Map([["mobile", new Set(["Phone A", "Phone B"])]]), []);
    expect(name(row("2026-11-20T10:00:00Z", "mobile"))).toBe("Phone");
    expect(name(row("2026-11-20T10:00:00Z", "computer"))).toBe("Computer");
  });
});

describe("summarize", () => {
  const now = Date.parse("2026-12-05T10:00:00Z");

  it("buckets by the asker's day, keeps empty days and ranks devices", () => {
    const summary = summarize({
      rows: [
        // 23:30 in UTC is the next day in Helsinki.
        row("2026-12-03T23:30:00Z", "mobile", "Phone B"),
        row("2026-12-05T08:00:00Z", "mobile", "Phone B"),
        row("2026-12-05T09:00:00Z", "computer", "Mac"),
        // Outside the window.
        row("2026-11-01T09:00:00Z", "computer", "Mac"),
      ],
      name: (each) => each.device ?? "?",
      days: 3,
      now,
      timeZone: "Europe/Helsinki",
      heardSince: null,
      firstAt: "2026-11-01T09:00:00Z",
    });
    expect(summary.days).toEqual([
      { day: "2026-12-03", counts: {} },
      { day: "2026-12-04", counts: { "Phone B": 1 } },
      { day: "2026-12-05", counts: { "Phone B": 1, Mac: 1 } },
    ]);
    expect(summary.devices.map((device) => [device.name, device.count])).toEqual([
      ["Phone B", 2],
      ["Mac", 1],
    ]);
    expect(summary.total).toBe(3);
    expect(summary.firstDay).toBe("2026-11-01");
  });

  it("gives each calendar day once across a clock change", () => {
    const summary = summarize({
      rows: [],
      name: () => "",
      days: 3,
      now: Date.parse("2026-10-26T10:00:00Z"),
      timeZone: "Europe/Helsinki",
      heardSince: null,
      firstAt: null,
    });
    expect(summary.days.map((day) => day.day)).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
  });
});
