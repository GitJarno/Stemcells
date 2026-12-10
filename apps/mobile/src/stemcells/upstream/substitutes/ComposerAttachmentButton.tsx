// Replaces `features/threads/ComposerAttachmentButton.tsx` (`substitutes.cjs`): T3's + opens
// Add to Chat (`attach/AttachCard.tsx`) in place of its menu. Since upstream always wraps its
// button in a Take Photo / Photo Library menu, on iOS (`hasLibrary`) we render the plain + button
// directly and open Add to Chat; a build without the photo library's module keeps T3's menu.
import { useState } from "react";
import { Alert, Pressable } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";

import * as Upstream from "../../../features/threads/ComposerAttachmentButton";
import { SymbolView } from "../attach";
import { AttachCard } from "../../attach/AttachCard";
import { AttachStudioModal, type StudioSession } from "../../attach/AttachStudioModal";
import { forgetCopies, hasLibrary } from "../../attach/library";
import { forgetMarkupCopies } from "../../attach/markup/imageOps";
import { pickingThese } from "../../attach/staged";

export * from "../../../features/threads/ComposerAttachmentButton";

/** The card opens by then even if the keyboard never says it left, ms: a + that never answers is worse. */
const KEYBOARD_GONE_BY = 600;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function ComposerAttachmentButton(
  props: Parameters<typeof Upstream.ComposerAttachmentButton>[0],
) {
  const [open, setOpen] = useState(false);
  const [studio, setStudio] = useState<StudioSession | null>(null);
  if (!hasLibrary) return <Upstream.ComposerAttachmentButton {...props} />;
  const pickLibrary = () => props.onPickMedia("library");
  return (
    <>
      <Pressable
        accessibilityLabel="Add attachment"
        accessibilityRole="button"
        accessibilityState={{ disabled: props.disabled }}
        className="size-[44px] shrink-0 items-center justify-center rounded-full active:opacity-70 disabled:opacity-50"
        disabled={props.disabled}
        onPress={async () => {
          // A keyboard still up, or still leaving, as the card rises covers its photos, so the
          // card waits until it's down. React Native's Keyboard.dismiss
          // blurs only its own TextInputs; T3's composer is a native view.
          await Promise.race([KeyboardController.dismiss(), wait(KEYBOARD_GONE_BY)]);
          setOpen(true);
        }}
      >
        <SymbolView
          name="plus"
          size={props.size === "large" ? 26 : 20}
          weight="regular"
          tintColorClassName="accent-icon"
          type="monochrome"
        />
      </Pressable>
      <AttachCard
        open={open}
        onClose={() => setOpen(false)}
        supportsFiles={props.supportsFiles}
        onPickMedia={pickLibrary}
        onPickFiles={props.onPickFiles}
        onOpenCamera={() => setStudio({ kind: "camera" })}
        onOpenMarkup={(assets) => setStudio({ kind: "markup", assets })}
      />
      <AttachStudioModal
        session={studio}
        onClose={() => {
          setStudio(null);
          void forgetCopies();
          void forgetMarkupCopies();
        }}
        onComplete={async (assets) => {
          setStudio(null);
          try {
            await pickingThese(assets, pickLibrary).finally(() => {
              void forgetCopies();
              void forgetMarkupCopies();
            });
          } catch (error: unknown) {
            Alert.alert("Couldn't add that", error instanceof Error ? error.message : "Try again.");
          }
        }}
        onOpenLibrary={() => {
          setStudio(null);
          void pickLibrary();
        }}
      />
    </>
  );
}
