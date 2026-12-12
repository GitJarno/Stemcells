import { assert, it } from "@effect/vitest";
import { DEFAULT_MODEL, ProviderInstanceId } from "@t3tools/contracts";
import * as Effect from "effect/Effect";

import { buildCodexTurnStartParams } from "../../orchestration-v2/Adapters/CodexAdapterV2.ts";
import {
  applyPreferredCodexDefaultModel,
  codexDefaultReasoningEffortOverride,
  mapCodexModelCapabilities,
} from "../../provider/CodexProvider.ts";

const astra = "gpt-6.3-astra";
function capabilities(model: string, high = true) {
  return mapCodexModelCapabilities({
    id: model,
    model,
    displayName: model,
    description: "",
    hidden: false,
    isDefault: false,
    additionalSpeedTiers: [],
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [
      { reasoningEffort: "medium", description: "" },
      ...(high ? [{ reasoningEffort: "high" as const, description: "" }] : []),
    ],
  });
}

it("prefers Astra 6.3 and offers High as its single default where supported", () => {
  assert.equal(DEFAULT_MODEL, astra);
  for (const slug of [astra, "openai." + astra]) {
    const models = applyPreferredCodexDefaultModel([
      { slug: "other", name: "Other", isCustom: false, isDefault: true, capabilities: null },
      { slug, name: "Astra", isCustom: false, capabilities: capabilities(slug) },
    ]);
    assert.deepEqual(
      models.filter((model) => model.isDefault).map((model) => model.slug),
      [slug],
    );
    for (const high of [true, false]) {
      const effort = capabilities(slug, high).optionDescriptors?.find(
        (option) => option.id === "reasoningEffort",
      );
      assert(effort?.type === "select");
      const expected = high ? "high" : "medium";
      assert.equal(effort.currentValue, expected);
      assert.deepEqual(
        effort.options.filter((option) => option.isDefault).map((option) => option.id),
        [expected],
      );
    }
  }
  assert.equal(codexDefaultReasoningEffortOverride("gpt-6-astra"), "medium");
  assert.equal(codexDefaultReasoningEffortOverride("custom"), undefined);
});

it.effect(
  "uses High before discovery and respects explicit efforts and limited catalogs on a turn",
  () =>
    Effect.gen(function* () {
      for (const [catalog, explicit, expected] of [
        [undefined, undefined, "high"],
        [true, undefined, "high"],
        [true, "low", "low"],
        [false, undefined, "medium"],
      ] as const) {
        const turn = yield* buildCodexTurnStartParams({
          nativeThreadId: "test",
          codexInput: [{ type: "text", text: "Hello" }],
          runtimePolicy: { runtimeMode: "full-access", interactionMode: "default", cwd: null },
          modelSelection: {
            instanceId: ProviderInstanceId.make("codex"),
            model: astra,
            ...(explicit ? { options: [{ id: "reasoningEffort", value: explicit }] } : {}),
          },
          models:
            catalog === undefined
              ? []
              : [
                  {
                    slug: astra,
                    name: "Astra",
                    isCustom: false,
                    capabilities: capabilities(astra, catalog),
                  },
                ],
        });
        assert.equal(turn.effort, expected);
        assert.equal(turn.collaborationMode?.settings.reasoning_effort, expected);
      }
    }),
);
