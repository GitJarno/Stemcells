import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import { SourceControlProviderKind } from "@t3tools/contracts";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { HttpClient, HttpClientResponse } from "effect/http";

import * as ServerSettings from "../../serverSettings.ts";
import * as SourceControlDrivers from "../../sourceControl/builtInDrivers.ts";
import * as GitVcsDriver from "../../vcs/GitVcsDriver.ts";
import * as VcsDriverRegistry from "../../vcs/VcsDriverRegistry.ts";
import * as VcsProcess from "../../vcs/VcsProcess.ts";
import * as FeatureFlags from "@t3tools/shared/FeatureFlags";

// Contract: source control discovery (the server's drivers, as the command palette reads
// them) asks Bitbucket who is signed in only when a Bitbucket token is configured. Without
// one the answer is "unauthenticated" anyway, and the request would only tell Atlassian the
// app is running each time the palette opens. If this fails, the tokenless probe is back.

// The host reads these as it starts; this test never runs git.
const unused = () => Effect.die("not used by Bitbucket's sign-in");

const layerWith = (requests: Array<{ url: string; authorization: string | undefined }>) =>
  SourceControlDrivers.layer.pipe(
    Layer.provide(
      Layer.mock(VcsProcess.VcsProcess)({
        // GitHub's client asks `gh` for a socket as it starts; none here.
        run: () =>
          Effect.succeed({
            exitCode: ChildProcessSpawner.ExitCode(1),
            stdout: "",
            stderr: "",
            stdoutTruncated: false,
            stderrTruncated: false,
          }),
      }),
    ),
    Layer.provide(Layer.mock(VcsDriverRegistry.VcsDriverRegistry)({})),
    Layer.provide(
      Layer.mock(GitVcsDriver.GitVcsDriver)({
        execute: unused,
        resolveCommit: unused,
        readConfigValue: unused,
        resolvePrimaryRemoteName: unused,
        ensureRemote: unused,
        listLocalBranchNames: unused,
        fetchRemoteBranch: unused,
        fetchRemoteTrackingBranch: unused,
        setBranchUpstream: unused,
        createBranch: unused,
        writeConfigValue: unused,
        switchRef: unused,
      }),
    ),
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.sync(() => {
            requests.push({ url: request.url, authorization: request.headers.authorization });
            return HttpClientResponse.fromWeb(request, Response.json({ username: "someone" }));
          }),
        ),
      ),
    ),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env: {} }))),
    Layer.provideMerge(ServerSettings.layerTest()),
    Layer.provideMerge(FeatureFlags.layerTest()),
    Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
  );

it.effect("Bitbucket's sign-in is asked only with a token, and without one nothing is sent", () => {
  const requests: Array<{ url: string; authorization: string | undefined }> = [];
  return Effect.gen(function* () {
    const drivers = yield* SourceControlDrivers.SourceControlDrivers;
    const discovery = (yield* drivers.get(SourceControlProviderKind.make("bitbucket")))?.discovery;
    assert.strictEqual(discovery?.type, "api");
    if (discovery?.type !== "api") return;
    const bitbucket = discovery;
    const settings = yield* ServerSettings.ServerSettingsService;

    assert.strictEqual((yield* bitbucket.probeAuth).status, "unauthenticated");
    assert.strictEqual((yield* bitbucket.probeAuth).status, "unauthenticated");
    assert.deepStrictEqual(requests, []);

    yield* settings.updateSettings({
      sourceControlHosts: { bitbucket: { accessToken: "saved-access-token" } },
    });
    assert.strictEqual((yield* bitbucket.probeAuth).status, "authenticated");
    assert.deepStrictEqual(requests, [
      { url: "https://api.bitbucket.org/2.0/user", authorization: "Bearer saved-access-token" },
    ]);
  }).pipe(Effect.provide(layerWith(requests)), Effect.scoped);
});
