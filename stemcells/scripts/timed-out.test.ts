/**
 * The gates run again alone only a Vitest run's files whose every failure is a timeout
 * (sync-upstream, `tests`). The summaries here are Vitest's own, cut to their first lines.
 */
import { describe, expect, it } from "vite-plus/test";

import { timedOut } from "./timed-out.ts";

const TEST_TIMEOUT = ` FAIL  |unit| src/stemcells/a.test.ts > builds
TestTimeoutError: Test timed out in 15000ms.
If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".
 ❯ src/stemcells/a.test.ts:2:1
`;
const HOOK_TIMEOUT = `⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |browser (chromium)| src/stemcells/b.browser.test.tsx > the column
 FAIL  |browser (chromium)| src/stemcells/b.browser.test.tsx > the column > its rows
HookTimeoutError: Hook timed out in 15000ms.
If this is a long-running hook, pass a timeout value as the last argument or configure it globally with "hookTimeout".
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯
`;
const BROWSER_TIMEOUTS = ` FAIL  |browser (chromium)| src/stemcells/d.browser.test.tsx > hovers
TimeoutError: locator.hover: Timeout 1292ms exceeded.
 FAIL  |browser (chromium)| src/stemcells/e.browser.test.tsx > counts
VitestBrowserElementError: Cannot find element with locator: locator('div').getByRole('button', { name: /Active\\s*5/ })
`;
const FILE_FAILED = `⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |unit| src/stemcells/f.test.ts [ src/stemcells/f.test.ts ]
Error: module failed to load
`;
const ASSERTION = ` FAIL  |unit| src/stemcells/c.test.ts > adds
AssertionError: expected 1 to be 2 // Object.is equality
`;

describe("what a failed run may retry alone", () => {
  it("names each file when every failure is a test's or a hook's timeout", () => {
    expect(timedOut(`${HOOK_TIMEOUT}\n${TEST_TIMEOUT}`)).toEqual([
      "src/stemcells/b.browser.test.tsx",
      "src/stemcells/a.test.ts",
    ]);
  });

  it("names a browser test whose action or poll ran out of time", () => {
    expect(timedOut(BROWSER_TIMEOUTS)).toEqual([
      "src/stemcells/d.browser.test.tsx",
      "src/stemcells/e.browser.test.tsx",
    ]);
  });

  it("retries nothing when anything else failed beside them", () => {
    expect(timedOut(`${TEST_TIMEOUT}\n${ASSERTION}`)).toBeUndefined();
    expect(timedOut(`${TEST_TIMEOUT}\n⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯\n`)).toBeUndefined();
    expect(timedOut(`${FILE_FAILED}\n${TEST_TIMEOUT}`)).toBeUndefined();
    expect(timedOut(`${TEST_TIMEOUT}\n${FILE_FAILED}`)).toBeUndefined();
  });

  it("retries nothing when it can't read a failure", () => {
    expect(timedOut("Error: no test files found\n")).toBeUndefined();
    expect(timedOut(" FAIL  |unit| src/stemcells/a.test.ts > builds\n")).toBeUndefined();
  });
});
