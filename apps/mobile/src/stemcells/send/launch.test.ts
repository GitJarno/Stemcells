import { describe, expect, it } from "vite-plus/test";

import { SEND_FLIGHT } from "../line/kit";
import { endLaunch, flyingLaunch, launch, takeLaunch } from "./launch";

const fields = {
  threadKey: "env:thread",
  draftKey: "env:thread",
  text: "Hello",
  look: null,
  pictures: [],
};

describe("a send's launch", () => {
  it("is taken by the first new message alone, which may render again", () => {
    const sent = launch(fields, 1000);
    expect(takeLaunch("m1", 1100)?.id).toBe(sent.id);
    expect(takeLaunch("m1", 1110)?.id).toBe(sent.id);
    expect(takeLaunch("m2", 1150)).toBeNull();
    expect(flyingLaunch()?.id).toBe(sent.id);
    endLaunch(sent.id);
    expect(flyingLaunch()).toBeNull();
  });

  it("goes stale, so a later message never flies from an old send", () => {
    launch(fields, 1000);
    expect(takeLaunch("m1", 1000 + SEND_FLIGHT.longest + 1)).toBeNull();
  });

  it("is replaced by a newer send, and the old one's end leaves the new one be", () => {
    const first = launch(fields, 1000);
    const second = launch({ ...fields, text: "Again" }, 1200);
    endLaunch(first.id);
    expect(takeLaunch("m1", 1300)?.id).toBe(second.id);
  });
});
