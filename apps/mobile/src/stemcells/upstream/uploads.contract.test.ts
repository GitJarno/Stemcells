import {
  clampFileAttachmentUploadBytes,
  directFileAttachmentUploadBytes,
} from "@t3tools/client-runtime/state/attachments";
import {
  AttachmentCreateUploadUrlInput,
  ChatAttachment,
  FILE_ATTACHMENT_MAX_UPLOAD_BYTES,
  PROVIDER_SEND_TURN_MAX_DIRECT_FILE_BYTES,
  PROVIDER_SEND_TURN_MAX_FILE_BYTES,
} from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";
import * as Schema from "effect/Schema";

const upload = Schema.is(AttachmentCreateUploadUrlInput);
const attachment = Schema.is(ChatAttachment);
const video = (sizeBytes: number) => ({
  type: "file",
  name: "clip.mov",
  mimeType: "video/quicktime",
  sizeBytes,
});

it("keeps phone videos within both the phone limit and the route's offer", () => {
  const direct = PROVIDER_SEND_TURN_MAX_DIRECT_FILE_BYTES;
  const ordinary = PROVIDER_SEND_TURN_MAX_FILE_BYTES;
  const phone = clampFileAttachmentUploadBytes(direct);
  expect(phone).toBe(1024 ** 3);
  expect(phone).toBe(FILE_ATTACHMENT_MAX_UPLOAD_BYTES);
  expect(clampFileAttachmentUploadBytes(ordinary)).toBe(ordinary);
  expect(directFileAttachmentUploadBytes(direct, false)).toBe(ordinary);
  expect(directFileAttachmentUploadBytes(direct, true)).toBe(direct);
  expect(upload(video(phone))).toBe(true);
  expect(
    attachment({
      ...video(phone),
      id: "thread-1-00000000-0000-4000-8000-000000000003-mov",
    }),
  ).toBe(true);
});
