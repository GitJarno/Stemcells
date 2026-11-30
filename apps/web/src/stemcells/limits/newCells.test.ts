import { describe, expect, it } from "vite-plus/test";

import {
  type LimitPresentations,
  limitAccountsOf,
  type ModelSelection,
  newCellsSettingsOf,
  ProviderInstanceId,
  signedOutOf,
} from "../upstream/limitAccounts";
import { type NewCells, newCellsOn, saidNewCells } from "./newCells";

const NOW = Date.parse("2026-10-24T12:00:00Z");

const provider = (instanceId: string, driver: string, email: string | null) => ({
  instanceId,
  driver,
  enabled: true,
  installed: true,
  availability: "available",
  displayName: undefined,
  auth: email === null ? { status: "unauthenticated" } : { status: "authenticated", email },
  usageLimits:
    email === null
      ? undefined
      : {
          checkedAt: new Date(NOW).toISOString(),
          windows: [
            {
              id: "seven_day",
              kind: "weekly",
              label: "Weekly",
              usedPercent: 40,
              windowDurationMins: 10_080,
              resetsAt: new Date(NOW + 72 * 3_600_000).toISOString(),
            },
          ],
        },
});

const selection = (instanceId: string): ModelSelection => ({
  instanceId: ProviderInstanceId.make(instanceId),
  model: "claude-opus-5-5",
});

const presentations = (defaults: ModelSelection | null) =>
  new Map([
    [
      "e1",
      {
        entry: { target: { label: "Mac" } },
        serverConfig: {
          settings: { defaultModelSelection: defaults },
          providers: [
            provider("aski", "claudeAgent", "one@example.com"),
            provider("claudeAgent", "claudeAgent", "one@example.com"),
            provider("claudeAgent_2", "claudeAgent", "two@example.com"),
            provider("claudeAgent_3", "claudeAgent", null),
            provider("codex", "codex", "one@example.com"),
          ],
        },
      },
    ],
  ]) as unknown as LimitPresentations & Parameters<typeof newCellsSettingsOf>[0];

const read = (defaults: ModelSelection | null) => {
  const shown = presentations(defaults);
  const { accounts, accountOf, instancesOf } = limitAccountsOf(shown);
  const byEmail = (driver: string, email: string) =>
    accounts.find((account) => account.driver === driver && account.email === email)!;
  const on = (driver: string, email: string) =>
    newCellsOn(byEmail(driver, email), newCellsSettingsOf(shown), accountOf, instancesOf);
  return { on, shown };
};

describe("where new Cells start", () => {
  it("is marked on the account its selection signs in with, Aski's instance aside", () => {
    expect(read(selection("claudeAgent")).on("claudeAgent", "one@example.com")).toEqual({
      kind: "here",
    });
  });

  it("moves to another account of the provider with the model kept, never onto Aski's", () => {
    const { on } = read(selection("claudeAgent_2"));
    expect(on("claudeAgent", "one@example.com")).toEqual({
      kind: "use",
      environmentId: "e1",
      selection: selection("claudeAgent"),
    });
  });

  it("is never offered across providers, nor where nothing names a selection", () => {
    expect(read(selection("claudeAgent")).on("codex", "one@example.com")).toEqual({
      kind: "none",
    });
    expect(read(null).on("claudeAgent", "two@example.com")).toEqual({ kind: "none" });
  });

  it("keeps a signed-out account in sight, and never Aski's", () => {
    expect(signedOutOf(read(null).shown).map((account) => account.instanceId)).toEqual([
      "claudeAgent_3",
    ]);
  });
});

describe("where new Cells start, said on the card", () => {
  const here: NewCells = { kind: "here" };
  const use: NewCells = {
    kind: "use",
    environmentId: "e1",
    selection: { instanceId: ProviderInstanceId.make("home"), model: "m" } as ModelSelection,
  };

  it("says nothing on the only plan they could start on, and says it once another offers", () => {
    expect(saidNewCells(() => here, ["work"])("work")).toEqual({ kind: "none" });
    const on = saidNewCells((plan: string) => (plan === "work" ? here : use), ["work", "home"]);
    expect(on("work")).toEqual(here);
    expect(on("home")).toEqual(use);
  });
});
