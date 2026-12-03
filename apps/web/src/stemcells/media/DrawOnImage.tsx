import { Dialog } from "@base-ui/react/dialog";
import { useRef, useState } from "react";

import {
  ImageAnnotationOverlay,
  ZoomableImage,
  composerFloatingLayerProps,
  isContextMenuOpen,
  keybindingCaptureProps,
  type EditedImage,
  type ImageAnnotationTarget,
} from "../upstream/media";

/**
 * Drawing, arrows and words on a picture the composer holds: upstream's tools over upstream's
 * fitted picture, on a surface over the viewer. Done keeps it in the composer's copy; Escape or
 * Cancel leaves the picture as it was. Rendered inside the viewer's dialog, which stands down.
 */
export function DrawOnImage(props: {
  target: ImageAnnotationTarget;
  /** The picture's URL now. */
  src: string;
  onSaved: (edited: EditedImage) => void;
  onClose: () => void;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const { target, onClose } = props;
  return (
    <Dialog.Root
      open
      onOpenChange={(open, details) => {
        if (open) return;
        // An open context menu has Escape first; a drawing on its way to the composer stays.
        if (saving || (details.reason === "escape-key" && isContextMenuOpen())) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Popup
          ref={popupRef}
          {...composerFloatingLayerProps}
          {...keybindingCaptureProps}
          data-stemcells-draw=""
          initialFocus={popupRef}
          finalFocus={false}
        >
          <Dialog.Title className="sr-only">Draw on {target.name}</Dialog.Title>
          <ZoomableImage
            src={props.src}
            name={target.name}
            mimeType={target.mimeType}
            onError={onClose}
            overlay={
              <ImageAnnotationOverlay
                target={target}
                onStatusChange={(status) => setSaving(status.saving)}
                onSaved={props.onSaved}
                onExit={onClose}
              />
            }
          />
          <Dialog.Close data-stemcells-draw-cancel="" disabled={saving}>
            Cancel
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
