// oxlint-disable effecttsgo/node-builtin-import -- Uses real temp dirs for attachment copy/verify tests.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, describe, expect } from "vite-plus/test";

import {
  attachmentsOffloadFile,
  canHoldAttachments,
  clearOffloadLookupCache,
  isOffloadableAttachmentFile,
} from "./attachmentsOffload.ts";
import {
  makeAttachmentOffload,
  type AttachmentOffloadTools,
} from "./StemcellsAttachmentOffload.ts";
import type { DrivePlace, StemcellsDrives } from "./StemcellsDrives.ts";

const tempDirs: Array<string> = [];
const freshDir = () => {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "stemcells-att-offload-"));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  clearOffloadLookupCache();
  for (const dir of tempDirs.splice(0)) {
    NodeFS.rmSync(dir, { recursive: true, force: true });
  }
});

const GB = 1024 ** 3;

function fakeDrives(
  places: ReadonlyArray<DrivePlace>,
  machine = "Workstation",
): StemcellsDrives["Service"] {
  return {
    list: () =>
      Effect.succeed([
        {
          id: "startup",
          name: "Macintosh HD",
          role: "startup",
          total: 500 * GB,
          free: 50 * GB,
          detail: "APFS",
          lookInside: true,
          canLookInside: false,
        },
        ...places.map((place) => place.drive),
      ]),
    place: (id) => Effect.succeed(places.find((place) => place.drive.id === id) ?? null),
    machine: () => Effect.succeed(machine),
    look: () => Effect.succeed(null),
    setLookInside: () => Effect.succeed(null),
  };
}

const makeDrivePlace = (overrides: {
  readonly id: string;
  readonly name: string;
  readonly mount: string;
  readonly free?: number;
  readonly filesystem?: string;
  readonly slowLink?: boolean;
}): DrivePlace => ({
  drive: {
    id: overrides.id,
    name: overrides.name,
    role: "external",
    total: 1000 * GB,
    free: overrides.free ?? 300 * GB,
    detail: overrides.filesystem === "exfat" ? "USB · ExFAT" : "USB · APFS",
    lookInside: false,
    canLookInside: true,
  },
  mount: overrides.mount,
  filesystem: overrides.filesystem ?? "apfs",
  owners: true,
  slowLink: overrides.slowLink ?? false,
});

describe("attachmentsOffload helpers", () => {
  it("filters out in-flight, pending, and hidden files", () => {
    expect(isOffloadableAttachmentFile("thread-1-uuid.png")).toBe(true);
    expect(isOffloadableAttachmentFile("thread-1-uuid.pdf.txt")).toBe(true);
    expect(isOffloadableAttachmentFile("pending-uuid.png")).toBe(false);
    expect(isOffloadableAttachmentFile("thread-1-uuid.mp4.part")).toBe(false);
    expect(isOffloadableAttachmentFile("thread-1-uuid.png.tmp")).toBe(false);
    expect(isOffloadableAttachmentFile(".DS_Store")).toBe(false);
  });

  it("allows APFS and HFS+ on macOS and rejects ExFAT", () => {
    expect(canHoldAttachments({ platform: "darwin", filesystem: "apfs" }).ok).toBe(true);
    expect(canHoldAttachments({ platform: "darwin", filesystem: "hfs" }).ok).toBe(true);
    expect(canHoldAttachments({ platform: "darwin", filesystem: "exfat" }).ok).toBe(false);
    expect(canHoldAttachments({ platform: "linux", filesystem: "ext4" }).ok).toBe(true);
  });
});

