/**
 * The renewals read each Claude account's profile where the Claude driver reads it
 * (`ClaudeDriver.ts`, `accountConfigPath`): a failure after a sync means a plan's renewal comes
 * from another account's profile, or none.
 */
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { makeClaudeProfiles } from "./claudeProfiles.ts";
import { settingsLayerTest } from "./server.fixture.ts";

const profilesWith = (providerInstances: Record<string, unknown>) =>
  Effect.flatten(makeClaudeProfiles).pipe(
    Effect.provide(
      Layer.mergeAll(
        settingsLayerTest({ providerInstances } as never),
        NodeServices.layer,
        Layer.succeed(HostProcess.HomeDirectory, "/home/person"),
        Layer.succeed(HostProcess.Environment, {}),
      ),
    ),
  );

describe("the Claude profiles the renewals read", () => {
  it.effect("are each enabled Claude instance's, in its own folder or the home's", () =>
    Effect.gen(function* () {
      const found = yield* profilesWith({
        aski: { driver: "claudeAgent", config: {} },
        claude_work: { driver: "claudeAgent", config: { homePath: "/accounts/work" } },
        claude_off: {
          driver: "claudeAgent",
          enabled: false,
          config: { homePath: "/accounts/off" },
        },
        claude_env: {
          driver: "claudeAgent",
          environment: [{ name: "CLAUDE_CONFIG_DIR", value: "/accounts/env", sensitive: false }],
        },
      });
      assert.deepStrictEqual(
        Object.fromEntries(found.map(({ instanceId, path }) => [instanceId, path])),
        {
          claudeAgent: "/home/person/.claude.json",
          aski: "/home/person/.claude.json",
          claude_work: "/accounts/work/.claude.json",
          claude_env: "/accounts/env/.claude.json",
        },
      );
    }),
  );
});
