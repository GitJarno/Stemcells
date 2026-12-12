// oxlint-disable effecttsgo/node-builtin-import -- writes the profiles the route reads.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { HttpRouter } from "effect/http";
import * as Etag from "effect/http/Etag";
import * as HttpPlatform from "effect/http/HttpPlatform";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { AuthOrchestrationReadScope, scopedAuth } from "../upstream/server.fixture.ts";
import { RENEWALS_PATH, routes } from "./http.ts";
import * as Renewals from "./Renewals.ts";

const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "stemcells-renewals-"));
afterAll(() => NodeFS.rmSync(root, { recursive: true, force: true }));
const work = NodePath.join(root, "work.json");
const home = NodePath.join(root, "home.json");
const write = (file: string, oauthAccount: Record<string, unknown>, mtime: number) => {
  NodeFS.writeFileSync(
    file,
    JSON.stringify({
      numStartups: 40,
      oauthAccount: {
        emailAddress: "someone@example.com",
        accountUuid: "account-1",
        displayName: "Someone",
        ...oauthAccount,
      },
    }),
  );
  NodeFS.utimesSync(file, mtime, mtime);
};

const profiles = [
  { instanceId: "claudeAgent", path: home },
  { instanceId: "aski", path: home },
  { instanceId: "claude_work", path: work },
  { instanceId: "claude_gone", path: NodePath.join(root, "missing.json") },
];

function serve() {
  const routesOn = routes.pipe(
    Layer.provide(Layer.effect(Renewals.Renewals, Renewals.make(Effect.succeed(profiles)))),
    Layer.provideMerge(scopedAuth),
    Layer.provideMerge(
      HttpPlatform.layer.pipe(
        Layer.provideMerge(NodeServices.layer),
        Layer.provideMerge(Etag.layerWeak),
      ),
    ),
    Layer.provide(NodeServices.layer),
  );
  return HttpRouter.toWebHandler(routesOn, { disableLogger: true });
}

const ask = (scopes: string | null = AuthOrchestrationReadScope) =>
  new Request(`http://127.0.0.1${RENEWALS_PATH}`, {
    headers: scopes === null ? {} : { "x-test-scopes": scopes },
  });

describe("the renewals route", () => {
  it("answers a reader each subscribed instance's next renewal, and nothing else from the profile", async () => {
    write(home, { subscriptionCreatedAt: "2025-03-20T10:00:00Z" }, 1_000);
    write(work, { subscriptionCreatedAt: "2025-01-31T08:00:00Z", billingType: "none" }, 1_000);
    const web = serve();
    try {
      expect((await web.handler(ask(null))).status).toBe(401);
      const answer = await web.handler(ask());
      expect(answer.status).toBe(200);
      const text = await answer.text();
      expect(text).not.toMatch(/example\.com|account-1|Someone|numStartups/);
      const body = JSON.parse(text) as {
        renewals: Array<{ instanceId: string; renewsAt: string }>;
      };
      expect(body.renewals.map((each) => each.instanceId)).toEqual(["claudeAgent", "aski"]);
      for (const each of body.renewals) {
        expect(Object.keys(each).toSorted()).toEqual(["instanceId", "renewsAt"]);
        expect(each.renewsAt).toMatch(/^\d{4}-\d{2}-20T10:00:00\.000Z$/);
      }
    } finally {
      await web.dispose();
    }
  });

  it("reads a profile again only once Claude Code has rewritten it", async () => {
    write(home, { subscriptionCreatedAt: "2025-03-20T10:00:00Z" }, 2_000);
    write(work, { subscriptionCreatedAt: "2025-01-31T08:00:00Z", billingType: "none" }, 2_000);
    const web = serve();
    const days = async () =>
      (
        (await (await web.handler(ask())).json()) as { renewals: Array<{ renewsAt: string }> }
      ).renewals[0]?.renewsAt.slice(8, 10);
    try {
      expect(await days()).toBe("20");
      // The same stamp and size: the answer it holds stands.
      NodeFS.writeFileSync(home, NodeFS.readFileSync(home, "utf8").replace("-20T", "-21T"));
      NodeFS.utimesSync(home, 2_000, 2_000);
      expect(await days()).toBe("20");
      NodeFS.utimesSync(home, 3_000, 3_000);
      expect(await days()).toBe("21");
    } finally {
      await web.dispose();
    }
  });
});
