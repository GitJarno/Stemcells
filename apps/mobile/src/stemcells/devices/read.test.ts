import { expect, it, vi } from "vite-plus/test";

import type { askMachine } from "../upstream/machines";
import type { DevicesSummary } from "./kit";
import { readDevices } from "./read";

// What asks the machine is the adapter's, with its own test; each case here passes its own.
vi.mock("../upstream/machines", () => ({ askMachine: null }));

const WORK: DevicesSummary = {
  days: [
    { day: "2026-12-04", counts: { Mac: 8, "Phone A": 2 } },
    { day: "2026-12-05", counts: {} },
  ],
  devices: [
    { name: "Mac", kind: "computer", count: 8 },
    { name: "Phone A", kind: "mobile", count: 2 },
  ],
  total: 10,
  heardSince: "2026-11-20T09:00:00.000Z",
  firstDay: "2026-10-01",
};

const HOME: DevicesSummary = {
  days: [
    { day: "2026-12-04", counts: { "Phone A": 1 } },
    { day: "2026-12-05", counts: { "Phone A": 4, "Windows PC": 1 } },
  ],
  devices: [
    { name: "Phone A", kind: "mobile", count: 5 },
    { name: "Windows PC", kind: "computer", count: 1 },
  ],
  total: 6,
  heardSince: "2026-11-02T09:00:00.000Z",
  firstDay: null,
};

const machines = (answers: Readonly<Record<string, Response | Error>>) =>
  vi.fn<typeof askMachine>(async (environmentId) => {
    const answer = answers[environmentId];
    if (answer instanceof Error) throw answer;
    return answer ?? null;
  });

it("asks each machine for the period in the phone's zone and adds their messages up", async () => {
  const ask = machines({ work: Response.json(WORK), home: Response.json(HOME) });
  const summary = await readDevices(["work", "home"], 7, "America/Los_Angeles", ask);
  expect(ask.mock.calls).toEqual([
    ["work", "/api/stemcells/devices?days=7&tz=America%2FLos_Angeles"],
    ["home", "/api/stemcells/devices?days=7&tz=America%2FLos_Angeles"],
  ]);
  expect(summary).toEqual({
    days: [
      { day: "2026-12-04", counts: { Mac: 8, "Phone A": 3 } },
      { day: "2026-12-05", counts: { "Phone A": 4, "Windows PC": 1 } },
    ],
    devices: [
      { name: "Mac", kind: "computer", count: 8 },
      { name: "Phone A", kind: "mobile", count: 7 },
      { name: "Windows PC", kind: "computer", count: 1 },
    ],
    total: 16,
    heardSince: "2026-11-02T09:00:00.000Z",
    firstDay: "2026-10-01",
  });
});

it("leaves out a machine that can't answer, and has nothing when none can", async () => {
  const ask = machines({
    work: Response.json(WORK),
    older: new Response("Not found", { status: 404 }),
    away: new Error("It couldn't be reached."),
  });
  expect(await readDevices(["work", "older", "away", "relayed"], 30, "UTC", ask)).toEqual(WORK);
  expect(await readDevices(["older", "away", "relayed"], 30, "UTC", ask)).toBeNull();
  expect(await readDevices([], 30, "UTC", ask)).toBeNull();
});

it("asks for hourly resolution on 24h and sums hourly buckets across machines", async () => {
  const work24: DevicesSummary = {
    ...WORK,
    hours: [
      { hourStart: "2026-12-05T09:00:00.000Z", counts: { Mac: 3 } },
      { hourStart: "2026-12-05T10:00:00.000Z", counts: { "Phone A": 1 } },
    ],
  };
  const home24: DevicesSummary = {
    ...HOME,
    hours: [
      { hourStart: "2026-12-05T09:00:00.000Z", counts: { "Phone A": 2 } },
      { hourStart: "2026-12-05T10:00:00.000Z", counts: {} },
    ],
  };
  const ask = machines({ work: Response.json(work24), home: Response.json(home24) });
  const summary = await readDevices(["work", "home"], 1, "UTC", ask);
  expect(ask.mock.calls).toEqual([
    ["work", "/api/stemcells/devices?days=1&tz=UTC&resolution=hour"],
    ["home", "/api/stemcells/devices?days=1&tz=UTC&resolution=hour"],
  ]);
  expect(summary?.hours).toEqual([
    { hourStart: "2026-12-05T09:00:00.000Z", counts: { Mac: 3, "Phone A": 2 } },
    { hourStart: "2026-12-05T10:00:00.000Z", counts: { "Phone A": 1 } },
  ]);
});
