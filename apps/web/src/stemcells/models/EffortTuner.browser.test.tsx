import "../upstream/appStyles";

import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { cdp, page, userEvent } from "vite-plus/test/browser";

import { render } from "../upstream/testRender";
import { effortTone } from "./effortTone";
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

/** The thumb, found by its ring: the only round piece with a border. */
const thumbOf = (slider: Element) => slider.querySelector<HTMLElement>(".border-2");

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
  it("steps by key, lands on a pressed word, and rings the thumb in its level's tone", async () => {
    const changes: string[] = [];
    await using screen = await render(<Tuner initial="high" changes={changes} />);
    const slider = page.getByRole("slider", { name: "Effort" });
    await expect.element(slider).toHaveAttribute("aria-valuetext", "High");
    expect(getComputedStyle(thumbOf(slider.element())!).borderColor).toBe(rgb(effortTone(0.5)));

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
    await expect
      .poll(() => getComputedStyle(thumbOf(slider.element())!).borderColor)
      .toBe(rgb(effortTone(0.75)));
  });

  it("follows a drag notch by notch and sets the level only where it lets go", async () => {
    const changes: string[] = [];
    await using _screen = await render(<Tuner initial="low" changes={changes} />);
    const slider = page.getByRole("slider", { name: "Effort" });
    const box = slider.element().getBoundingClientRect();
    const y = box.top + box.height / 2;
    await mouse("mousePressed", box.left + 4, y);
    await mouse("mouseMoved", box.left + box.width * 0.52, y);
    await expect.poll(() => thumbOf(slider.element())?.style.left).toBe("50%");
    await mouse("mouseMoved", box.right + 40, y);
    await mouse("mouseReleased", box.right + 40, y);
    await expect.element(slider).toHaveAttribute("aria-valuetext", "Max");
    expect(changes).toEqual(["max"]);
  });

  it("shows no thumb when no level is lit, and holds still while locked", async () => {
    const changes: string[] = [];
    await using screen = await render(<Tuner initial={null} locked changes={changes} />);
    const slider = page.getByRole("slider", { name: "Effort" });
    await expect.element(slider).toHaveAttribute("aria-disabled", "true");
    await expect.element(slider).not.toHaveAttribute("aria-valuenow");
    expect(thumbOf(slider.element())).toBeNull();
    (slider.element() as HTMLElement).focus();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.click(screen.getByText("Max", { exact: true }));
    expect(changes).toEqual([]);
  });
});

function rgb(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
