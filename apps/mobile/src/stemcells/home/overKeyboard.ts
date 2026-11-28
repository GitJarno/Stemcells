// What stands over the home's search (the stages' pill, our undo line, the machines' cards) rides
// the keyboard on the UI thread, from the keyboard frames T3's composer rides (`KeyboardStickyView`),
// not from keyboard state, which reaches React only once a keyboard has finished going.
import {
  useGenericKeyboardHandler,
  useReanimatedKeyboardAnimation,
} from "react-native-keyboard-controller";
import { useAnimatedStyle, useDerivedValue, useSharedValue } from "react-native-reanimated";

import { useOverSearch } from "../upstream/overSearch";
import { pillBottom } from "./state";

/**
 * Where the home's foot stands (`useOverSearch`), and a style setting a view's foot `over` the
 * pill's: over the foot itself while the pill is out of sight for the search.
 */
export function useOverKeyboard(over = 0) {
  const place = useOverSearch();
  const room = place.bar === "searching" ? 0 : over;
  const { height, progress } = useReanimatedKeyboardAnimation();
  const above = useDerivedValue(() => place.above, [place.above]);
  // The search lets the keyboard go as it starts to close, then rides it down: hold its place.
  const held = useSharedValue<number | null>(null);
  useGenericKeyboardHandler(
    {
      onStart: (event) => {
        "worklet";
        held.value = event.height === 0 ? above.value : null;
      },
    },
    [],
  );
  const style = useAnimatedStyle(
    () => ({
      bottom:
        room + pillBottom(place.rest, held.value ?? above.value, -height.value, progress.value),
    }),
    [place.rest, room],
  );
  return { place, style };
}
