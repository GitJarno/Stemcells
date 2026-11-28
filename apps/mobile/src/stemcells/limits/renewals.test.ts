import { expect, it, vi } from "vite-plus/test";

import type { askMachine, MachineConnection } from "../upstream/machines";
import { forgetRenewalsOf, readRenewalsOf, renewalsHeld } from "./renewals";

// What asks the machine is the adapter's, with its own test; each case here passes its own.
vi.mock("../upstream/machines", () => ({ askMachine: null }));

const connection = (environmentId: string): MachineConnection => ({
  environmentId,
  reach: "direct",
});
const MINUTE = 60_000;
const RENEWS = "2026-12-29T10:00:00.000Z";

const answering = (status: number, body?: unknown) =>
  vi.fn<typeof askMachine>(async () => Response.json(body ?? null, { status }));

it("holds each machine's renewals, asked at most once a gap, the last answer standing while away", async () => {
  const mac = answering(200, { renewals: [{ instanceId: "work", renewsAt: RENEWS }] });
  await readRenewalsOf("mac", connection("mac"), 0, mac);
  expect(mac.mock.calls[0]).toEqual(["mac", "/api/stemcells/plans/renewals"]);
  expect(renewalsHeld()).toEqual(new Map([["mac:work", Date.parse(RENEWS)]]));

  const away = vi.fn<typeof askMachine>(async () => {
    throw new Error("It couldn't be reached.");
  });
  await readRenewalsOf("mac", connection("mac"), MINUTE, away);
  expect(away).not.toHaveBeenCalled();
  await readRenewalsOf("mac", connection("mac"), 6 * MINUTE, away);
  expect(away).toHaveBeenCalledOnce();
  await readRenewalsOf("mac", connection("mac"), 12 * MINUTE, answering(500));
  expect(renewalsHeld()).toEqual(new Map([["mac:work", Date.parse(RENEWS)]]));

  // Through T3's relay nothing of ours is asked; a server without the route has none.
  const relayed = answering(200, { renewals: [] });
  await readRenewalsOf("mac", { environmentId: "mac", reach: "relay" }, 20 * MINUTE, relayed);
  expect(relayed).not.toHaveBeenCalled();
  await readRenewalsOf("mac", connection("mac"), 20 * MINUTE, answering(404));
  expect(renewalsHeld()).toEqual(new Map());

  await readRenewalsOf("mini", connection("mini"), 0, mac);
  forgetRenewalsOf("mini");
  expect(renewalsHeld()).toEqual(new Map());
});
