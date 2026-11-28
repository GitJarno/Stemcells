// Aski over a new chat's headline (`ascii/AsciiScene.tsx`): a gold koi in its pond, where what you
// write falls in and becomes a Cell, or by a fire for a casual chat, where it rises as sparks. Where the pond can't be drawn, Aski stands as on the Mac
// (`apps/web/src/stemcells/aski/AskiStanding.tsx`). T3's draft hands control here
// (`features/threads/NewTaskDraftScreen.tsx`, `stemcells/seams.md`).

import { useState } from "react";
import { Platform, View } from "react-native";
import { useResolveClassNames } from "uniwind";

import { AsciiScene } from "../ascii/AsciiScene";
import { AskiFigure } from "./AskiFigure";

export function AskiStanding() {
  const [pond, setPond] = useState(true);
  const ink = useResolveClassNames("text-foreground").color;
  // The chat's own ground, which Android draws in the thread's canvas (`ThreadScreenHost.tsx`).
  const ground = useResolveClassNames(
    Platform.OS === "android" ? "bg-thread-canvas" : "bg-screen",
  ).backgroundColor;
  if (pond) return <AsciiScene onFailed={() => setPond(false)} />;
  return (
    <View className="mb-5 items-center">
      <AskiFigure height={72} ink={ink} ground={ground} />
    </View>
  );
}
