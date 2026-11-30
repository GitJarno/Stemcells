import { describe, expect, it } from "vite-plus/test";

import { linkNamed, readCloseOut, stopOf, writtenCloseOut } from "./closeOut.ts";

describe("a Cell's close-out", () => {
  it("reads Done as delivered, with its line", () => {
    const stop = stopOf(
      "Fixed the overlap and merged it.\n\n**Done:** the header fix, merged as #12",
    );
    expect(stop).toEqual({ ask: null, waits: false, line: "the header fix, merged as #12" });
  });

  it("reads the label however it is set off", () => {
    for (const line of [
      "**Done:** shipped",
      "**Done**: shipped",
      "Done: shipped",
      "- Done: shipped",
      "__Done:__ shipped",
    ]) {
      expect(readCloseOut(`Work.\n\n${line}`).closeOut).toEqual({ kind: "done", text: "shipped" });
    }
  });

  it("makes the person's step a card, and a step with no owner too", () => {
    expect(stopOf("Built it.\n\n**Left:** you — run the sign-in with Drive access")).toEqual({
      ask: {
        cue: "left",
        text: "run the sign-in with Drive access",
        steps: ["run the sign-in with Drive access"],
        next: null,
      },
      waits: false,
      line: "run the sign-in with Drive access",
    });
    expect(stopOf("**Left:** the deploy key")).toMatchObject({
      ask: { cue: "left", text: "the deploy key" },
    });
  });

  it("keeps a Cell that waits on its own step or on something else at work", () => {
    expect(stopOf("**Left:** waiting — the merge check on #212")).toEqual({
      ask: null,
      waits: true,
      line: "the merge check on #212",
    });
    expect(stopOf("**Left:** me - rerun the suite once #1123 lands")).toMatchObject({
      ask: null,
      waits: true,
    });
  });

  // "A line per owner" reads as a list under a bare label: the form Cells write most. The
  // Cell's own step after the person's is what their step unblocks.
  it("reads a Left set out as a list, one owner a line", () => {
    const reply = [
      "Both fixes are drafted.",
      "",
      "**Left:**",
      "- **you:** say whether to build fixes 1 and 2",
      "- **me:** confirm the page once the publish job finishes",
    ].join("\n");
    expect(stopOf(reply)).toEqual({
      ask: {
        cue: "left",
        text: "say whether to build fixes 1 and 2",
        steps: ["say whether to build fixes 1 and 2"],
        next: "confirm the page once the publish job finishes",
      },
      waits: false,
      line: "say whether to build fixes 1 and 2",
    });
    expect(stopOf("Pushed.\n\n**Left:**\n- waiting: CI on #817\n- me: merge it")).toMatchObject({
      ask: null,
      waits: true,
    });
  });

  it("keeps every step a list leaves the person, however long the list", () => {
    const reply = [
      "Merged #1422.",
      "",
      "**Left:**",
      "- me: archive the old branch",
      "- waiting: the nightly import",
      "- me: check the import's log",
      "- you: send the reply (draft in `tasks/launch.md`)",
      "- waiting: the supplier's answer",
      "- you: tell the store its invoice reference",
    ].join("\n");
    expect(stopOf(reply).ask).toEqual({
      cue: "left",
      text: "send the reply (draft in `tasks/launch.md`) · tell the store its invoice reference",
      steps: [
        "send the reply (draft in `tasks/launch.md`)",
        "tell the store its invoice reference",
      ],
      next: "archive the old branch · check the import's log",
    });
  });

  it("gives the steps set in under an owner to that owner", () => {
    const own =
      "Loaded.\n\n**Left:**\n- **me:**\n  - run the nightly job once\n  - send the link\n- **waiting:** the data build";
    expect(stopOf(own)).toMatchObject({ ask: null, waits: true });
    const theirs =
      "Wired.\n\n**Left:**\n- **you:**\n  - give node Full Disk Access\n  - pick the aggregator\n- **me:** follow the first post";
    expect(stopOf(theirs).ask).toMatchObject({
      steps: ["give node Full Disk Access", "pick the aggregator"],
      next: "follow the first post",
    });
  });

  it("puts the person's Left first, whatever order the lines come in", () => {
    const reply = [
      "Two things left.",
      "",
      "**Left:** waiting — CI on #40",
      "**Left:** you — approve the billing change",
      "**Done:** the migration",
    ].join("\n");
    expect(stopOf(reply).ask).toMatchObject({ cue: "left", text: "approve the billing change" });
  });

  it("lets a real question beat a Done, but not an offer of more work", () => {
    expect(
      stopOf("Should the export keep the old column or drop it?\n\n**Done:** the export").ask,
    ).toMatchObject({ cue: "question" });
    expect(
      stopOf("**Done:** the header fix, merged as #12\nWant me to restyle the footer too?").ask,
    ).toBeNull();
    expect(stopOf("**Done:** the parser\n\nNext, I'll add the cards.").ask).toBeNull();
  });

  it("reads a Left that names nothing as no Left", () => {
    expect(stopOf("**Done:** all of it\n**Left:** none").ask).toBeNull();
    expect(stopOf("**Left:** nothing.").ask).toBeNull();
  });

  it("takes no close-out from code, or from far up a long reply", () => {
    const fenced = "Here is the template:\n\n```\n**Left:** you — fill this in\n```\n\nAll merged.";
    expect(readCloseOut(fenced).closeOut).toBeNull();
    const early = ["**Done:** step one", ...Array.from({ length: 8 }, (_, i) => `Line ${i}.`)];
    expect(readCloseOut(early.join("\n")).closeOut).toBeNull();
  });

  it("falls back to the pre-read without one", () => {
    expect(stopOf("Tests pass.\n\nShould I push it?").ask).toMatchObject({ cue: "offer" });
    expect(stopOf("Fixed and pushed.")).toEqual({ ask: null, waits: false, line: null });
  });
});

