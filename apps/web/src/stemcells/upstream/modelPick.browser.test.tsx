import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { useState } from "react";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { render } from "../../../test/render";
import { deriveProviderInstanceEntries } from "../../providerInstances";
import { ProviderModelPicker } from "./substitutes/ProviderModelPicker";

function provider(instanceId: string, driver: string, displayName?: string) {
  return {
    instanceId: ProviderInstanceId.make(instanceId),
    driver: ProviderDriverKind.make(driver),
    ...(displayName ? { displayName } : {}),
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

function Picker(props: {
  readonly instanceId: ProviderInstanceId;
  readonly initial: string;
  readonly entries: ReturnType<typeof deriveProviderInstanceEntries>;
  readonly options: ReadonlyMap<
    ProviderInstanceId,
    ReadonlyArray<{ slug: string; name: string; isDefault?: boolean; isLegacy?: boolean }>
  >;
  readonly picks: string[];
  readonly onAddProvider?: () => void;
}) {
  const [model, setModel] = useState(props.initial);
  return (
    <ProviderModelPicker
      environmentId={null}
      activeInstanceId={props.instanceId}
      model={model}
      lockedProvider={null}
      instanceEntries={props.entries}
      modelOptionsByInstance={props.options}
      triggerAriaLabel="Choose model"
      {...(props.onAddProvider ? { onAddProvider: props.onAddProvider } : {})}
      onInstanceModelChange={(_, selected) => {
        props.picks.push(selected);
        setModel(selected);
      }}
      effortColumn={null}
    />
  );
}

// The pick as the composer docks it: a family stands for its newest model, effort baked into
// names is a tuner, the popup stays open for effort after a pick, and search reaches an older
// model by its version.
it("picks a family, then its baked-in level, and finds an older one by search", async () => {
  const instanceId = ProviderInstanceId.make("antigravity");
  const entries = deriveProviderInstanceEntries([provider("antigravity", "antigravity")]);
  const options = new Map([
    [
      instanceId,
      [
        { slug: "gemini-4-carbon", name: "Gemini 4 Carbon" },
        { slug: "gemini-3.8-flash-high", name: "Gemini 3.8 Flash (High)", isDefault: true },
        { slug: "gemini-3.8-flash-low", name: "Gemini 3.8 Flash (Low)" },
        { slug: "gemini-3.6-flash-high", name: "Gemini 3.6 Flash (High)", isLegacy: true },
      ],
    ],
  ]);
  const picks: string[] = [];

  await using _screen = await render(
    <Picker
      instanceId={instanceId}
      initial="gemini-4-carbon"
      entries={entries}
      options={options}
      picks={picks}
    />,
    { router: false }, // no routes involved
  );
  await userEvent.click(page.getByRole("button", { name: "Choose model" }));
  await expect.element(page.getByRole("button", { name: "Carbon, Antigravity" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Flash 3\.6/ })).not.toBeInTheDocument();
  await expect.element(page.getByRole("slider", { name: "Effort" })).not.toBeInTheDocument();

  await userEvent.click(page.getByRole("button", { name: "Flash, Antigravity" }));
  const effort = page.getByRole("slider", { name: "Effort" });
  await expect.element(effort).toHaveFocus();
  await expect.element(effort).toHaveAttribute("aria-valuetext", "High");
  await userEvent.click(page.getByText("Low", { exact: true }));
  await expect.element(effort).toHaveAttribute("aria-valuetext", "Low");
  expect(picks).toEqual(["gemini-3.8-flash-high", "gemini-3.8-flash-low"]);

  // The search is the popup's first focus; Enter picks its first find.
  (page.getByRole("textbox", { name: "Find a model" }).element() as HTMLInputElement).focus();
  await userEvent.keyboard("3.6");
  await expect.element(page.getByRole("button", { name: "Flash 3.6, Antigravity" })).toBeVisible();
  await userEvent.keyboard("{Enter}");
  expect(picks.at(-1)).toBe("gemini-3.6-flash-high");
});

// A line whose names can't all fit equal segments folds: as many as fit, whole, the lit one among
// them, and a "+N" whose menu holds the rest; a line that fits keeps every family. Only two lines
// of one kind of agent carry their names.
it("keeps every model's name whole, folding a long line behind a +N", async () => {
  const antigravity = ProviderInstanceId.make("antigravity");
  const entries = deriveProviderInstanceEntries([
    provider("antigravity", "antigravity"),
    provider("claudeAgent", "claudeAgent"),
    provider("claude_work", "claudeAgent", "Claude Work"),
  ]);
  const families = [
    "Neon",
    "Carbon",
    "Argon",
    "Krypton",
    "Xenon",
    "Radon",
    "Helium",
    "Lithium",
    "Boron",
    "Cobalt",
    "Flash",
  ];
  const claude = [
    { slug: "claude-opus-5-5", name: "Claude Opus 5.5" },
    { slug: "claude-sonnet-5-5", name: "Claude Sonnet 5.5" },
  ];
  const options = new Map([
    [
      antigravity,
      families.map((family) => ({
        slug: `gemini-4-${family.toLowerCase()}`,
        name: `Gemini 4 ${family}`,
      })),
    ],
    [ProviderInstanceId.make("claudeAgent"), claude],
    [ProviderInstanceId.make("claude_work"), claude],
  ]);
  const picks: string[] = [];

  await using _screen = await render(
    <Picker
      instanceId={antigravity}
      initial="gemini-4-cobalt"
      entries={entries}
      options={options}
      picks={picks}
    />,
    { router: false }, // no routes involved
  );
  await userEvent.click(page.getByRole("button", { name: "Choose model" }));
  await expect.element(page.getByRole("button", { name: "Cobalt, Antigravity" })).toBeVisible();
  await expect.poll(() => document.getAnimations().length).toBe(0);
  const popup = document.querySelector("[data-model-picker-content]")!.getBoundingClientRect();
  expect(popup.right).toBeLessThanOrEqual(window.innerWidth);
  const line = (name: string) =>
    page.getByRole("group", { name, exact: true }).element() as HTMLElement;
  const segmentsOf = (group: HTMLElement) => [
    ...group.querySelectorAll<HTMLElement>("[data-pick-model][aria-pressed]"),
  ];

  const long = segmentsOf(line("Antigravity"));
  expect(long.length).toBeGreaterThan(1);
  expect(long.length).toBeLessThan(families.length);
  for (const word of line("Antigravity").querySelectorAll<HTMLElement>("[data-pick-word]")) {
    expect(word.scrollWidth, word.textContent ?? "").toBeLessThanOrEqual(word.clientWidth);
  }
  expect(Math.max(...long.map((segment) => segment.offsetWidth))).toBeLessThanOrEqual(
    Math.min(...long.map((segment) => segment.offsetWidth)) + 1,
  );
  const more = page.getByRole("button", {
    name: `${families.length - long.length} more Antigravity models`,
  });
  await expect.element(more).toBeVisible();
  expect(more.element().getBoundingClientRect().right).toBeLessThanOrEqual(popup.right);

  await userEvent.click(more);
  await userEvent.click(page.getByRole("menuitem", { name: "Flash" }));
  expect(picks.at(-1)).toBe("gemini-4-flash");
  await expect.element(page.getByRole("button", { name: "Flash, Antigravity" })).toBeVisible();

  const fits = segmentsOf(line("Claude"));
  expect(fits).toHaveLength(2);
  expect(Math.abs(fits[0]!.offsetWidth - fits[1]!.offsetWidth)).toBeLessThanOrEqual(1);
  expect(line("Claude").querySelector('[aria-label$="more Claude models"]')).toBeNull();

  await expect.element(page.getByText("Claude Work", { exact: true })).toBeVisible();
  await expect.element(page.getByText("Claude", { exact: true })).toBeVisible();
  await expect.element(page.getByText("Antigravity", { exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Add provider" })).not.toBeInTheDocument();
});

it("offers Add provider when upstream passes it, closing the popup before running it", async () => {
  const claude = ProviderInstanceId.make("claudeAgent");
  const entries = deriveProviderInstanceEntries([provider("claudeAgent", "claudeAgent")]);
  const options = new Map([[claude, [{ slug: "claude-opus-5-5", name: "Claude Opus 5.5" }]]]);
  let added = 0;

  await using _screen = await render(
    <Picker
      instanceId={claude}
      initial="claude-opus-5-5"
      entries={entries}
      options={options}
      picks={[]}
      onAddProvider={() => {
        added += 1;
      }}
    />,
    { router: false },
  );
  await userEvent.click(page.getByRole("button", { name: "Choose model" }));
  const add = page.getByRole("button", { name: "Add provider" });
  await expect.element(add).toBeVisible();
  await userEvent.click(add);
  expect(added).toBe(1);
  await expect.element(add).not.toBeInTheDocument();
});
