import "../upstream/appStyles";

import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { cdp, page, userEvent } from "vite-plus/test/browser";

import { render } from "../upstream/testRender";
import { EffortTuner } from "./EffortTuner";

const LEVELS = ["Low", "Medium", "High", "XHigh", "Max"].map((label) => ({
  id: label.toLowerCase(),
  label,
}));

function Tuner(props: {
  readonly initial: string | null;
  readonly locked?: boolean;
  readonly changes: string[];
}) {
  const [value, setValue] = useState(props.initial);
  return (
    <div style={{ width: 320 }}>
      <EffortTuner
        label="Effort"
        levels={LEVELS}
        value={value}
        locked={props.locked === true}
        onChange={(id) => {
          props.changes.push(id);
          setValue(id);
        }}
      />
    </div>
  );
}

const ballOf = (slider: Element) => slider.querySelector<HTMLElement>("[data-tuner-ball]");

async function mouse(type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number) {
  const host = window.frameElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
  await cdp().send("Input.dispatchMouseEvent", {
    type,
    x: host.left + x,
    y: host.top + y,
    button: "left",
    buttons: type === "mouseReleased" ? 0 : 1,
    clickCount: 1,
  });
}

describe("EffortTuner", () => {
  it("steps by key and lands on a pressed word, the ball at its level", async () => {
    const changes: string[] = [];
    await using screen = await render(<Tuner initial="high" changes={changes} />);
    const slider = page.getByRole("slider", { name: "Effort" });
    await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
    expect(ballOf(slider.element())?.style.left).toBe("50%");

    (slider.element() as HTMLElement).focus();
    await userEvent.keyboard("{ArrowLeft}");
    await expect.element(slider).toHaveAttribute("aria-valuetext", "Medium");
    await userEvent.keyboard("{End}");
    await expect.element(slider).toHaveAttribute("aria-valuetext", "Max");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Home}");
    await userEvent.click(screen.getByText("XHigh", { exact: true }));
    await expect.element(slider).toHaveAttribute("aria-valuetext", "XHigh");
    expect(changes).toEqual(["medium", "max", "low", "xhigh"]);
    expect(ballOf(slider.element())?.style.left).toBe("75%");
  });

  it("carries the held ball with the pointer and sets the nearest level only where it lets go", async () => {
    const changes: string[] = [];
    await using _screen = await render(<Tuner initial="low" changes={changes} />);
    const slider = page.getByRole("slider", { name: "Effort" });
    const box = slider.element().getBoundingClientRect();
    const y = box.top + box.height / 2;
    // On the ball, which stands at the first notch: 2 + 12 points in.
    await mouse("mousePressed", box.left + 14, y);
    await mouse("mouseMoved", box.left + 14 + (box.width - 28) * 0.4, y);
    await expect
      .poll(() => Number.parseFloat(ballOf(slider.element())?.style.left ?? ""))
      .toBeCloseTo(40, 0);
    await expect.element(page.getByText("High", { exact: true })).toHaveClass(/font-medium/);
    expect(changes).toEqual([]);
    await mouse("mouseMoved", box.right + 40, y);
    await mouse("mouseReleased", box.right + 40, y);
    await expect.element(slider).toHaveAttribute("aria-valuetext", "Max");
    expect(changes).toEqual(["max"]);
  });

  it("shows no ball when no level is lit, and holds still while locked", async () => {
    const changes: string[] = [];
    await using screen = await render(<Tuner initial={null} locked changes={changes} />);
    const slider = page.getByRole("slider", { name: "Effort" });
    await expect.element(slider).toHaveAttribute("aria-disabled", "true");
    await expect.element(slider).not.toHaveAttribute("aria-valuenow");
    expect(ballOf(slider.element())).toBeNull();
    (slider.element() as HTMLElement).focus();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.click(screen.getByText("Max", { exact: true }));
    expect(changes).toEqual([]);
  });
});
