import { RegistryContext } from "@effect/atom-react";
import {
  DEFAULT_SERVER_SETTINGS,
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  type ServerSettings,
  type ServerSettingsPatch,
} from "@t3tools/contracts";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

// The environment's settings, where its favorites live, and the patches the pick saves to them.
const state = vi.hoisted(() => ({
  settings: null as unknown as Atom.Writable<ServerSettings | null>,
  save: (_patch: ServerSettingsPatch): unknown => undefined,
}));

vi.mock(import("~/state/server"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    serverEnvironment: {
      ...actual.serverEnvironment,
      settingsValueAtom: (() => state.settings) as never,
    },
  };
});
vi.mock(import("~/state/use-atom-command"), async (original) => ({
  ...(await original()),
  useAtomCommand: (() => (value: { input: { patch: ServerSettingsPatch } }) =>
    Promise.resolve(state.save(value.input.patch))) as never,
}));

import { render } from "../../../test/render";
import { deriveProviderInstanceEntries } from "../../providerInstances";
import { ProviderModelPicker } from "./substitutes/ProviderModelPicker";

const environmentId = EnvironmentId.make("primary");
const claude = ProviderInstanceId.make("claudeAgent");
const codex = ProviderInstanceId.make("codex");

function provider(instanceId: ProviderInstanceId) {
  return {
    instanceId,
    driver: ProviderDriverKind.make(instanceId),
    enabled: true,
    installed: true,
    version: null,
    status: "ready" as const,
    auth: { status: "authenticated" as const },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
  };
}
const entries = deriveProviderInstanceEntries([provider(claude), provider(codex)]);
const options = new Map([
  [
    claude,
    [
      { slug: "claude-opus-5-5", name: "Claude Opus 5.5" },
      { slug: "claude-sonnet-5-5", name: "Claude Sonnet 5.5" },
    ],
  ],
  [
    codex,
    [
      { slug: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
      { slug: "gpt-6-luna", name: "GPT-6 Luna" },
    ],
  ],
]);

function Picker(props: { readonly picks: string[] }) {
  const [selection, setSelection] = useState({ instanceId: claude, model: "claude-opus-5-5" });
  return (
    <ProviderModelPicker
      environmentId={environmentId}
      activeInstanceId={selection.instanceId}
      model={selection.model}
      lockedProvider={null}
      instanceEntries={entries}
      modelOptionsByInstance={options}
      triggerAriaLabel="Choose model"
      onInstanceModelChange={(instanceId, model) => {
        props.picks.push(`${instanceId}/${model}`);
        setSelection({ instanceId, model });
      }}
      effortColumn={null}
    />
  );
}

async function openPick(favorites: ServerSettings["favorites"]) {
  const registry = AtomRegistry.make();
  state.settings = Atom.make<ServerSettings | null>({
    ...DEFAULT_SERVER_SETTINGS,
    favorites,
    providerModelPreferences: {},
  });
  const patches: ServerSettingsPatch[] = [];
  // The server applies each patch and the settings stream brings it back.
  state.save = (patch) => {
    patches.push(patch);
    const next = applyServerSettingsPatch(registry.get(state.settings)!, patch);
    registry.set(state.settings, next);
    return AsyncResult.success(next);
  };
  const picks: string[] = [];
  const screen = await render(
    <RegistryContext.Provider value={registry}>
      <Picker picks={picks} />
    </RegistryContext.Provider>,
    { router: false }, // no routes involved
  );
  await userEvent.click(page.getByRole("button", { name: "Choose model" }));
  await expect.element(page.getByRole("button", { name: "Opus, Claude" })).toBeVisible();
  return { screen, patches, picks, [Symbol.asyncDispose]: () => screen[Symbol.asyncDispose]() };
}

it("draws no Favorites line while nothing is starred", async () => {
  await using _pick = await openPick([]);
  await expect.element(page.getByRole("button", { name: "Star Opus 5.5" })).toBeVisible();
  await expect.element(page.getByRole("group", { name: "Favorites" })).not.toBeInTheDocument();
});

// The star in the Model section's caption stars the lit model, which joins the Favorites line
// after the ones starred before it; a favorite's chip picks its model on its own agent.
it("stars the lit model, and picks a model from the Favorites line", async () => {
  await using pick = await openPick([{ provider: codex, model: "gpt-6.1-sol" }]);
  const favorites = page.getByRole("group", { name: "Favorites" });
  await expect.element(favorites.getByRole("button", { name: "Sol 6.1, Codex" })).toBeVisible();
  await expect
    .element(favorites.getByRole("button", { name: "Sol 6.1, Codex" }))
    .toHaveAttribute("aria-pressed", "false");

  await userEvent.click(page.getByRole("button", { name: "Star Opus 5.5" }));
  expect(pick.patches).toEqual([
    { setModelFavorites: [{ provider: claude, model: "claude-opus-5-5", favorite: true }] },
  ]);
  await expect.element(page.getByRole("button", { name: "Unstar Opus 5.5" })).toBeVisible();
  const lit = favorites.getByRole("button", { name: "Opus 5.5, Claude" });
  await expect.element(lit).toHaveAttribute("aria-pressed", "true");
  expect(
    [...favorites.element().querySelectorAll("[data-pick-word]")].map((word) => word.textContent),
  ).toEqual(["Sol 6.1 · Codex", "Opus 5.5 · Claude"]);

  await userEvent.click(favorites.getByRole("button", { name: "Sol 6.1, Codex" }));
  expect(pick.picks).toEqual(["codex/gpt-6.1-sol"]);
});
