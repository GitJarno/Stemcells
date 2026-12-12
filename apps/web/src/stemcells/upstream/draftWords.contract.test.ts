/**
 * What the words rely on to set up a draft through upstream: the hero moves a draft as
 * `moveDraft` does, the store keeps a model where `restoreDraftModelState` restores it, send
 * reads the prompt when it sends, the controls carry the attributes the words find them by, the
 * readout fits where the model picker is, and a spawn finds the draft's headline.
 */
import { describe, expect, it } from "vite-plus/test";

import chatView from "../../components/ChatView.tsx?raw";
import chatComposer from "../../components/chat/ChatComposer.tsx?raw";
import composerControlsBar from "../../components/chat/ComposerControlsBar.tsx?raw";
import footerControls from "../../components/chat/ComposerFooterControls.tsx?raw";
import draftHeroHeadline from "../../components/chat/DraftHeroHeadline.tsx?raw";
import providerModelPicker from "../../components/chat/ProviderModelPicker.tsx?raw";
import controlsMeasurement from "../../components/chat/restingComposerControlsMeasurement.ts?raw";
import composerSend from "../../components/chat/useComposerSend.ts?raw";
import composerDraftStore from "../../composerDraftStore.ts?raw";
import moveDraftToProject from "../../lib/moveDraftToProject.ts?raw";
import { draftHeroBox } from "./words";

/** The source of the function or const named `name`. */
function body(source: string, name: string): string {
  const match = new RegExp(`\\n( *)(?:export )?(?:const|function) ${name}\\b`).exec(source);
  expect(match, name).not.toBeNull();
  const start = match!.index + match![0].length;
  // It ends at the first closing brace at its own indent.
  const end = source.slice(start).search(new RegExp(`\\n${match![1]}\\}`));
  return source.slice(match!.index, end < 0 ? undefined : start + end);
}

