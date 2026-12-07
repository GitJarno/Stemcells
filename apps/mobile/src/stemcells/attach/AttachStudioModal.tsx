// Full-screen modal host for Add to Chat's Camera Studio and Recents Photo Markup.
// Lives beside AttachCard so presenting it never races UIKit's FormSheet dismissal or legacy
// UIImagePickerController popover bugs on regular-width layouts.

import type { ImagePickerAsset } from "expo-image-picker";
import { useState } from "react";
import { Modal } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { CameraStudio } from "./CameraStudio";
import { ImageMarkup } from "./markup/ImageMarkup";

export type StudioSession =
  | { readonly kind: "camera" }
  | {
      readonly kind: "markup";
      /** All picked assets in pick order; images are marked up in turn while videos pass through untouched. */
      readonly assets: readonly ImagePickerAsset[];
    };

export function AttachStudioModal(props: {
  readonly session: StudioSession | null;
  readonly onClose: () => void;
  readonly onComplete: (assets: readonly ImagePickerAsset[]) => Promise<void> | void;
  readonly onOpenLibrary?: () => void;
}) {
  return (
    <Modal
      visible={props.session !== null}
      animationType="fade"
      presentationStyle="overFullScreen"
      statusBarTranslucent
      supportedOrientations={[
        "portrait",
        "portrait-upside-down",
        "landscape",
        "landscape-left",
        "landscape-right",
      ]}
      onRequestClose={props.onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        {props.session?.kind === "camera" ? (
          <CameraStudio
            onClose={props.onClose}
            onComplete={(asset) => props.onComplete([asset])}
            onOpenLibrary={props.onOpenLibrary}
          />
        ) : props.session?.kind === "markup" ? (
          <MarkupBatch
            assets={props.session.assets}
            onClose={props.onClose}
            onComplete={props.onComplete}
          />
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

/** Steps through every picked photo in order while preserving any picked videos untouched. */
function MarkupBatch(props: {
  readonly assets: readonly ImagePickerAsset[];
  readonly onClose: () => void;
  readonly onComplete: (assets: readonly ImagePickerAsset[]) => Promise<void> | void;
}) {
  const imageIndices = props.assets.flatMap((asset, index) =>
    asset.type === "image" ? [index] : [],
  );
  const [step, setStep] = useState(0);
  const [edited, setEdited] = useState<Readonly<Record<number, ImagePickerAsset>>>({});

  const assetIndex = imageIndices[step];
  const current = assetIndex === undefined ? undefined : props.assets[assetIndex];
  if (current === undefined || assetIndex === undefined) {
    return null;
  }

  const totalImages = imageIndices.length;
  const isLast = step >= totalImages - 1;
  const totalCount = props.assets.length;
  const confirmLabel = isLast ? (totalCount > 1 ? `Add ${totalCount}` : "Add") : "Next";
  const stepLabel = totalImages > 1 ? `Photo ${step + 1} of ${totalImages}` : undefined;

  return (
    <ImageMarkup
      key={`${assetIndex}:${current.uri}`}
      source={{
        uri: current.uri,
        width: current.width,
        height: current.height,
        fileName: current.fileName ?? undefined,
      }}
      backLabel={step === 0 ? "Cancel" : "Back"}
      confirmLabel={confirmLabel}
      stepLabel={stepLabel}
      onBack={() => {
        if (step === 0) props.onClose();
        else setStep((index) => Math.max(0, index - 1));
      }}
      onConfirm={async (result) => {
        const nextEdited = { ...edited, [assetIndex]: result };
        if (!isLast) {
          setEdited(nextEdited);
          setStep((index) => index + 1);
          return;
        }
        const finalAssets = props.assets.map((asset, index) => nextEdited[index] ?? asset);
        await props.onComplete(finalAssets);
      }}
    />
  );
}
