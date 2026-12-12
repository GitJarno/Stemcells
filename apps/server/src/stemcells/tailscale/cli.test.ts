// oxlint-disable effecttsgo/node-builtin-import -- a fake CLI on PATH.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { describe, expect, it, vi } from "vite-plus/test";

import {
  authUrlOf,
  consentUrlOf,
  moveOf,
  phonesOf,
  runCli,
  startServe,
  stepOf,
  type ServeOutcome,
} from "./cli.ts";

const ports = { localHost: "127.0.0.1", localPort: 3773, servePort: 443 };

const status = (backendState: string, self: Record<string, unknown> = {}) =>
  JSON.stringify({
    BackendState: backendState,
    Self: { DNSName: "mac.example.ts.net.", CapMap: { https: null }, ...self },
  });
const serving = (proxy: string, host = "mac.example.ts.net:443") =>
  JSON.stringify({
    TCP: { 443: { HTTPS: true } },
    Web: { [host]: { Handlers: { "/": { Proxy: proxy } } } },
  });

describe("where a phone's way in over Tailscale stands", () => {
  it("is ready only once Serve sends the tailnet name to this server", () => {
    expect(stepOf(status("Running"), serving("http://127.0.0.1:3773"), ports)).toEqual({
      kind: "ready",
      baseUrl: "https://mac.example.ts.net",
    });
    // Another app's Serve on the port: moved aside by `moveOf`, never served over.
    expect(stepOf(status("Running"), serving("http://127.0.0.1:8080"), ports)).toEqual({
      kind: "port-taken",
      port: 443,
    });
    expect(
      stepOf(
        status("Running"),
        JSON.stringify({ TCP: { 443: { TCPForward: "127.0.0.1:22" } } }),
        ports,
      ),
    ).toEqual({ kind: "port-taken", port: 443 });
    expect(stepOf(status("Running"), "{}", ports)).toEqual({ kind: "not-serving" });
  });

  it("moves another server off the port to a free one, path by path", () => {
    // As another project's dev server left it: the root and a path, beside other ports in use.
    const held = JSON.stringify({
      TCP: { 443: { HTTPS: true }, 8443: { HTTPS: true }, 8444: { HTTPS: true } },
      Web: {
        "mac.example.ts.net:443": {
          Handlers: {
            "/": { Proxy: "http://127.0.0.1:3010" },
            "/docs": { Proxy: "http://127.0.0.1:3012" },
          },
        },
        "mac.example.ts.net:8443": { Handlers: { "/": { Proxy: "http://127.0.0.1:3220" } } },
        "mac.example.ts.net:8444": { Handlers: { "/": { Proxy: "http://127.0.0.1:4173" } } },
      },
    });
    expect(moveOf(status("Running"), held, ports)).toEqual({
      to: 8445,
      routes: [
        { path: "/", proxy: "http://127.0.0.1:3010" },
        { path: "/docs", proxy: "http://127.0.0.1:3012" },
      ],
    });
  });

  it("sends a server that came back to the port where it went before", () => {
    const again = JSON.stringify({
      TCP: { 443: { HTTPS: true }, 8444: { HTTPS: true } },
      Web: {
        "mac.example.ts.net:443": { Handlers: { "/": { Proxy: "http://127.0.0.1:3010" } } },
        "mac.example.ts.net:8444": { Handlers: { "/": { Proxy: "http://127.0.0.1:3010" } } },
      },
    });
    expect(moveOf(status("Running"), again, ports)).toEqual({ to: 8444, routes: [] });
  });

  it("leaves what it can't move as it is: a TCP forward, or files served from a path", () => {
    const forward = JSON.stringify({ TCP: { 443: { TCPForward: "127.0.0.1:22" } } });
    expect(moveOf(status("Running"), forward, ports)).toBeNull();
    const files = JSON.stringify({
      TCP: { 443: { HTTPS: true } },
      Web: { "mac.example.ts.net:443": { Handlers: { "/": { Path: "/srv/site" } } } },
    });
    expect(moveOf(status("Running"), files, ports)).toBeNull();
  });

  it("asks for the tailnet's HTTPS while the tailnet lacks it", () => {
    expect(stepOf(status("Running", { CapMap: { "ssh-behavior-v1": null } }), "{}", ports)).toEqual(
      {
        kind: "https-off",
      },
    );
  });

  it("tells a stopped app, a missing sign-in and a connecting one apart", () => {
    expect(stepOf(null, null, ports)).toEqual({ kind: "stopped" });
    expect(stepOf("failed to connect to local Tailscale service", null, ports)).toEqual({
      kind: "stopped",
    });
    expect(stepOf(status("Stopped"), null, ports)).toEqual({ kind: "stopped" });
    expect(stepOf(status("NeedsLogin"), null, ports)).toEqual({ kind: "signed-out" });
    expect(stepOf(status("Starting"), null, ports)).toEqual({ kind: "starting" });
  });

  it("keeps a port other than 443 in the address", () => {
    expect(
      stepOf(status("Running"), serving("http://127.0.0.1:3773", "mac.example.ts.net:8443"), {
        ...ports,
        servePort: 8443,
      }),
    ).toEqual({ kind: "ready", baseUrl: "https://mac.example.ts.net:8443" });
  });
});

