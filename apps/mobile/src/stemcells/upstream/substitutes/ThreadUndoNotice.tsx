// Replaces `features/home/ThreadUndoNotice.tsx` (`substitutes.cjs`): T3's bottom slot, its undo or
// else its machine-load pill, stands over the stages' pill at the foot (`home/StagePill.tsx`) and
// the disk's cards (`disk/DiskPlate.tsx`), and gives way to the home's own undo line in its place
// (`line/UndoLine.tsx`). A Sleep or a Snooze shows no undo (`thread-undo-notice.ts`).
import { StyleSheet, View } from "react-native";

import * as Upstream from "../../../features/home/ThreadUndoNotice";
import { useFootRoom, useNoticeLift } from "../../home/state";
import { useTakeBack } from "../../line/takeBack";

export * from "../../../features/home/ThreadUndoNotice";

export function ThreadUndoNotice(
  props: Parameters<typeof Upstream.ThreadUndoNotice>[0],
): ReturnType<typeof Upstream.ThreadUndoNotice> {
  const lift = useNoticeLift() + useFootRoom();
  const ourLine = useTakeBack() !== null;
  return (
    // One view either way, so the notice doesn't mount again as the pill comes and goes.
    <View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { zIndex: 100, transform: [{ translateY: -lift }] }]}
    >
      <Upstream.ThreadUndoNotice {...props} visible={props.visible && !ourLine} />
    </View>
  );
}