it.layer(NodeServices.layer)("StemcellsAttachmentOffload", (it) => {
  it.effect(
    "offloads finalized files (leaving pending/part local) and brings them back cleanly",
    () =>
      Effect.gen(function* () {
        const root = freshDir();
        const stateDir = NodePath.join(root, "state");
        const attachmentsDir = NodePath.join(stateDir, "attachments");
        const mount = NodePath.join(root, "drive-a");
        NodeFS.mkdirSync(attachmentsDir, { recursive: true });
        NodeFS.mkdirSync(mount, { recursive: true });

        NodeFS.writeFileSync(NodePath.join(attachmentsDir, "t1-aaa.png"), "image-bytes");
        NodeFS.writeFileSync(NodePath.join(attachmentsDir, "t1-bbb.pdf"), "pdf-document-bytes");
        NodeFS.writeFileSync(NodePath.join(attachmentsDir, "t1-bbb.pdf.txt"), "extracted text");
        NodeFS.writeFileSync(NodePath.join(attachmentsDir, "pending-ccc.png"), "in-draft");
        NodeFS.writeFileSync(NodePath.join(attachmentsDir, "t1-ddd.mp4.part"), "uploading");

        const place = makeDrivePlace({ id: "UUID-A", name: "DataDrive", mount });
        const { service, settled } = yield* makeAttachmentOffload({
          attachmentsDir,
          file: attachmentsOffloadFile(stateDir),
          platform: "darwin",
          drives: fakeDrives([place]),
        });

        const initial = yield* service.status();
        expect(initial.localCount).toBe(3);
        expect(initial.drive).toBeUndefined();
        expect(initial.eligibleDrives).toHaveLength(1);

        yield* service.offload("UUID-A");
        yield* settled;
        const afterOffload = yield* service.status();
        expect(afterOffload.last?.ok).toBe(true);
        expect(afterOffload.last?.direction).toBe("offload");
        expect(afterOffload.last?.movedFiles).toBe(3);
        expect(afterOffload.localCount).toBe(0);
        expect(afterOffload.offloadedCount).toBe(3);
        expect(afterOffload.drive?.connected).toBe(true);

        // Pending and partial uploads remain untouched locally.
        expect(NodeFS.existsSync(NodePath.join(attachmentsDir, "pending-ccc.png"))).toBe(true);
        expect(NodeFS.existsSync(NodePath.join(attachmentsDir, "t1-ddd.mp4.part"))).toBe(true);
        expect(NodeFS.existsSync(NodePath.join(attachmentsDir, "t1-aaa.png"))).toBe(false);

        const targetDir = NodePath.join(mount, "Stemcells", "Workstation", "attachments");
        expect(NodeFS.readFileSync(NodePath.join(targetDir, "t1-aaa.png"), "utf8")).toBe(
          "image-bytes",
        );
        expect(NodeFS.readFileSync(NodePath.join(targetDir, "t1-bbb.pdf.txt"), "utf8")).toBe(
          "extracted text",
        );

        // Bring everything back to the startup drive.
        yield* service.bringBack();
        yield* settled;
        const afterBack = yield* service.status();
        expect(afterBack.last?.ok).toBe(true);
        expect(afterBack.last?.direction).toBe("back");
        expect(afterBack.last?.movedFiles).toBe(3);
        expect(afterBack.localCount).toBe(3);
        expect(afterBack.drive).toBeUndefined();
        expect(afterBack.offloadedCount).toBeNull();
        expect(NodeFS.existsSync(attachmentsOffloadFile(stateDir))).toBe(false);
        expect(NodeFS.readFileSync(NodePath.join(attachmentsDir, "t1-aaa.png"), "utf8")).toBe(
          "image-bytes",
        );
      }),
  );

  it.effect("follows a renamed drive by volume UUID and reports disconnected state safely", () =>
    Effect.gen(function* () {
      const root = freshDir();
      const stateDir = NodePath.join(root, "state");
      const attachmentsDir = NodePath.join(stateDir, "attachments");
      const mountOld = NodePath.join(root, "OldName");
      const mountNew = NodePath.join(root, "NewName");
      NodeFS.mkdirSync(attachmentsDir, { recursive: true });
      NodeFS.mkdirSync(mountOld, { recursive: true });
      NodeFS.writeFileSync(NodePath.join(attachmentsDir, "t1-img.png"), "pixels");

      let connectedPlaces: Array<DrivePlace> = [
        makeDrivePlace({ id: "UUID-1", name: "OldName", mount: mountOld }),
      ];
      const drives: StemcellsDrives["Service"] = {
        list: () => Effect.succeed(connectedPlaces.map((each) => each.drive)),
        place: (id) => Effect.succeed(connectedPlaces.find((each) => each.drive.id === id) ?? null),
        machine: () => Effect.succeed("Mac"),
        look: () => Effect.succeed(null),
        setLookInside: () => Effect.succeed(null),
      };

      const { service, settled } = yield* makeAttachmentOffload({
        attachmentsDir,
        file: attachmentsOffloadFile(stateDir),
        platform: "darwin",
        drives,
      });
      yield* service.offload("UUID-1");
      yield* settled;

      // Unplug the drive: status reports disconnected cleanly and bringBack refuses.
      connectedPlaces = [];
      const disconnected = yield* service.status();
      expect(disconnected.drive?.connected).toBe(false);
      expect(disconnected.offloadedCount).toBeNull();
      const backErr = yield* Effect.flip(service.bringBack());
      expect(backErr.reason).toContain("isn't connected");

      // Reconnect under a new mount name with the same volume UUID.
      NodeFS.renameSync(mountOld, mountNew);
      connectedPlaces = [makeDrivePlace({ id: "UUID-1", name: "NewName", mount: mountNew })];
      const renamed = yield* service.status();
      expect(renamed.drive?.connected).toBe(true);
      expect(renamed.drive?.name).toBe("NewName");
      expect(renamed.offloadedCount).toBe(1);
    }),
  );

  it.effect("refuses offload on ExFAT drives or when free space is insufficient", () =>
    Effect.gen(function* () {
      const root = freshDir();
      const stateDir = NodePath.join(root, "state");
      const attachmentsDir = NodePath.join(stateDir, "attachments");
      const exfatMount = NodePath.join(root, "exfat");
      const tightMount = NodePath.join(root, "tight");
      NodeFS.mkdirSync(attachmentsDir, { recursive: true });
      NodeFS.mkdirSync(exfatMount, { recursive: true });
      NodeFS.mkdirSync(tightMount, { recursive: true });
      NodeFS.writeFileSync(NodePath.join(attachmentsDir, "t1-big.bin"), "payload");

      const tools: AttachmentOffloadTools = {
        listFiles: () => Effect.succeed([{ name: "t1-big.bin", bytes: 10 * GB }]),
        freeBytes: () => Effect.succeed(1 * GB),
        copyVerified: () => Effect.void,
        removeFile: () => Effect.void,
        fileSize: () => Effect.succeed(null),
      };

      const { service } = yield* makeAttachmentOffload({
        attachmentsDir,
        file: attachmentsOffloadFile(stateDir),
        platform: "darwin",
        drives: fakeDrives([
          makeDrivePlace({
            id: "EXFAT",
            name: "Stick",
            mount: exfatMount,
            filesystem: "exfat",
          }),
          makeDrivePlace({ id: "TIGHT", name: "SmallSSD", mount: tightMount, free: 1 * GB }),
        ]),
        tools,
      });

      const exfatErr = yield* Effect.flip(service.offload("EXFAT"));
      expect(exfatErr.reason).toContain("APFS");

      const spaceErr = yield* Effect.flip(service.offload("TIGHT"));
      expect(spaceErr.reason).toContain("enough free space");
    }),
  );
});
