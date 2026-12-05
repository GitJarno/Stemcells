import { describe, expect, it } from "vite-plus/test";

import indexHtmlSource from "../../../index.html?raw";
import bootErrorSource from "../../lib/bootError.ts?raw";
import { withOpening } from "../opening/frame.ts";

/**
 * Contract: the opening on the Mac (`opening/frame.ts`, `opening/driver.ts`) stands over the page
 * until upstream's boot shell, inside `#root`, makes way for the app, and leaves at once for its
 * database upgrade's progress line or its boot error. If this fails after a sync, upstream moved
 * the boot shell: follow it in the driver, or the word would cover an error.
 */
describe("the opening, against upstream's page", () => {
  it("finds the boot shell inside #root, with its logo and its progress line", () => {
    const root = indexHtmlSource.indexOf('<div id="root">');
    expect(root).toBeGreaterThan(-1);
    const shell = indexHtmlSource.slice(root);
    expect(shell).toMatch(/^<div id="root">\s*<div id="boot-shell">/);
    expect(shell).toContain('id="boot-shell-logo"');
    expect(shell).toMatch(/<p id="boot-shell-progress"/);
  });

  it("finds the boot error drawn into the boot shell", () => {
    expect(bootErrorSource).toContain('document.getElementById("boot-shell")');
    expect(bootErrorSource).toMatch(
      /bootShell\.replaceChildren\(\s*element\("div", \{ id: "boot-error" \}/,
    );
  });

  it("puts its frame before #root and its driver after it, before the app's bundle runs", () => {
    const page = withOpening(indexHtmlSource);
    const frame = page.indexOf('<div id="stemcells-opening"');
    const root = page.indexOf('<div id="root">');
    const driver = page.indexOf("<script>(function runOpening");
    expect([frame, root, driver].every((at) => at > -1)).toBe(true);
    expect(frame).toBeLessThan(root);
    expect(root).toBeLessThan(driver);
    // A module script runs once the page has parsed, after the classic driver.
    expect(page).toContain('<script type="module" src="/src/bootstrap.ts"></script>');
  });
});
