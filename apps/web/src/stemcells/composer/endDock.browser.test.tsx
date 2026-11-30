// The button back to a chat's end docks at the composer's top right (`endDock.css`), as the phone's
// dock: its right edge over the send button's, one composer inset above the composer, and one
// inset left of Aski's button where a narrow lane brings the two together. The composer here is
// drawn with upstream's classes, which `upstream/endDock.contract.test.ts` pins.
import "../upstream/appStyles";
import "../tokens/stemcells.css";
import "../tabs/workspace.css";
import "../aski/askiButton.css";

import { useLayoutEffect, useRef, useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../upstream/testRender";
import { ScrollToEndButton } from "../upstream/substitutes/TimelineOverlays";

/** A focused pane on the stage, its composer drawn as upstream draws it, and Aski's button. */
function Slate(props: { readonly summary: string | null; readonly aski: boolean }) {
  const overlay = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState<number | null>(null);
  useLayoutEffect(() => setBottom(overlay.current!.offsetHeight + 4), []);
  return (
    <div data-stemcells-slate="" style={{ position: "relative", height: 500 }}>
      <div data-stemcells-page="" data-on-stage="true">
        <div data-stemcells-grid="" style={{ position: "absolute", inset: 0, display: "flex" }}>
          <div data-stemcells-pane="pane" data-focused="true" className="relative flex-1">
            <div className="absolute inset-0">
              {bottom === null ? null : (
                <ScrollToEndButton
                  bottom={bottom}
                  summary={props.summary}
                  onScrollToEnd={() => {}}
                />
              )}
            </div>
            <div
              ref={overlay}
              className="pointer-events-none absolute inset-x-0 bottom-0 z-20 pt-1.5 sm:pt-2"
            >
              <div className="chat-composer-lane w-full">
                <div
                  data-chat-composer-stack="true"
                  className="relative mx-auto w-full max-w-(--chat-content-max-width)"
                >
                  <div data-chat-composer-main-surface="true" className="rounded-2xl p-px">
                    <div className="flex justify-end px-2 pt-12 pb-2">
                      <button type="button" aria-label="Send" className="size-9 sm:size-8" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {props.aski ? <button type="button" data-stemcells-aski-button="" aria-label="Aski" /> : null}
    </div>
  );
}

const boxOf = (element: Element) => element.getBoundingClientRect();

async function drawn(width: number, props: Parameters<typeof Slate>[0]) {
  await page.viewport(width, 800);
  const screen = await render(<Slate {...props} />);
  const jump = screen.getByRole("button", { name: /Scroll to end/ });
  await expect.element(jump).toBeVisible();
  const at = (selector: string) => boxOf(screen.container.querySelector(selector)!);
  return {
    screen,
    jump: boxOf(jump.element()),
    send: boxOf(screen.getByRole("button", { name: "Send" }).element()),
    stack: at('[data-chat-composer-stack="true"]'),
    aski: props.aski ? at("[data-stemcells-aski-button]") : null,
  };
}

describe("the jump back to a chat's end", () => {
  it.each([1280, 480])(
    "stands over the send button, as tall, one inset above the composer (%i px)",
    async (width) => {
      const { screen, jump, send, stack } = await drawn(width, { summary: null, aski: false });
      await using _ = screen;
      expect(jump.right).toBeCloseTo(send.right, 0);
      expect(jump.height).toBeCloseTo(send.height, 0);
      expect(jump.width).toBeCloseTo(send.height, 0);
      expect(stack.top - jump.bottom).toBeCloseTo(9, 0);
    },
  );

  it("grows left from there with what waits at the end", async () => {
    const { screen, jump, send } = await drawn(1280, { summary: "2 queued", aski: false });
    await using _ = screen;
    expect(jump.right).toBeCloseTo(send.right, 0);
    expect(jump.width).toBeGreaterThan(jump.height);
    await expect.element(screen.getByRole("button", { name: /2 queued/ })).toBeVisible();
  });

  it("keeps one inset left of Aski's button, its centre level, where the lane is narrow", async () => {
    const { screen, jump, aski } = await drawn(480, { summary: null, aski: true });
    await using _ = screen;
    expect(aski!.left - jump.right).toBeCloseTo(9, 0);
    expect(Math.abs((aski!.top + aski!.bottom) / 2 - (jump.top + jump.bottom) / 2)).toBeLessThan(
      2.5,
    );
  });
});
