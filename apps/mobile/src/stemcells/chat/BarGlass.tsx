// The bar's glass after a chat's title, drawn by the title row where it is ours (`header.ts`): the
// plan ring and the Code menu in one glass, as UIKit groups them, so they slide away with the
// capsule while the person reads back. The Code menu opens the bar's own rows (`code.ts`).

import { Pressable, StyleSheet, View } from "react-native";

import { PlanRing } from "../limits/PlanRing";
import { GlassSurface, SymbolView } from "../upstream/cells";
import { findAppBarMenuItem, Menu, menuActionsFromAppBarItems } from "../upstream/cellMenu";
import type { AppBarMenu } from "../upstream/threads";

/** A bar button's symbol as UIKit draws it in the bar (measured, iOS 27). */
const BAR_SYMBOL = 28;

export function BarGlass(props: {
  readonly threadId: string;
  readonly code: AppBarMenu | null;
  readonly ring: boolean;
  /** The glass's width and height, as the bar's own (`barGlass`). */
  readonly width: number;
  readonly height: number;
}) {
  const { code, height } = props;
  return (
    <View className="flex-row items-center justify-between" style={{ width: props.width, height }}>
      <GlassSurface
        chrome="none"
        tintColor={null}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: height / 2 }]}
      >
        {null}
      </GlassSurface>
      {props.ring ? (
        <View className="items-center justify-center" style={{ width: height, height }}>
          <PlanRing threadId={props.threadId} />
        </View>
      ) : null}
      {code === null ? null : (
        <Menu
          actions={menuActionsFromAppBarItems(code.items)}
          onPressAction={({ nativeEvent }) =>
            findAppBarMenuItem(code.items, nativeEvent.event)?.onPress()
          }
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={code.title}
            className="items-center justify-center"
            style={{ width: height, height }}
          >
            <SymbolView
              name={code.icon}
              size={BAR_SYMBOL}
              weight="medium"
              tintColorClassName="accent-foreground"
            />
          </Pressable>
        </Menu>
      )}
    </View>
  );
}
