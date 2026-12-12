// A new chat's stage in a pane: the scene across the chat's top, the headline on its shore, the
// composer at the foot, in upstream's composer overlay as `ChatView.tsx` draws a draft's
// (`upstream/draft.contract.test.ts` pins its hooks), and the headline never under the composer.
import { describe, expect, it, vi } from "vite-plus/test";

import { draftWith, sendDraft, unsendDraft } from "../upstream/pond.testkit";
import { render } from "../upstream/testRender";
import { draftHeroBox } from "../upstream/words";
import { AsciiScene } from "./AsciiScene";
import { stageLayout } from "./stage";

const COMPOSER = 120;

/** Upstream's draft overlay, `height` tall: a flex column whose one child is the composer's lane. */
function Overlay(props: { height: number }) {
  return (
    <div style={{ position: "relative", width: 900, height: props.height }}>
      <div
        data-chat-composer-overlay="true"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
        }}
      >
        <div className="chat-composer-lane" style={{ flexShrink: 0 }}>
          <div data-chat-composer-stack="true" style={{ position: "relative" }}>
            <div style={{ position: "absolute", insetInline: 0, bottom: "100%" }}>
              <AsciiScene
                draftId="draft-stage"
                environmentId="environment-stage"
                projectRef={null}
                fallback={<p>Aski stands</p>}
              >
                <h1 style={{ margin: 0, lineHeight: "24px" }}>What should we build?</h1>
              </AsciiScene>
            </div>
            <textarea aria-label="Composer" style={{ display: "block", height: COMPOSER }} />
          </div>
        </div>
      </div>
    </div>
  );
}

const boxOf = (element: Element, overlay: Element) => {
  const box = element.getBoundingClientRect();
  const top = overlay.getBoundingClientRect().top;
  return { top: box.top - top, bottom: box.bottom - top, width: box.width };
};

describe("a new chat's stage", () => {
  it("runs the scene from the chat's top and stands the headline on its shore, the composer at the foot", async () => {
    await using screen = await render(<Overlay height={800} />);
    const overlay = screen.container.querySelector("[data-chat-composer-overlay]")!;
    const headline = screen.getByRole("heading");
    await expect.element(headline).toBeVisible();
    const { scene, headline: shore } = stageLayout(800);

    const pond = boxOf(overlay.querySelector("[data-stemcells-pond]")!, overlay);
    expect(pond).toEqual({ top: 0, bottom: scene, width: 900 });
    expect(boxOf(headline.element(), overlay).top).toBe(shore);
    expect(draftHeroBox(overlay.querySelector("textarea")!)?.top).toBe(
      headline.element().getBoundingClientRect().top,
    );
    expect(boxOf(screen.getByRole("textbox").element(), overlay).bottom).toBe(800);
    // The headline comes before the composer, for focus and for a reader, as upstream's does.
    expect(overlay.firstElementChild?.hasAttribute("data-stemcells-stage")).toBe(true);
    // In sight, the motor draws its first frame and the scene fades in.
    await vi.waitFor(() =>
      expect(overlay.querySelector("[data-stemcells-pond] > canvas[data-ready]")).not.toBeNull(),
    );
  });

  it("brings the headline down to the composer on a short pane, never under it", async () => {
    await using screen = await render(<Overlay height={260} />);
    const overlay = screen.container.querySelector("[data-chat-composer-overlay]")!;
    const headline = screen.getByRole("heading");
    await expect.element(headline).toBeVisible();

    const composer = boxOf(screen.getByRole("textbox").element(), overlay);
    expect(composer.bottom).toBe(260);
    expect(boxOf(headline.element(), overlay).bottom).toBeLessThanOrEqual(composer.top);
    expect(boxOf(headline.element(), overlay).top).toBeLessThan(stageLayout(260).headline);
  });

  it("lets a sent scene leave over the chat that takes its place, then lets its canvas go", async () => {
    // A scene plays, and so leaves, only in a window that has focus.
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    draftWith("draft-stage", "fix the flaky test");
    await using screen = await render(<Overlay height={800} />);
    const pond = screen.container.querySelector("[data-stemcells-pond]")!;
    await vi.waitFor(() => expect(pond.querySelector("canvas[data-ready]")).not.toBeNull());
    const stood = pond.getBoundingClientRect();
    const leaving = () =>
      document.body.querySelector(":scope > canvas[data-stemcells-pond-leaving]");
    // Until the scene is seen to be in sight it holds, and a send then plays nothing: again.
    await vi.waitFor(() => {
      sendDraft("draft-stage");
      if (leaving() === null) unsendDraft("draft-stage", "fix the flaky test");
      expect(leaving()).not.toBeNull();
    });
    const box = leaving()!.getBoundingClientRect();
    expect([box.left, box.top, box.width, box.height]).toEqual([
      stood.left,
      stood.top,
      stood.width,
      stood.height,
    ]);
    expect(getComputedStyle(leaving()!).pointerEvents).toBe("none");

    // Upstream takes the hero down at once; the scene finishes over what replaced it, and is gone.
    await screen.unmount();
    expect(leaving()).not.toBeNull();
    await vi.waitFor(() => expect(leaving()).toBeNull(), { timeout: 5000 });
  });
});
