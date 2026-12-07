import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import { useComposed } from "./compose";

const drawn = new Map<string, boolean>();

function Figure(props: { readonly name: string; readonly look: string }) {
  drawn.set(
    props.name,
    useComposed(props.look, () => {}),
  );
  return null;
}

/** The queue's timer firing after React commits a row, before the row's effects run. */
function QueueRuns() {
  useLayoutEffect(() => {
    vi.runOnlyPendingTimers();
  });
  return null;
}

it("draws each Cell once its look is composed, one rendered just before it finished too", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Figure name="first" look="bare|asleep" />));
  await act(async () =>
    root.render(
      <>
        <Figure name="first" look="bare|asleep" />
        <Figure name="second" look="bare|asleep" />
        <QueueRuns />
      </>,
    ),
  );
  expect(Object.fromEntries(drawn)).toEqual({ first: true, second: true });
  act(() => root.unmount());
  vi.useRealTimers();
});

it("treats a null key as ready immediately without running compose", async () => {
  const compose = vi.fn();
  const seen = new Map<string, boolean>();
  function Empty() {
    seen.set("empty", useComposed(null, compose));
    return null;
  }
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Empty />));
  expect(seen.get("empty")).toBe(true);
  expect(compose).not.toHaveBeenCalled();
  act(() => root.unmount());
});
