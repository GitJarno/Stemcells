// On the home's tabs Asleep reads its older Cells as the person scrolls toward its end, with a
// quiet row while a page is on its way, where T3's list asks for a tap on "Show more"
// (`features/home/HomeScreen.tsx`, at its seam). T3's own home keeps its button; searching, where
// T3 shows none, the list ends on the row that hands the words to Aski (`SearchEnd.tsx`).

import { use } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { readsNextPage } from "../line/line";
import { AppText } from "../upstream/cells";
import { SearchEnd, useSearchWords } from "./SearchEnd";
import { HomeStageContext, StagePageContext } from "./state";

/** A screen ahead of the end, so the next page is mostly in before the person gets there. */
const SCREENS_AHEAD = 1;

/** The list's footer and end-reached props on the home's tabs; a search's last row; none elsewhere. */
export function useSettledPages(input: {
  /** Asleep Cells past the list's end, settled ones: 0 while T3's shelf of them is shut. */
  readonly hidden: number;
  readonly shelf: {
    readonly loading: boolean;
    readonly failed: boolean;
    readonly retry: () => void;
  };
  readonly showMore: () => void;
}) {
  const words = useSearchWords();
  const stage = use(HomeStageContext);
  const page = use(StagePageContext);
  if (stage === null)
    return words === "" ? {} : { ListFooterComponent: <SearchEnd words={words} /> };
  const active = page === null ? true : page.active;
  const { hidden, shelf } = input;
  return {
    ListFooterComponent:
      hidden === 0 ? null : shelf.loading ? (
        <Loading />
      ) : shelf.failed ? (
        <TryAgain onPress={shelf.retry} />
      ) : null,
    onEndReached: () => {
      if (active && readsNextPage({ hidden, loading: shelf.loading, failed: shelf.failed })) {
        input.showMore();
      }
    },
    onEndReachedThreshold: SCREENS_AHEAD,
  };
}

function Loading() {
  return (
    <View className="items-center py-4">
      <ActivityIndicator accessibilityLabel="Loading older settled Cells" />
    </View>
  );
}

function TryAgain(props: { readonly onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className="items-center py-4 active:opacity-70"
    >
      <AppText className="text-xs text-foreground-muted">
        Couldn’t load older Cells. Tap to try again.
      </AppText>
    </Pressable>
  );
}
