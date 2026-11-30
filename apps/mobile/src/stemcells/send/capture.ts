// The send's launch from the composer (`launch.ts`): the draft's words and pictures as Send is
// pressed, and, on the UI thread before the composer clears, where the probes stand on screen.
import { measure, runOnUI } from "react-native-reanimated";

import { getComposerDraftSnapshot } from "../upstream/sendFlight";
import { launch, type TypedLook } from "./launch";
import { editorProbe, trayProbe } from "./probes";
import { FLIGHT_FROM } from "./targets";

/** Where the editor draws its first line inside its frame, and the strip its first tile. */
const EDITOR_INSET = { x: 0, y: 8 };
const TRAY_INSET = { x: 14, y: 8 };
/** The strip's gap between tiles (`gap-2.5`). */
const TRAY_GAP = 10;

export function launchFromComposer(input: {
  readonly threadKey: string;
  readonly draftKey: string;
  readonly look: TypedLook;
}): void {
  const draft = getComposerDraftSnapshot(input.draftKey);
  const text = draft.text.trim();
  const pictures = draft.attachments.flatMap((attachment) =>
    attachment.type === "image"
      ? [
          {
            key: attachment.id,
            uri:
              attachment.previewUri.startsWith("data:") && attachment.fileUri
                ? attachment.fileUri
                : attachment.previewUri,
          },
        ]
      : [],
  );
  if (text === "" && pictures.length === 0) return;
  const { id } = launch({
    threadKey: input.threadKey,
    draftKey: input.draftKey,
    text,
    look: text === "" ? null : input.look,
    pictures,
  });
  const editor = editorProbe(input.draftKey);
  const typed = text !== "";
  const tray = pictures.length === 0 ? null : trayProbe(pictures[0]!.key);
  const strip = tray?.ref ?? null;
  const size = tray?.size ?? 0;
  const places = pictures.map((picture) => Math.max(0, tray?.ids.indexOf(picture.key) ?? 0));
  const line = input.look.lineHeight;
  const from = FLIGHT_FROM;
  runOnUI(() => {
    "worklet";
    const words = editor === null ? null : measure(editor);
    const tiles = strip === null ? null : measure(strip);
    from.value = {
      id,
      field:
        words === null
          ? null
          : { x: words.pageX, y: words.pageY, width: words.width, height: words.height },
      words:
        words === null || !typed
          ? null
          : {
              x: words.pageX + EDITOR_INSET.x,
              y: words.pageY + EDITOR_INSET.y,
              width: words.width - 2 * EDITOR_INSET.x,
              height: line,
            },
      pictures:
        tiles === null
          ? []
          : places.map((at) => ({
              x: tiles.pageX + TRAY_INSET.x + at * (size + TRAY_GAP),
              y: tiles.pageY + TRAY_INSET.y,
              width: size,
              height: size,
            })),
    };
  })();
}
