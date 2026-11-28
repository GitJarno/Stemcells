// The search's round button beside the stages on the iPhone Duo (`footSearch.ts`): it opens T3's
// own search, whose field takes the bar's place until it shuts.

import * as Haptics from "expo-haptics";
import { Pressable } from "react-native";

import { SEARCH_CELLS } from "../../../../../stemcells/words/awake.ts";
import { GlassSurface, openSearch, SymbolView } from "../upstream/footSearch";
import { SEARCH_BUTTON } from "./footSearch";

export function SearchButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={SEARCH_CELLS}
      onPress={() => {
        void Haptics.selectionAsync();
        openSearch();
      }}
      hitSlop={6}
    >
      <GlassSurface
        className="items-center justify-center rounded-full"
        style={{ width: SEARCH_BUTTON, height: SEARCH_BUTTON }}
      >
        <SymbolView name="magnifyingglass" size={18} tintColorClassName="accent-foreground" />
      </GlassSurface>
    </Pressable>
  );
}
