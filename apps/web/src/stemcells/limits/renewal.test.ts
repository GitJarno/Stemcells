import { describe, expect, it } from "vite-plus/test";

import type { LimitAccount } from "../upstream/limitAccounts";
import { planMeta, type PlanReading } from "./plans";
import { renewalsByAccount, renewalsByInstance, renewalWords } from "./renewal";

const NOW = new Date(2026, 10, 28, 12).getTime();

describe("a plan's renewal", () => {
  it("is said as its month and day on the person's calendar, and not once it has passed", () => {
    expect(renewalWords(new Date(2026, 11, 29, 9).getTime(), NOW)).toBe("Renews Dec 29");
    expect(renewalWords(new Date(2026, 10, 28, 18).getTime(), NOW)).toBe("Renews Nov 28");
    expect(renewalWords(NOW, NOW)).toBe(null);
    expect(renewalWords(Number.NaN, NOW)).toBe(null);
  });

  it("reaches its plan through any instance signed in to it, Aski's among them, the soonest first", () => {
    const work = { key: "claude:work" } as LimitAccount;
    const answer = {
      renewals: [
        { instanceId: "aski", renewsAt: "2026-12-29T10:00:00.000Z" },
        { instanceId: "work", renewsAt: "2026-12-30T10:00:00.000Z" },
        { instanceId: "stray", renewsAt: "2026-12-01T10:00:00.000Z" },
        { instanceId: "broken", renewsAt: "soon" },
      ],
    };
    const byInstance = renewalsByInstance("e1", answer);
    expect([...byInstance.keys()]).toEqual(["e1:aski", "e1:work", "e1:stray"]);
    const accountOf = (instance: string) =>
      instance === "e1:aski" || instance === "e1:work" ? work : null;
    expect(renewalsByAccount(byInstance, accountOf)).toEqual(
      new Map([["claude:work", Date.parse("2026-12-29T10:00:00.000Z")]]),
    );
  });

  it("stands beside the tier, and alone where the tier is the name", () => {
    const plan = (tier: string | undefined, name: string, renews: string | null) =>
      ({ account: { plan: tier }, name, renews }) as unknown as PlanReading;
    expect(planMeta(plan("Max", "Work", "Renews Dec 29"))).toBe("Max · Renews Dec 29");
    expect(planMeta(plan("Max", "Max", "Renews Dec 29"))).toBe("Renews Dec 29");
    expect(planMeta(plan(undefined, "Work", null))).toBe(null);
    expect(planMeta(plan("Max", "Work", null))).toBe("Max");
  });
});
