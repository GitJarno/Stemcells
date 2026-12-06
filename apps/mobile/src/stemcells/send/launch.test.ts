import { describe, expect, it } from "vite-plus/test";

import { SEND_FLIGHT } from "../line/kit";
import { endLaunch, flyingLaunches, launch, launchesForThread, takeLaunch } from "./launch";

const fields = {
  threadKey: "env:thread",
  draftKey: "env:thread",
  fields: ["env:thread"],
  text: "Hello",
  look: null,
  editor: null,
  pictures: [],
};
const at = (ms: number) => new Date(ms).toISOString();

describe("a send's launch", () => {
  it("is taken by its new message alone, which may render again", () => {
    const sent = launch(fields, 1000);
    expect(takeLaunch({ id: "m1", text: "Hello", createdAt: at(1050) }, 1100)?.id).toBe(sent.id);
    expect(takeLaunch({ id: "m1", text: "Hello", createdAt: at(1050) }, 1110)?.id).toBe(sent.id);
    expect(takeLaunch({ id: "m2", text: "Hello", createdAt: at(1060) }, 1150)).toBeNull();
    expect(flyingLaunches().map((made) => made.id)).toEqual([sent.id]);
    endLaunch(sent.id);
    expect(flyingLaunches()).toEqual([]);
  });

  it("is never taken by an older message drawn again while it waits", () => {
    const sent = launch(fields, 10_000);
    expect(takeLaunch({ id: "old", text: "Earlier", createdAt: at(5000) }, 10_100)).toBeNull();
    expect(takeLaunch({ id: "new", text: "Hello", createdAt: at(10_050) }, 10_200)?.id).toBe(
      sent.id,
    );
    endLaunch(sent.id);
  });

  it("goes stale, so a later message never flies from an old send", () => {
    const sent = launch(fields, 1000);
    const late = 1000 + SEND_FLIGHT.longest + 1;
    expect(takeLaunch({ id: "m1", text: "Hello", createdAt: at(late) }, late)).toBeNull();
    endLaunch(sent.id);
  });

  it("flies two quick sends each to its own message", () => {
    const first = launch(fields, 1000);
    const second = launch({ ...fields, text: "Again" }, 1200);
    expect(takeLaunch({ id: "b", text: "Again", createdAt: at(1250) }, 1300)?.id).toBe(second.id);
    expect(takeLaunch({ id: "a", text: "Hello", createdAt: at(1050) }, 1310)?.id).toBe(first.id);
    endLaunch(first.id);
    endLaunch(second.id);
  });

  it("isolates launches by thread key and keeps inactive thread snapshots stable", () => {
    const idleBefore = launchesForThread("env:other");
    const sent = launch({ ...fields, threadKey: "env:a" }, 1000);
    expect(launchesForThread("env:other")).toBe(idleBefore);
    expect(launchesForThread("env:a").map((made) => made.id)).toEqual([sent.id]);
    expect(
      takeLaunch({ id: "m-other", text: "Hello", createdAt: at(1050) }, 1100, "env:b"),
    ).toBeNull();
    expect(takeLaunch({ id: "m-a", text: "Hello", createdAt: at(1050) }, 1100, "env:a")?.id).toBe(
      sent.id,
    );
    endLaunch(sent.id);
  });
});
