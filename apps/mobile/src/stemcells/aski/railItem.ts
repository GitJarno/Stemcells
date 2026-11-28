// Aski's button as one of the Duo's side rail's own bar buttons. UIKit moves a screen's buttons
// at the rail's top as it likes (`railPlace.ts`), so only one placed beside New Cell in the
// header's list stands under it wherever that is (`railHost.ts`). A bar button is an image, a
// press and a menu: no view, so no dive through the pipe there. Pure.

import type { StackHeaderConfigProps } from "react-native-screens";

import type { RailImage } from "./railIcon";

export type HeaderItem = NonNullable<
  NonNullable<StackHeaderConfigProps["ios"]>["trailingItems"]
>[number];

/** T3's id for New Cell among a header's items, from its list's bar and its columns' alike. */
export const NEW_CELL = "workspace-compose";
const ASKI = "stemcells-aski";

export interface RailAski {
  readonly label: string;
  /** Aski's face or a Cell's, or the symbol that stands for where a press goes. */
  readonly face:
    | { readonly image: RailImage; readonly tinted: boolean }
    | { readonly symbol: string };
  readonly onPress: () => void;
  readonly actions: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly subtitle?: string;
    readonly image: string;
  }>;
  readonly onAction: (id: string) => void;
}

/** The bar button `aski` is. Pure. */
export function railItemOf(aski: RailAski): HeaderItem {
  const { face } = aski;
  return {
    type: "item",
    id: ASKI,
    identifier: ASKI,
    title: aski.label,
    icon:
      "symbol" in face
        ? { type: "sfSymbol", name: face.symbol }
        : face.tinted
          ? { type: "templateSource", templateSource: face.image }
          : { type: "imageSource", imageSource: face.image },
    onPress: aski.onPress,
    menu: {
      id: `${ASKI}:menu`,
      type: "menu",
      children: aski.actions.map((action) => ({
        id: `${ASKI}:${action.id}`,
        type: "menuItem" as const,
        itemType: "action" as const,
        title: action.title,
        subtitle: action.subtitle,
        icon: { type: "sfSymbol" as const, name: action.image },
        onPress: () => aski.onAction(action.id),
      })),
    },
    // The rail can't overflow: T3 folds what doesn't fit into one menu.
    visibilityPriority: "high",
  };
}

/**
 * `items` with `aski` right under New Cell, in New Cell's own group; null where New Cell isn't.
 * UIKit sets trailing items from the edge inward, which down a rail is from the top: the last in
 * the list stands highest, so the one under New Cell comes just before it. Pure.
 */
export function underNewCell(
  items: ReadonlyArray<HeaderItem>,
  aski: HeaderItem,
): HeaderItem[] | null {
  const at = items.findIndex((item) => item.type === "item" && item.id === NEW_CELL);
  return at < 0 ? null : [...items.slice(0, at), aski, ...items.slice(at)];
}