describe("the words' contracts with upstream's drafts", () => {
  it("the hero moves a draft with writing as moveDraft does", () => {
    expect(body(draftHeroHeadline, "selectProject")).toContain(
      "if (!moveDraftToProject(draftId, project)) {",
    );
    const move = body(moveDraftToProject, "moveDraftToProject");
    expect(move).toContain("!composerDraftHasUserContent(store.getComposerDraft(draftId))");
    expect(move).toMatch(
      /store\.setLogicalProjectDraftThreadId\([\s\S]*?projectRef,\s*draftId,\s*\);/,
    );
    // The workspace and model a moved draft takes are upstream's own, which moveDraft takes too.
    expect(move).toContain(
      "const current = { envMode: session.envMode, startFromOrigin: session.startFromOrigin };",
    );
    expect(move).toMatch(
      /trackPendingWorkspaceDefault\(\s*draftId,\s*projectRef,\s*current,\s*retargetDraftWorkspace\(session, projectRef, AbortSignal\.timeout\(5_000\)\)/,
    );
    expect(move).toContain("seedDraftModelSelection(draftId, projectRef);");
  });

  it("the store keeps a draft's model in the fields the words put back", () => {
    expect(composerDraftStore).toMatch(
      /export interface ComposerThreadDraftState \{[\s\S]*?modelSelectionByProvider: Partial<Record<ProviderInstanceId, ModelSelection>>;\s*activeProvider: ProviderInstanceId \| null;\s*modelSelectionExplicit\?: boolean;/,
    );
    expect(composerDraftStore).toContain("export function resolveComposerDraftKey(");
    expect(composerDraftStore).toMatch(
      /explicit\?: boolean;[\s\S]{0,300}replaceOptions\?: boolean;/,
    );
  });

  it("upstream's send reads the prompt as it sends, after the composer handed it on", () => {
    // The words make the text what is sent inside the composer's `onSend`,
    // which ChatView's send (`useComposerSend`) reads from `promptRef` only then.
    expect(chatComposer).toMatch(
      /onSend: \(sendEvent\) => \{\s*providerInputRejectedRef\.current = false;\s*onSend\(/,
    );
    const send = body(composerSend, "onSend");
    expect(send).toContain(
      "let promptAtSend = detachedOverride ? detachedOverride.prompt : promptRef.current;",
    );
    expect(send.indexOf(": promptRef.current;")).toBeLessThan(send.indexOf("await "));
    expect(send.indexOf("composerRef.current?.getSendContext()")).toBeLessThan(
      send.indexOf("await "),
    );
  });

  it("the controls the words fly to carry the attributes they're found by", () => {
    expect(draftHeroHeadline).toContain('data-draft-project-trigger=""');
    expect(providerModelPicker).toContain('data-chat-provider-model-picker="true"');
    expect(providerModelPicker).toContain('"data-chat-provider-model-picker-label": "true",');
    expect(providerModelPicker).toContain("<span {...triggerTextProps}>{triggerText}</span>");
    // The words find effort by "composer.effort" as a word, on the model picker that now holds
    // it; it can carry "composer.mode" too.
    expect(composerControlsBar).toMatch(
      /triggerShortcuts=\{\s*pickerOwnsModeShortcut \? "composer\.effort composer\.mode" : "composer\.effort"\s*\}/,
    );
    expect(providerModelPicker).toContain("data-composer-shortcut={props.triggerShortcuts}");
    expect(chatView).toContain('data-chat-composer-stack="true"');
  });

  it("fits the readout where the composer's model picker is, by its label", () => {
    // The readout takes the picker's place (`substitutes/ProviderModelPicker.tsx`)
    // with a value other than "true", so the flights never land on it.
    expect(composerControlsBar).toMatch(
      /<ComposerModelPicker\s+environmentId=\{environmentId\}[^>]{0,80}?\s+compact=\{false\}\s+isComposerOwned\b/,
    );
    expect(footerControls).toContain(
      'import { ProviderModelPicker } from "./ProviderModelPicker";',
    );
    expect(footerControls).toMatch(/<ProviderModelPicker\s+\{\.\.\.pickerProps\}/);
    expect(controlsMeasurement).toContain(
      'controls.querySelector<HTMLElement>("[data-chat-provider-model-picker]")',
    );
    expect(controlsMeasurement).toContain(
      "picker.querySelector<HTMLElement>('[data-chat-provider-model-picker-label=\"true\"]')",
    );
    // What the label hides, up to a max width of its own (none on the readout's).
    expect(controlsMeasurement).toMatch(
      /Math\.max\(\s*0,\s*Math\.min\(\s*label\.scrollWidth,[\s\S]{0,120}\) - label\.clientWidth,/,
    );
    expect(controlsMeasurement).toContain("getComputedStyle(picker).minWidth");
    // The row it asks about is its host when it sits in the footer, and in
    // a host of its own when it rests (`rowHoldsWider`).
    expect(chatComposer).toContain("useRestingComposerControlsLayout(null, true)");
    expect(chatComposer).toContain('data-chat-composer-resting-controls="true"');
    // The controls beside it rest in blocks of their own, which it refits beside.
    expect(composerControlsBar).toContain("data-resting-block={def.id}");
  });

  it("finds the composer stack in the same overlay as the draft's scene", () => {
    expect(chatView).toMatch(
      /data-chat-composer-overlay="true"[^>]*>\s*<div\b[^>]*>\s*<div\s+data-chat-composer-stack="true"/,
    );
  });

  it("plays a spawn over the scene's headline or the one left in the stack", () => {
    const staged = { top: 180, width: 900, height: 24 };
    const fallback = { top: 600, width: 720, height: 40 };
    const overlay = {
      querySelector: (selector: string) =>
        selector === "[data-stemcells-stage-headline]"
          ? { getBoundingClientRect: () => staged }
          : null,
    };
    const stack = {
      querySelector: (selector: string) =>
        selector === ":scope > .bottom-full" ? { getBoundingClientRect: () => fallback } : null,
    };
    const editor = {
      closest: (selector: string) => {
        if (selector === '[data-chat-composer-overlay="true"]') return overlay;
        if (selector === '[data-chat-composer-stack="true"]') return stack;
        return null;
      },
    } as unknown as HTMLElement;
    expect(draftHeroBox(editor)).toBe(staged);
    overlay.querySelector = () => null;
    expect(draftHeroBox(editor)).toBe(fallback);
    fallback.height = 0;
    expect(draftHeroBox(editor)).toBeNull();
  });
});
