import { createContext, useSyncExternalStore } from "react";

import {
  deriveSharedTopBand,
  type DeviceType,
  isDuoDevice,
  type NativeLayoutMetrics,
} from "../upstream/reservedRegions";
import type { AppBarMenu } from "../upstream/threads";

/**
 * The chat whose header a bar draws, from `ThreadHeader`'s substitute to `AppBar`'s: `titled`
 * when the Cell stands beside its name there (`CellTitle`), not in a draft or a chat not yet known.
 * A draft's bar holds the same title view, empty until it's sent: the chat it hands over to fills
 * it in place, where a view swapped in would stand unseen until UIKit had placed it.
 */
export const ChatHeaderContext = createContext<{
  readonly threadId: string;
  readonly titled: boolean;
  readonly draft: boolean;
} | null>(null);

/**
 * The message a chat is drawn from before the server has its shell: its first, queued with its
 * creation, then delivered (upstream's `selectThreadCreationDetail`, by thread id alone).
 */
export function launchOf<
  Message extends { readonly threadId: string; readonly creation?: unknown },
>(
  threadId: string,
  queued: Readonly<Record<string, ReadonlyArray<Message> | undefined>>,
  outcomes: Readonly<Record<string, { readonly message: Message } | undefined>>,
): Message | null {
  for (const queue of Object.values(queued)) {
    const first = queue?.find(
      (message) => message.threadId === threadId && message.creation !== undefined,
    );
    if (first !== undefined) return first;
  }
  for (const outcome of Object.values(outcomes)) {
    if (outcome?.message.threadId === threadId) return outcome.message;
  }
  return null;
}

/**
 * Each chat's title row, handed from its bar, which stands in the column, to its title, which the
 * native bar renders outside it: the row's width, where in the window the bar's glass after the
 * title begins, and how tall the bar's glass stands. Kept out of the header's options, so a
 * column resized by the inspector's divider redraws the title alone.
 */
export interface ChatRow {
  readonly width: number;
  /**
   * Where the bar's glass after the title begins in the window: undefined while the chat's screen
   * is measured, null if it can't be.
   */
  readonly glassStart: number | null | undefined;
  readonly glass: number;
  /**
   * The bar's glass after the title, when the title row draws it (`BarGlass.tsx`): on the open
   * Duo, where iOS won't slide the bar away as the person reads back (`readingBack.ts`), the Code
   * menu and the plan ring stand beside the capsule and slide with it. Null where the bar has them.
   */
  readonly own: {
    readonly code: AppBarMenu | null;
    readonly ring: boolean;
    readonly width: number;
  } | null;
}

const rows = new Map<string, ChatRow>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setChatRow(threadId: string, row: ChatRow | null): void {
  if (row === null) rows.delete(threadId);
  else rows.set(threadId, row);
  for (const listener of listeners) listener();
}

export function useChatRow(threadId: string): ChatRow | null {
  return useSyncExternalStore(subscribe, () => rows.get(threadId) ?? null);
}

/**
 * The bar's glass (measured, iOS 27): a button, square, and the Code menu and the plan ring
 * sharing one glass. The Duo's stand taller.
 */
export function barGlass(device: DeviceType): { readonly button: number; readonly shared: number } {
  return isDuoDevice(device) ? { button: 48, shared: 106 } : { button: 44, shared: 102 };
}

/**
 * Between the New Cell button and the glass after it (measured, iOS 27): upstream's fixed spacer
 * and UIKit's own gap.
 */
const COMPOSE_GAP = 12;

/**
 * Whether the bar holds the workspace's New Cell button after the title: upstream hands the open
 * Duo's chats the button (`workspace-compose`, not to a draft), and UIKit lifts it into the
 * vertical bar only where one stands beside the column. Held upright, the open Duo has none.
 */
export function composeInBar(bar: {
  readonly device: DeviceType;
  readonly metrics: NativeLayoutMetrics;
  /** The workspace offers a new Cell (upstream's `useWorkspaceCompose`). */
  readonly offered: boolean;
  readonly draft: boolean;
}): boolean {
  return (
    bar.device === "duo-unfolded" &&
    bar.offered &&
    !bar.draft &&
    bar.metrics.verticalBarEdge === "none"
  );
}

/**
 * Where a chat's bar begins its glass after the title, in the window, as UIKit lays it out
 * (measured, iOS 27): a margin from the column's edge, 16 on a phone and 10 on an iPad, and
 * none where the Duo's vertical bar stands beside the column. The bar only counts its buttons
 * (`HeaderItemsWidthContext`), missing what rides the Duo's rail and what shares a glass.
 */
export function glassStart(bar: {
  readonly metrics: NativeLayoutMetrics;
  /**
   * The chat's screen in the window, measured: its column stands wherever the home, an inspector
   * or the Duo's vertical bar leaves it.
   */
  readonly screen: { readonly x: number; readonly width: number };
  readonly device: DeviceType;
  readonly code: boolean;
  readonly ring: boolean;
  /** The New Cell button stands first after the title (`composeInBar`). */
  readonly compose: boolean;
}): number {
  const { metrics, device, screen } = bar;
  const margin =
    metrics.verticalBarEdge === "right" ? 0 : device === "pad" ? 10 : isDuoDevice(device) ? 20 : 16;
  const glass = glassWidth(device, bar);
  const compose = bar.compose ? barGlass(device).button + (glass > 0 ? COMPOSE_GAP : 0) : 0;
  return (
    screen.x + screen.width - (deriveSharedTopBand(metrics)?.right ?? 0) - margin - glass - compose
  );
}

/** The bar's glass after the title: the Code menu and the plan ring share one where both stand. */
export function glassWidth(
  device: DeviceType,
  bar: { readonly code: boolean; readonly ring: boolean },
): number {
  const { button, shared } = barGlass(device);
  return bar.code && bar.ring ? shared : (bar.code ? button : 0) + (bar.ring ? button : 0);
}

/**
 * The capsule's widest: as wide as it stands on the Duo's front screen beside the plan ring and
 * the Code menu, so it reads the same on every screen and a wide one leaves the bar room to breathe.
 */
export const WIDEST_CAPSULE = 244;

/** A capsule `room` allows, from where UIKit stood the title to a gap short of the bar's glass. */
export function capsuleWidth(room: number, height: number): number {
  return Math.max(height, Math.min(WIDEST_CAPSULE, room));
}

/**
 * The width a chat's title row has in its column: where the bar shares its row with the system's
 * status (the unfolded Duo, `deriveSharedTopBand`), the bar's buttons stand beside the status,
 * so the title ends that much sooner.
 */
export function titleRowWidth(metrics: NativeLayoutMetrics | null): number | null {
  if (metrics === null) return null;
  const band = deriveSharedTopBand(metrics);
  return metrics.width - (band?.left ?? 0) - (band?.right ?? 0);
}

/**
 * The sidebar button a bar offers, as upstream's hook answers it. On the open Duo a chat's bar
 * has none to maximize it: the home retreats by itself when a pane needs the room. The way
 * back to a hidden home stays, and so does the button of a home that floats over the chat, and
 * the iPad's.
 */
export function withoutMaximize<Toggle extends { readonly visible: boolean }>(
  toggle: Toggle | null,
  bar: { readonly chat: boolean; readonly deviceType: string; readonly homeFloats: boolean },
): Toggle | null {
  const maximizes = toggle !== null && toggle.visible && !bar.homeFloats;
  return bar.chat && bar.deviceType === "duo-unfolded" && maximizes ? null : toggle;
}
