// A page of the home that isn't T3's list: a stage with no Cells in it (`line/LineHome.tsx`), and
// on Input after a clearing, a short fact under its line. Its top rests where T3's list's does on
// iOS, under its stage's top (`StagePill.tsx`).

import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "../upstream/cells";
import { useHomeSidebar, useWorkspaceTabControls } from "../upstream/home";
import { NativeScrollViewMarker } from "../upstream/substitutes/NativeScrollViewMarker";
import { StageTop } from "./StagePill";

function HomePage(props: { readonly children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const workspace = useWorkspaceTabControls();
  const sidebar = useHomeSidebar();
  return (
    <View className={sidebar ? "flex-1 bg-drawer" : "flex-1 bg-screen"}>
      <NativeScrollViewMarker style={{ flex: 1 }}>
        <ScrollView
          // UIKit adds no inset to a stage's list (the marker's substitute): the foot holds the
          // safe area itself, as T3's list's does.
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 24, workspace?.bottomClearance ?? 0),
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <StageTop />
          {props.children}
        </ScrollView>
      </NativeScrollViewMarker>
    </View>
  );
}

export function EmptyTab(props: { readonly words: string; readonly fact?: string }) {
  return (
    <HomePage>
      <AppText className="mt-8 text-center text-base text-foreground-muted">{props.words}</AppText>
      {props.fact === undefined ? null : (
        <AppText className="mx-8 mt-3 text-center text-sm text-foreground-muted">
          {props.fact}
        </AppText>
      )}
    </HomePage>
  );
}
