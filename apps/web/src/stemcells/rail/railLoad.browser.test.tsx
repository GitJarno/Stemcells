import "../upstream/appStyles";
import "../tokens/stemcells.css";
import "./rail.css";

import { describe, expect, it } from "vite-plus/test";

import { render } from "../upstream/testRender";

// T3's warning as `SidebarHostPressureWarning` draws it (`rail.contract.test.ts` pins its mark).
const Warning = () => (
  <div data-stemcells-rail-load="">
    <div>
      <button type="button" data-host-pressure="lab">
        <svg aria-hidden="true" width="16" height="16" />
        <span>Memory is slowing agents down</span>
      </button>
      <span>
        <button type="button" aria-label="Dismiss notice" />
      </span>
    </div>
  </div>
);

describe("the rail's machine-load warning", () => {
  it("shows its glyph alone and keeps its words as its name", async () => {
    await using screen = await render(<Warning />, { router: false });
    const pill = screen.getByRole("button", { name: "Memory is slowing agents down" });
    await expect.element(pill).toBeVisible();
    expect(pill.element().getBoundingClientRect().width).toBeLessThan(48);
    const dismiss = screen.container.querySelector('[aria-label="Dismiss notice"]')!;
    expect(dismiss.checkVisibility()).toBe(false);
  });
});
