// oxlint-disable effecttsgo/global-console -- The test runner pipes failed test names to its shell.
// oxlint-disable effecttsgo/node-builtin-import -- reads stdin in a gate.
// Reads a Vitest run's output on stdin. When every failure in it is a timeout
// (a test's, a hook's, a browser action's or poll's), prints the files that failed, one a line, and exits 0;
// otherwise exits 1. The gates run those files again alone (sync-upstream,
// `tests`): on a loaded Mac a CPU-bound test passes its 15 s budget and a
// browser test its waits, and a real break fails again alone.
import * as NodeFS from "node:fs";

// A test's or a hook's budget, a browser action's (Playwright's), or a browser poll's.
const TIMEOUT =
  /^(?:(?:TestTimeoutError: Test|HookTimeoutError: Hook) timed out in \d+ms|TimeoutError: locator\.\w+: Timeout \d+ms exceeded|VitestBrowserElementError: Cannot find element with locator)/;
// "FAIL  |unit| src/a.test.ts > its name", the project optional.
const FAIL = /^\s*FAIL\s+(?:\|[^|]+\|\s+)?(\S+?)(?:\s+>|\s*$)/;

export function timedOut(output: string): string[] | undefined {
  const lines = output.replaceAll(/\u001b\[[0-9;]*m/g, "").split("\n");
  if (lines.some((line) => /⎯ Unhandled Error/.test(line))) return undefined;
  const files = new Set<string>();
  let failures = 0;
  let pending: string[] = [];
  for (const line of lines) {
    const fail = FAIL.exec(line);
    if (fail) {
      pending.push(fail[1]!);
      continue;
    }
    // A whole file's failure ("FAIL  a.test.ts [ a.test.ts ]"): its import or
    // a top-level hook broke, which no rerun of the others may hide.
    if (/^\s*FAIL\s/.test(line)) return undefined;
    if (pending.length === 0 || line.trim() === "") continue;
    if (!TIMEOUT.test(line.trim())) return undefined;
    for (const file of pending) files.add(file);
    failures += pending.length;
    pending = [];
  }
  return failures > 0 && pending.length === 0 ? [...files] : undefined;
}

if (import.meta.main) {
  const files = timedOut(NodeFS.readFileSync(0, "utf8"));
  if (files === undefined) process.exit(1);
  console.log(files.join("\n"));
}