describe("a close-out where it stands in its reply", () => {
  it("keeps every line as written, the reply before it and the offer after", () => {
    const reply = [
      "Both fixes are in.",
      "",
      "**Left:**",
      "- waiting: the checks on #212",
      "- **you:** sign in at [the registry](https://example.com/login)",
      "- me: merge it once they pass",
      "",
      "I can also tidy the old flags.",
    ].join("\n");
    expect(writtenCloseOut(reply)).toEqual({
      lines: [
        { kind: "left", owner: "waiting", text: "the checks on #212", nothing: false },
        {
          kind: "left",
          owner: "you",
          text: "sign in at [the registry](https://example.com/login)",
          nothing: false,
        },
        { kind: "left", owner: "me", text: "merge it once they pass", nothing: false },
      ],
      before: "Both fixes are in.",
      after: "I can also tidy the old flags.",
      source: reply.split("\n").slice(2, 6).join("\n"),
    });
  });

  it("keeps a Done beside a Left, and a Left that says nothing, which the server ranks away", () => {
    expect(writtenCloseOut("**Done:** the parser, in #12\n**Left:** none")?.lines).toEqual([
      { kind: "done", owner: null, text: "the parser, in #12", nothing: false },
      { kind: "left", owner: null, text: "none", nothing: true },
    ]);
    expect(writtenCloseOut("**Done:**\n- the parser\n- its tests")?.lines).toMatchObject([
      { kind: "done", text: "the parser" },
      { kind: "done", text: "its tests" },
    ]);
  });

  it("reads none exactly where the server reads none", () => {
    for (const reply of [
      "Fixed and pushed.",
      "**Left:** nothing.",
      "```\n**Done:** a template\n```\n\nAll merged.",
      ["**Done:** step one", ...Array.from({ length: 8 }, (_, i) => `Line ${i}.`)].join("\n"),
    ]) {
      expect(writtenCloseOut(reply)).toBeNull();
      expect(readCloseOut(reply).closeOut).toBeNull();
    }
  });
});

describe("a step that names what its reply showed", () => {
  it("links the name to it, so the ask opens it in place", () => {
    const reply = [
      "Cut 3 is ready to watch.",
      "",
      "![Cut 3](</Videos/Our film/cut-3.mp4>)",
      "",
      "**Left:**",
      "- you: watch cut 3. Does the story flow?",
      "- you: film a steep hill",
    ].join("\n");
    const ask = stopOf(reply).ask;
    expect(ask?.cue === "left" ? ask.steps : null).toEqual([
      "watch [cut 3](</Videos/Our film/cut-3.mp4>). Does the story flow?",
      "film a steep hill",
    ]);
    // The Cell's own line stays as written.
    expect(stopOf(reply).line).toBe("watch cut 3. Does the story flow? · film a steep hill");
  });

  it("keeps a step's own link, and a name inside a longer word", () => {
    const reply = "[the plan](https://example.com/plan)\n";
    expect(linkNamed("read [it](https://example.com/x)", reply)).toBe(
      "read [it](https://example.com/x)",
    );
    expect(linkNamed("replan it", reply.replace("the plan", "plan"))).toBe("replan it");
  });
});
