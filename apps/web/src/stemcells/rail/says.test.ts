import { describe, expect, it } from "vite-plus/test";

import { needFixture, NOW, requestFixture } from "../needs/fixtures";
import { asksByCell, askWords } from "./says";

describe("what an asking row says", () => {
  it("names the command an approval asks to run, on its first line", () => {
    const need = needFixture({
      kind: "permission",
      request: requestFixture({
        kind: "command",
        prompt: "\n  gh pr merge 212   --squash\nrm -rf dist",
      }),
    });
    expect(askWords(need, NOW)).toBe("gh pr merge 212 --squash");
  });

  it("falls back to the ask's own headline: a question's question, an approval's ask", () => {
    const question = needFixture({
      kind: "question",
      request: requestFixture({
        kind: "user_input",
        prompt: null,
        questions: [
          {
            id: "q",
            header: "Cut",
            question: "Post the Finnish or the English cut first?",
            options: [],
            multiSelect: false,
            allowCustomAnswer: true,
          },
        ],
      }),
    });
    expect(askWords(question, NOW)).toBe("Post the Finnish or the English cut first?");
    const bare = needFixture({
      kind: "permission",
      request: requestFixture({ kind: "command", prompt: null }),
    });
    expect(askWords(bare, NOW)).toBe("Run this command?");
  });

  it("says a Cell's oldest ask, and a Subcell's ask on its parent's row", () => {
    const asks = asksByCell(
      [
        needFixture({
          key: "new",
          threadId: "a",
          since: "2026-10-26T10:05:00.000Z",
          kind: "sign-in",
        }),
        needFixture({
          key: "old",
          threadId: "sub",
          parentThreadId: "a",
          since: "2026-10-26T10:00:00.000Z",
          kind: "input",
          request: null,
        }),
      ],
      NOW,
    );
    expect([...asks]).toEqual([["a", "Asks for input"]]);
  });
});
