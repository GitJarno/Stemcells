import { expect, it, vi } from "vite-plus/test";

import type { DevicesSummary } from "../../../../../stemcells/devices/devices.ts";

const primary = vi.hoisted(() => ({
  answers: [] as Array<Promise<Response>>,
  asked: [] as Array<{ path: string; params: Record<string, string> | undefined }>,
}));

vi.mock("../upstream/disk", () => ({
  getFromPrimary: (path: string, params?: Record<string, string>) => {
    primary.asked.push({ path, params });
    return primary.answers.shift() ?? Promise.reject(new Error("No answer set up"));
  },
}));

async function setup() {
  primary.answers.length = 0;
  primary.asked.length = 0;
  vi.resetModules();
  return import("./sentRead.ts");
}

const summaryOf = (name: string, count: number): DevicesSummary => ({
  days: [{ day: "2026-12-05", counts: { [name]: count } }],
  devices: [{ name, kind: "computer", count }],
  total: count,
  heardSince: null,
  firstDay: "2026-12-05",
});
const MONTH = summaryOf("Computer A", 8);
const WEEK = summaryOf("Phone A", 3);

const answer = (summary: DevicesSummary) => Promise.resolve(Response.json(summary));
const refused = () => Promise.resolve(new Response("Could not read devices.", { status: 503 }));
function later() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

it("dims the last period while another is read, and says a failed read failed rather than show it", async () => {
  const { readSent, heldSent, shownOf } = await setup();
  primary.answers.push(answer(MONTH));
  await readSent(30);
  expect(primary.asked).toEqual([
    {
      path: "/api/stemcells/devices",
      params: { days: "30", tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
    },
  ]);
  expect(shownOf(heldSent(), 30)).toEqual({ status: "shown", summary: MONTH, dim: false });

  const week = later();
  primary.answers.push(week.promise);
  const reading = readSent(7);
  expect(shownOf(heldSent(), 7)).toEqual({ status: "shown", summary: MONTH, dim: true });
  week.resolve(new Response("Could not read devices.", { status: 503 }));
  await reading;
  expect(shownOf(heldSent(), 7)).toEqual({ status: "failed" });

  // A refresh that fails keeps the figures the period had.
  primary.answers.push(answer(WEEK), refused());
  await readSent(7);
  await readSent(7);
  expect(shownOf(heldSent(), 7)).toEqual({ status: "shown", summary: WEEK, dim: false });
});

it("never lets a slow answer for a period left behind replace the one picked since", async () => {
  const { readSent, heldSent, shownOf } = await setup();
  const month = later();
  primary.answers.push(month.promise, answer(WEEK));
  const slow = readSent(30);
  await readSent(7);
  month.resolve(Response.json(MONTH));
  await slow;
  expect(shownOf(heldSent(), 7)).toEqual({ status: "shown", summary: WEEK, dim: false });
});

it("asks for hourly resolution on the 24h window", async () => {
  const { readSent } = await setup();
  primary.answers.push(answer(WEEK));
  await readSent(1);
  expect(primary.asked).toEqual([
    {
      path: "/api/stemcells/devices",
      params: {
        days: "1",
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        resolution: "hour",
      },
    },
  ]);
});
