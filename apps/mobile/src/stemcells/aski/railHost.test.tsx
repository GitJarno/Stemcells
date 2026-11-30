import { act, createContext, memo, use } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vite-plus/test";

import { NEW_CELL, type HeaderItem } from "./railItem";
import { railRouteFrom, tellRail, useAskiOnRail, useRailHosts } from "./railHost";

/** The screen a header is on, as navigation's route context says it in the app (`pages.tsx`). */
const Route = createContext<string | null>(null);
railRouteFrom(() => use(Route));

/** A screen's header: memoized as T3's is, so it renders only for what it reads itself. */
const Header = memo(function Header(props: { readonly route: string; readonly newCell: boolean }) {
  return (
    <Route value={props.route}>
      <Items newCell={props.newCell} />
    </Route>
  );
});

function Items(props: { readonly newCell: boolean }) {
  const trailing: HeaderItem[] = props.newCell
    ? [{ type: "item", id: NEW_CELL, title: "New Cell" }]
    : [];
  useAskiOnRail(trailing);
  return null;
}

/** How many headers Aski's button finds holding it, render by render. */
const seen: number[] = [];

function Button(props: { readonly front: string }) {
  seen.push(useRailHosts(props.front));
  return null;
}

/** The home's header keeps New Cell under Aski's chat, out of sight; the chat's has none. */
const workspace = (front: "home" | "aski") => (
  <>
    <Header route="home" newCell />
    {front === "aski" ? <Header route="aski" newCell={false} /> : null}
    <Button front={front} />
  </>
);

afterEach(() => tellRail(null));

it("counts only the header of the screen in front, from the first render back on the home", async () => {
  tellRail({
    label: "Aski",
    face: { symbol: "house" },
    onPress: () => {},
    actions: [],
    onAction: () => {},
  });
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(workspace("home")));
  expect(seen.at(-1)).toBe(1);

  seen.length = 0;
  await act(async () => root.render(workspace("aski")));
  // Aski's chat has no New Cell: the button stands on its own there.
  expect(seen).not.toContain(1);

  seen.length = 0;
  await act(async () => root.render(workspace("home")));
  // Not one render back on the home finds it left out, or it would stand beside the home's.
  expect(seen).not.toContain(0);
  act(() => root.unmount());
});
