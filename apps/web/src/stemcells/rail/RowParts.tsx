/**
 * The pieces a Cell's row is drawn from: its plate, the Cell's box, its title, its end and, in
 * the left column (`Cells.tsx`), its status mark. The rows of Aski's plan
 * (`aski/plan/PlanRow.tsx`) are drawn from them too: a change here carries to both. `cells.css`
 * draws them.
 */
import { CircleCheckIcon, CircleDashedIcon, CirclePauseIcon } from "lucide-react";
import type { ComponentType, CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from "react";

import { LINE_WORDS, STATUS_WORDS } from "../../../../../stemcells/words/awake.ts";
import { SettledIcon } from "../brand/StageGlyph";
import { openContextMenuFromKeyboard } from "../upstream/chatHeader";
import type { RowState, RowStatus } from "./awake";
import { STATUS_ICON } from "./StatusIcon";

/** A row's light: what its Cell does, in its provider's tone. */
export interface RowLight {
  readonly state: RowState;
  readonly tone: string;
}

/** A row's one act, in its end: Settle or Wake in the column, Off or On in a plan. */
export interface RowAct {
  readonly label: string;
  readonly icon: ReactNode;
  readonly run: () => void;
  /** The letter that runs it while the row is pointed at (`columnKeys.ts`), shown beside it. */
  readonly key?: string;
}

const INTENT_HOVER_MS = 80;
let intentHoverTimer: ReturnType<typeof setTimeout> | null = null;

function cancelIntentHover(): void {
  if (intentHoverTimer !== null) {
    clearTimeout(intentHoverTimer);
    intentHoverTimer = null;
  }
}

/**
 * The row's plate: the whole line is one press, and Enter or Space on it is the same. `current`
 * marks the chat in front.
 */
export const rowPlateProps = (props: {
  light: RowLight | null;
  onOpen: () => void;
  /** Signals intent to open this row (pointer-down or brief hover), to prewarm its chat. */
  onIntent?: () => void;
  current?: boolean;
  /** The row's menu, on a right-click or the keyboard's menu key. */
  onMenu?: (event: MouseEvent<HTMLElement>) => void;
}) =>
  ({
    role: "button",
    tabIndex: 0,
    "aria-current": props.current ? "true" : undefined,
    "data-cells-open": "",
    "data-light": props.light?.state,
    style:
      props.light === null
        ? undefined
        : ({ "--cells-row-tone": `var(${props.light.tone})` } as CSSProperties),
    onPointerDown: props.onIntent
      ? () => {
          cancelIntentHover();
          props.onIntent?.();
        }
      : undefined,
    onPointerEnter: props.onIntent
      ? () => {
          cancelIntentHover();
          const fire = props.onIntent;
          intentHoverTimer = setTimeout(() => {
            intentHoverTimer = null;
            fire?.();
          }, INTENT_HOVER_MS);
        }
      : undefined,
    onPointerLeave: props.onIntent ? cancelIntentHover : undefined,
    onClick: props.onOpen,
    onContextMenu: props.onMenu,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (props.onMenu) openContextMenuFromKeyboard(event);
      if (event.defaultPrevented) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      props.onOpen();
    },
  }) as const;

/** The field behind a lit row; the column's rows cross it with their band. */
export function RowField(props: { children?: ReactNode }) {
  return (
    <span data-cells-light="" aria-hidden>
      {props.children}
    </span>
  );
}

/** The Cell's own box at the row's start: its creature forms there. */
export function RowCell(props: { children: ReactNode }) {
  return <span data-cells-row-cell="">{props.children}</span>;
}

export function RowTitle(props: { children: ReactNode }) {
  return <span data-cells-row-title="">{props.children}</span>;
}

/**
 * The row's end: its status icon and its time, and its act, which takes their place while the
 * row is pointed at or the act holds the focus.
 */
export function RowEnd(props: {
  /** Whether the row keeps the icon's place, so every lit row's time lines up. */
  lit: boolean;
  status: RowStatus | null;
  when: ReactNode;
  act: RowAct | null;
}) {
  const { status, act } = props;
  return (
    <span data-cells-row-end="">
      <span
        data-cells-row-age=""
        className={status === null ? undefined : STATUS_ICON[status].className}
      >
        {props.lit ? <RowStatusIcon status={status} /> : null}
        <span data-cells-row-time="">{props.when}</span>
      </span>
      {act === null ? null : (
        <button
          type="button"
          aria-label={act.label}
          aria-keyshortcuts={act.key}
          data-cells-act=""
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            act.run();
          }}
        >
          {act.key ? (
            <kbd data-cells-act-key="" aria-hidden>
              {act.key}
            </kbd>
          ) : null}
          {act.icon}
        </button>
      )}
    </span>
  );
}

/** The icon's place before the time, kept when there is none, so every row's time lines up. */
function RowStatusIcon(props: { status: RowStatus | null }) {
  if (props.status === null) return <span data-cells-row-status="" aria-hidden />;
  const { Icon } = STATUS_ICON[props.status];
  return (
    <span data-cells-row-status="" role="img" aria-label={STATUS_WORDS[props.status]}>
      <Icon aria-hidden />
    </span>
  );
}

/** Where a row's Cell stands, as its mark says: a status in its colour, or a quiet one. */
export type RowLook = RowStatus | keyof typeof LINE_WORDS;

/** An icon of Lucide's or one of the stages' glyphs, drawn without props of its own. */
type GlyphIcon = ComponentType<{ "aria-hidden"?: boolean }>;

const status = (look: RowStatus) => ({ ...STATUS_ICON[look], word: STATUS_WORDS[look] });
const quiet = (Icon: GlyphIcon, look: keyof typeof LINE_WORDS) => ({
  Icon,
  word: LINE_WORDS[look],
});

const LOOKS: Readonly<
  Record<RowLook, { readonly Icon: GlyphIcon; readonly className?: string; readonly word: string }>
> = {
  working: status("working"),
  input: status("input"),
  approval: status("approval"),
  done: status("done"),
  seen: quiet(CircleCheckIcon, "seen"),
  holding: quiet(CirclePauseIcon, "holding"),
  asleep: quiet(SettledIcon, "asleep"),
  starting: quiet(CircleDashedIcon, "starting"),
};

/** Where a row's Cell stands, at its first line's end: the icon alone, named for one who can't see it. */
export function RowMark(props: { look: RowLook }) {
  const { Icon, className, word } = LOOKS[props.look];
  return (
    <span data-cells-row-mark="" className={className} role="img" aria-label={word}>
      <Icon aria-hidden />
    </span>
  );
}

/** A status's look also colours its time; a quiet one's time stays in neutral ink. */
export const statusOfLook = (look: RowLook): RowStatus | null =>
  look === "working" || look === "input" || look === "approval" || look === "done" ? look : null;
