import "../tokens/stemcells.css";
import "./workspace.css";

import { useEffect, useRef, useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { publishColumnLine, setColumnAim, useColumnLit } from "../rail/columnLine";
import { render } from "../upstream/testRender";
import type { CellRef } from "./layout";
import {
  cellPageId,
  nextCellAfterSettle,
  oneChatPageStrip,
  oneChatTabOf,
  parseCellPageId,
} from "./oneChatStrip";
import { REST_SLOT } from "./proxy";
import { PagerPage, TabPager } from "./TabPager";
import { useWorkspaceKeys } from "./useWorkspaceKeys";

const WIDTH = 400;
const CELLS: ReadonlyArray<CellRef> = [
  { environmentId: "env", threadId: "chat-a", draftId: null },
  { environmentId: "env", threadId: "chat-b", draftId: null },
  { environmentId: "env", threadId: "chat-c", draftId: null },
];

function swipeTo(proxy: HTMLElement, slot: number): void {
  proxy.dispatchEvent(new WheelEvent("wheel", { deltaX: 30, bubbles: true }));
  proxy.scrollTo({ left: slot * WIDTH, behavior: "instant" });
}

function ChatStub(props: { threadId: string; onMount: (threadId: string) => void }) {
  const { threadId, onMount } = props;
  useEffect(() => {
    onMount(threadId);
  }, [threadId, onMount]);
  return <div data-chat-stub={threadId}>{threadId}</div>;
}

function SidebarRowStub(props: { threadId: string; routeThreadId: string }) {
  const lit = useColumnLit(props.threadId, props.routeThreadId === props.threadId);
  return <div data-row-lit={lit ? "true" : "false"} data-row-id={props.threadId} />;
}

function OneChatHarness(props: {
  onMount: (threadId: string) => void;
  onSettle: (threadId: string) => void;
}) {
  const [line, setLine] = useState(CELLS);
  const [active, setActive] = useState<CellRef>(CELLS[0]!);
  const cutRef = useRef<string | null>(null);
  const strip = oneChatPageStrip({
    askiId: null,
    activeIsAski: false,
    frontCell: active,
    lineCells: line,
    fallbackTabId: null,
  });

  useWorkspaceKeys(
    {
      newCell: () => false,
      closeTab: () => false,
      splitRight: () => false,
      splitDown: () => false,
      toggleAski: () => false,
      closePane: () => {
        props.onSettle(active.threadId);
        const next = nextCellAfterSettle(line, active);
        const remaining = line.filter((cell) => cell.threadId !== active.threadId);
        setLine(remaining);
        publishColumnLine("awake", remaining);
        if (next !== null) {
          const nextCell: CellRef = { ...next, draftId: null };
          cutRef.current = cellPageId(nextCell);
          setActive(nextCell);
        }
        return true;
      },
    },
    true,
  );

  return (
    <div>
      {line.map((cell) => (
        <SidebarRowStub
          key={cell.threadId}
          threadId={cell.threadId}
          routeThreadId={active.threadId}
        />
      ))}
      <div style={{ position: "relative", width: WIDTH, height: 300 }}>
        <TabPager
          tabIds={strip.pageIds}
          activeId={strip.activePageId!}
          shouldCut={() => {
            if (cutRef.current === null) return false;
            const cut = cutRef.current === strip.activePageId;
            cutRef.current = null;
            return cut;
          }}
          onAim={(pageId) => {
            if (pageId === strip.activePageId) setColumnAim(null);
            else setColumnAim(parseCellPageId(pageId)?.threadId ?? null);
          }}
          onTurn={(pageId) => {
            const cell = strip.cellsByPageId.get(pageId);
            if (!cell) return;
            setActive(cell);
            setColumnAim(null);
          }}
        >
          {strip.pageIds.map((pageId) => {
            const cell = strip.cellsByPageId.get(pageId)!;
            const tab = oneChatTabOf(pageId, cell);
            return (
              <PagerPage key={pageId} tabId={pageId} onStage={pageId === strip.activePageId}>
                <div data-stemcells-pane={tab.focusedPaneId}>
                  <ChatStub threadId={cell.threadId} onMount={props.onMount} />
                </div>
              </PagerPage>
            );
          })}
        </TabPager>
      </div>
    </div>
  );
}

describe("One chat swipe and ⌘W settle", () => {
  it("swipes left and right between chats with zero remounts and settles with ⌘W", async () => {
    publishColumnLine("awake", CELLS);
    setColumnAim(null);
    const mounts = new Map<string, number>();
    const onMount = (threadId: string) => mounts.set(threadId, (mounts.get(threadId) ?? 0) + 1);
    const onSettle = vi.fn();

    await using screen = await render(<OneChatHarness onMount={onMount} onSettle={onSettle} />);
    const proxy = screen.container.querySelector<HTMLElement>("[data-stemcells-pages]")!;

    expect(mounts.get("chat-a")).toBe(1);
    expect(mounts.get("chat-b")).toBe(1);
    expect(mounts.get("chat-c")).toBe(1);

    // Swipe left -> next chat (chat-b)
    swipeTo(proxy, REST_SLOT + 1);
    await vi.waitFor(
      () =>
        expect(
          screen.container.querySelector('[data-row-id="chat-b"]')?.getAttribute("data-row-lit"),
        ).toBe("true"),
      { timeout: 3000 },
    );
    await vi.waitFor(() => expect(proxy.hasAttribute("data-moving")).toBe(false), {
      timeout: 3000,
    });

    // Swipe right -> previous chat (chat-a)
    swipeTo(proxy, REST_SLOT - 1);
    await vi.waitFor(
      () =>
        expect(
          screen.container.querySelector('[data-row-id="chat-a"]')?.getAttribute("data-row-lit"),
        ).toBe("true"),
      { timeout: 3000 },
    );
    await vi.waitFor(() => expect(proxy.hasAttribute("data-moving")).toBe(false), {
      timeout: 3000,
    });

    // Neither swipe remounted any chat
    expect(mounts.get("chat-a")).toBe(1);
    expect(mounts.get("chat-b")).toBe(1);
    expect(mounts.get("chat-c")).toBe(1);

    // ⌘W settles chat-a and cuts straight to chat-b without remounting chat-b
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "w", metaKey: true, cancelable: true, bubbles: true }),
    );
    await vi.waitFor(() => expect(onSettle).toHaveBeenCalledWith("chat-a"));
    await vi.waitFor(() =>
      expect(
        screen.container.querySelector('[data-row-id="chat-b"]')?.getAttribute("data-row-lit"),
      ).toBe("true"),
    );
    expect(mounts.get("chat-b")).toBe(1);

    // Holding ⌘W (repeat) must not settle chat-b too
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "w",
        metaKey: true,
        repeat: true,
        cancelable: true,
        bubbles: true,
      }),
    );
    expect(onSettle).toHaveBeenCalledTimes(1);
  });
});
