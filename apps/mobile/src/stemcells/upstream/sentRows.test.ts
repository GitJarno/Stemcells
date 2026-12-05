import { expect, expectTypeOf, it } from "vite-plus/test";

import type { GroupedThreadFeedRow } from "../../features/threads/pending-thread-feed";
import type { SentMessage } from "../send/launch";
import { sentMessageOf } from "./sentRows";

/**
 * Contract: a row of upstream's feed that draws the person's message carries its id, words and
 * time. A failure after a sync: a message sent from further up its chat is never pinned, and the
 * feed stays where it was.
 */
it("reads the person's message off its feed row, and nothing off any other row", () => {
  const message = { id: "m1", role: "user", text: "Hello", createdAt: "2026-01-01T00:00:00.000Z" };
  expect(sentMessageOf({ type: "message", id: "m1", message })).toEqual({
    id: "m1",
    text: "Hello",
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  expect(sentMessageOf({ type: "message", message: { ...message, role: "assistant" } })).toBeNull();
  expect(sentMessageOf({ type: "work", id: "w1" })).toBeNull();
  expect(sentMessageOf(null)).toBeNull();
});

it("upstream's message row still has the shape read here", () => {
  type MessageRow = Extract<GroupedThreadFeedRow, { readonly type: "message" }>;
  expectTypeOf<MessageRow["message"]>().toExtend<Pick<SentMessage, "id" | "text" | "createdAt">>();
  expectTypeOf<MessageRow["message"]["role"]>().extract<"user">().toEqualTypeOf<"user">();
});
