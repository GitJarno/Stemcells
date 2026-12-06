// Our type follows the person's fonts: Settings › Appearance sets upstream's font variables, and
// `--sc-font-ui` and `--sc-font-mono` read them (`tokens/stemcells.css`).
import "./appStyles";
import "../tokens/stemcells.css";

import {
  DEFAULT_CODE_FONT_SIZE,
  DEFAULT_INTERFACE_FONT_SIZE,
  DEFAULT_PROMPT_FONT_SIZE,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { applyAppearanceFontVariables } from "../../appearanceFonts";

function apply(sans: string, code: string) {
  applyAppearanceFontVariables(document.documentElement, {
    sans,
    code,
    composer: "",
    sizeInterface: DEFAULT_INTERFACE_FONT_SIZE,
    sizePrompt: DEFAULT_PROMPT_FONT_SIZE,
    sizeCode: DEFAULT_CODE_FONT_SIZE,
    smoothing: false,
    separate: false,
  });
}

/** The person's fonts until the test ends, then none again. */
function choose(sans: string, code: string): Disposable {
  apply(sans, code);
  return { [Symbol.dispose]: () => apply("", "") };
}

function familyOf(token: "--sc-font-ui" | "--sc-font-mono"): string {
  const probe = document.createElement("span");
  probe.style.fontFamily = `var(${token})`;
  document.body.append(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  return family;
}

describe("our fonts", () => {
  it("are the system's until the person chooses", () => {
    using _fonts = choose("", "");
    expect(familyOf("--sc-font-ui")).toMatch(/^-apple-system\b/);
    expect(familyOf("--sc-font-mono")).toMatch(/^ui-monospace\b/);
  });

  it("follow the text and code fonts the person chose", () => {
    using _fonts = choose("Georgia", "Courier New");
    expect(familyOf("--sc-font-ui")).toMatch(/^Georgia\b/);
    expect(familyOf("--sc-font-mono")).toMatch(/^"Courier New"/);
  });
});
