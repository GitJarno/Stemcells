import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

vi.mock("react-native-reanimated", () => ({
  makeMutable: (value: unknown) => ({ value }),
  measure: () => null,
  runOnUI: (work: () => void) => work,
  useAnimatedRef: () => ({}),
}));
vi.mock("../upstream/sendFlight", () => ({
  getComposerDraftSnapshot: () => ({ text: "Tidy the footer links", attachments: [] }),
}));

const { launchFromComposer } = await import("./capture");
const { endLaunch, holdLayer, launchesNow, stood } = await import("./launch");
const { useFieldHidden } = await import("./probes");

const LOOK = { fontSize: 16, lineHeight: 22, fontFamily: undefined };

/** The composer's field as it shows for a draft: unseen while a ghost stands on it. */
function Field(props: { readonly draftKey: string }) {
  return <i data-key={props.draftKey} data-hidden={String(useFieldHidden(props.draftKey))} />;
}

function fields(...draftKeys: ReadonlyArray<string>) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(draftKeys.map((key) => <Field key={key} draftKey={key} />)));
  return (key: string) =>
    host.querySelector(`[data-key="${key}"]`)?.getAttribute("data-hidden") === "true";
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  for (const made of launchesNow()) endLaunch(made.id);
  document.body.replaceChildren();
});

it("from a new chat, keeps the field unseen in the chat it opens as the draft hands over", async () => {
  const letGo = holdLayer("env:chat");
  const hidden = fields("draft", "env:chat");
  const launched = launchFromComposer({
    threadKey: "env:chat",
    draftKey: "draft",
    opensChat: true,
    look: LOOK,
  });
  stood(launchesNow().at(-1)!.id);
  await act(() => launched!.ready);
  expect(hidden("draft")).toBe(true);
  expect(hidden("env:chat")).toBe(true);

  act(() => launched!.cancel());
  expect(hidden("draft")).toBe(false);
  expect(hidden("env:chat")).toBe(false);
  letGo();
});

it("in a chat, keeps only its own field unseen", async () => {
  const letGo = holdLayer("env:chat");
  const hidden = fields("env:chat", "env:chat:edit");
  const launched = launchFromComposer({
    threadKey: "env:chat",
    draftKey: "env:chat:edit",
    opensChat: false,
    look: LOOK,
  });
  stood(launchesNow().at(-1)!.id);
  await act(() => launched!.ready);
  expect(hidden("env:chat:edit")).toBe(true);
  expect(hidden("env:chat")).toBe(false);
  act(() => launched!.cancel());
  letGo();
});
