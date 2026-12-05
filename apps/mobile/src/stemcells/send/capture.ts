// The send's launch from the composer (`launch.ts`): the draft's words and pictures as Send is
// pressed, and, on the UI thread before the composer clears, where the probes stand on screen.
import { measure, runOnUI } from "react-native-reanimated";

import { getComposerDraftSnapshot } from "../upstream/sendFlight";
import { shownWords } from "../upstream/sentWords";
import { endLaunch, hasLayer, launch, type TypedLook, untilStood } from "./launch";
import { editorProbe, hideField, trayProbe } from "./probes";
import { FLIGHT_FROM } from "./targets";

/** How long the send waits for its ghost to stand on the words before it goes without one (ms). */
const STAND = 120;

/** A launched send: settle `ready` before sending, and `cancel` if the send doesn't go. */
export interface Launched {
  readonly ready: Promise<void>;
  readonly cancel: () => void;
}

export function launchFromComposer(input: {
  readonly threadKey: string;
  readonly draftKey: string;
  /** Sent from a new chat, whose composer becomes its chat's as the draft hands over. */
  readonly opensChat: boolean;
  readonly look: TypedLook;
}): Launched | null {
  if (!hasLayer(input.threadKey)) return null;
  const draft = getComposerDraftSnapshot(input.draftKey);
  // A picture in the draft's words is one of its pictures: it flies as one.
  const text = shownWords(draft.text);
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
  if (text === "" && pictures.length === 0) return null;
  const fields = input.opensChat ? [input.draftKey, input.threadKey] : [input.draftKey];
  const editor = text === "" ? null : editorProbe(input.draftKey);
  const { id } = launch({
    threadKey: input.threadKey,
    draftKey: input.draftKey,
    fields,
    text,
    look: text === "" ? null : input.look,
    editor:
      editor === null || editor.size.width === 0
        ? null
        : { ...editor.size, inset: editor.inset, caret: editor.caret },
    pictures,
  });
  const words = editor?.ref ?? null;
  const inset = editor?.inset ?? 0;
  const centered = editor?.centered ?? false;
  const tiles = pictures.map((picture) => {
    const tray = trayProbe(picture.key);
    return tray === null
      ? null
      : {
          ref: tray.ref,
          x: tray.inset.x + tray.ids.indexOf(picture.key) * (tray.size + tray.gap),
          y: tray.inset.y,
          size: tray.size,
        };
  });
  const line = input.look.lineHeight;
  const from = FLIGHT_FROM;
  const key = String(id);
  runOnUI(() => {
    "worklet";
    const field = words === null ? null : measure(words);
    const shown = tiles.map((tile) => {
      const row = tile === null ? null : measure(tile.ref);
      return tile === null || row === null
        ? null
        : { x: row.pageX + tile.x, y: row.pageY + tile.y, width: tile.size, height: tile.size };
    });
    from.value = {
      ...from.value,
      [key]: {
        words:
          field === null
            ? null
            : {
                x: field.pageX,
                y: field.pageY + (centered ? (field.height - line) / 2 : inset),
                width: field.width,
                height: line,
              },
        seen:
          field === null
            ? null
            : { x: field.pageX, y: field.pageY, width: field.width, height: field.height },
        // Each picture leaves from its tile, or none leaves: the ghosts keep the message's order.
        pictures: shown.every((box) => box !== null) ? shown : [],
      },
    };
  })();
  const cancel = () => {
    hideField(fields, id, false);
    endLaunch(id);
  };
  // The field hides only once the ghost stands on it, and before the send clears it: no frame
  // shows the words gone, or the placeholder under them.
  const ready = untilStood(id, STAND).then((stood) => {
    if (stood) hideField(fields, id, true);
    else cancel();
  });
  return { ready, cancel };
}