describe("the pages Tailscale names", () => {
  it("takes the HTTPS switch from serve's output, once its line is whole, and never the served address", () => {
    const consent =
      "Serve is not enabled on your tailnet.\nTo enable, visit:\n\n         https://login.tailscale.com/f/serve?node=n123\n";
    expect(consentUrlOf(consent)).toBe("https://login.tailscale.com/f/serve?node=n123");
    expect(consentUrlOf(consent.trimEnd())).toBeNull();
    expect(
      consentUrlOf(
        "Available within your tailnet:\n\nhttps://mac.example.ts.net/\n|-- proxy http://127.0.0.1:3773\n",
      ),
    ).toBeNull();
  });

  it("takes a sign-in under way from the status", () => {
    expect(
      authUrlOf(
        JSON.stringify({
          BackendState: "NeedsLogin",
          AuthURL: "https://login.tailscale.com/a/abc",
        }),
      ),
    ).toBe("https://login.tailscale.com/a/abc");
    expect(authUrlOf(JSON.stringify({ BackendState: "NeedsLogin", AuthURL: "" }))).toBeNull();
  });
});

describe("the phones on this computer's tailnet", () => {
  const tailnet = (peers: Record<string, Record<string, unknown>>) =>
    JSON.stringify({
      BackendState: "Running",
      Self: { DNSName: "mac.example.ts.net.", UserID: 7, OS: "macOS" },
      User: { 7: { LoginName: "person@example.com" } },
      Peer: peers,
    });

  it("lists none on a tailnet of this computer alone, with the account a phone signs in with", () => {
    expect(phonesOf(tailnet({}))).toEqual({ account: "person@example.com", phones: [] });
  });

  it("lists phones and tablets only, and whether their Tailscale is on", () => {
    expect(
      phonesOf(
        tailnet({
          a: { HostName: "Work laptop", OS: "linux", Online: true },
          b: { HostName: "Phone", OS: "iOS", Online: false },
          c: {
            HostName: "localhost",
            DNSName: "tablet.example.ts.net.",
            OS: "android",
            Online: true,
          },
        }),
      ).phones,
    ).toEqual([
      { name: "Phone", online: false },
      { name: "tablet", online: true },
    ]);
  });

  it("knows nothing without Tailscale's answer", () => {
    expect(phonesOf(null)).toEqual({ account: null, phones: [] });
  });
});

describe("the Tailscale CLI from an app", () => {
  // The Mac app's binary is the CLI under a shell's SHLVL or TERM, or when told to be: an app
  // opened from the Dock has neither.
  const setup = () => {
    const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "tailscale-cli-"));
    NodeFS.writeFileSync(
      NodePath.join(dir, "tailscale"),
      '#!/bin/sh\n[ "$TAILSCALE_BE_CLI" = 1 ] || exit 1\necho \'{"BackendState":"Running"}\'\n',
      { mode: 0o755 },
    );
    vi.stubEnv("PATH", `${dir}:/usr/bin:/bin`);
    vi.stubEnv("TAILSCALE_BE_CLI", undefined);
    return {
      [Symbol.dispose]: () => {
        vi.unstubAllEnvs();
        NodeFS.rmSync(dir, { recursive: true, force: true });
      },
    };
  };

  it("is asked for by name, to read and to serve", async () => {
    using _ = setup();
    expect(await runCli(["status", "--json"], "linux")).toMatchObject({ ok: true });
    const served = await new Promise<ServeOutcome>((resolve) => {
      startServe(ports, "linux", resolve);
    });
    expect(served).toEqual({ kind: "served" });
  });
});
